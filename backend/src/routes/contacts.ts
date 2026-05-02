import { Router, Request, Response } from 'express';
import multer from 'multer';
import { parse } from 'csv-parse/sync';
import { getDb } from '../db/db';
import { verifyEmail, verifyEmailsBatch, resultToDbVerified } from '../services/emailVerifier';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

// ─────────────────────────────────────────────────────────────────────────────
// CONTACT LISTS
// ─────────────────────────────────────────────────────────────────────────────

// GET /api/contacts/lists
router.get('/lists', (_req: Request, res: Response) => {
  try {
    const db = getDb();
    const lists = db.prepare(`
      SELECT cl.*, COUNT(c.id) as contact_count
      FROM contact_lists cl
      LEFT JOIN contacts c ON c.list_id = cl.id
      GROUP BY cl.id
      ORDER BY cl.created_at DESC
    `).all();
    res.json({ success: true, data: lists });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/contacts/lists
router.post('/lists', (req: Request, res: Response) => {
  try {
    const db = getDb();
    const { name, description = '' } = req.body;
    if (!name) return res.status(400).json({ success: false, error: 'name is required.' });

    const result = db.prepare('INSERT INTO contact_lists (name, description) VALUES (?, ?)').run(name, description);
    const created = db.prepare('SELECT * FROM contact_lists WHERE id = ?').get(result.lastInsertRowid);
    return res.status(201).json({ success: true, data: created });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// PUT /api/contacts/lists/:id
router.put('/lists/:id', (req: Request, res: Response) => {
  try {
    const db = getDb();
    const { name, description } = req.body;
    const existing = db.prepare('SELECT * FROM contact_lists WHERE id = ?').get(req.params.id) as any;
    if (!existing) return res.status(404).json({ success: false, error: 'List not found.' });

    db.prepare('UPDATE contact_lists SET name=?, description=? WHERE id=?')
      .run(name ?? existing.name, description ?? existing.description, req.params.id);
    const updated = db.prepare('SELECT * FROM contact_lists WHERE id = ?').get(req.params.id);
    return res.json({ success: true, data: updated });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE /api/contacts/lists/:id
router.delete('/lists/:id', (req: Request, res: Response) => {
  try {
    const db = getDb();
    const result = db.prepare('DELETE FROM contact_lists WHERE id = ?').run(req.params.id);
    if (result.changes === 0) return res.status(404).json({ success: false, error: 'List not found.' });
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// CONTACTS
// ─────────────────────────────────────────────────────────────────────────────

// GET /api/contacts/:listId
router.get('/:listId', (req: Request, res: Response) => {
  try {
    const db = getDb();
    const { page = '1', limit = '50', search = '' } = req.query as Record<string, string>;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    const searchQ = `%${search}%`;
    const contacts = db.prepare(`
      SELECT * FROM contacts
      WHERE list_id = ? AND (email LIKE ? OR name LIKE ?)
      ORDER BY created_at DESC
      LIMIT ? OFFSET ?
    `).all(req.params.listId, searchQ, searchQ, parseInt(limit), offset);

    const total = (db.prepare(`
      SELECT COUNT(*) as cnt FROM contacts
      WHERE list_id = ? AND (email LIKE ? OR name LIKE ?)
    `).get(req.params.listId, searchQ, searchQ) as { cnt: number }).cnt;

    res.json({ success: true, data: contacts, total, page: parseInt(page), limit: parseInt(limit) });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/contacts/:listId — Add single contact
router.post('/:listId', (req: Request, res: Response) => {
  try {
    const db = getDb();
    const { email, name = '', custom_fields = '{}' } = req.body;
    if (!email) return res.status(400).json({ success: false, error: 'email is required.' });

    const result = db.prepare(`
      INSERT OR IGNORE INTO contacts (list_id, email, name, custom_fields)
      VALUES (?, ?, ?, ?)
    `).run(req.params.listId, email.toLowerCase().trim(), name, custom_fields);

    if (result.changes === 0) {
      return res.status(409).json({ success: false, error: 'Email already exists in this list.' });
    }
    const created = db.prepare('SELECT * FROM contacts WHERE id = ?').get(result.lastInsertRowid);
    return res.status(201).json({ success: true, data: created });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// PUT /api/contacts/:id — Update a contact
router.put('/:id', (req: Request, res: Response) => {
  try {
    const db = getDb();
    const existing = db.prepare('SELECT * FROM contacts WHERE id = ?').get(req.params.id) as any;
    if (!existing) return res.status(404).json({ success: false, error: 'Contact not found.' });

    const { email = existing.email, name = existing.name, custom_fields = existing.custom_fields, subscribed = existing.subscribed } = req.body;
    db.prepare('UPDATE contacts SET email=?, name=?, custom_fields=?, subscribed=? WHERE id=?')
      .run(email, name, custom_fields, subscribed, req.params.id);
    return res.json({ success: true, data: db.prepare('SELECT * FROM contacts WHERE id = ?').get(req.params.id) });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE /api/contacts/:id — Delete single contact
router.delete('/:id', (req: Request, res: Response) => {
  try {
    const db = getDb();
    const result = db.prepare('DELETE FROM contacts WHERE id = ?').run(req.params.id);
    if (result.changes === 0) return res.status(404).json({ success: false, error: 'Contact not found.' });
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// PUT /api/contacts/:id/unsubscribe — Toggle subscribed state
router.put('/:id/unsubscribe', (req: Request, res: Response) => {
  try {
    const db = getDb();
    const contact = db.prepare('SELECT * FROM contacts WHERE id = ?').get(req.params.id) as any;
    if (!contact) return res.status(404).json({ success: false, error: 'Contact not found.' });

    const newState = contact.subscribed === 1 ? 0 : 1;
    db.prepare('UPDATE contacts SET subscribed=? WHERE id=?').run(newState, req.params.id);
    return res.json({ success: true, subscribed: newState });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// CSV IMPORT
// ─────────────────────────────────────────────────────────────────────────────

// POST /api/contacts/:listId/import — Upload CSV file
router.post('/:listId/import', upload.single('file'), (req: Request, res: Response) => {
  try {
    const db = getDb();
    if (!req.file) return res.status(400).json({ success: false, error: 'No file uploaded.' });

    const listExists = db.prepare('SELECT id FROM contact_lists WHERE id = ?').get(req.params.listId);
    if (!listExists) return res.status(404).json({ success: false, error: 'Contact list not found.' });

    const csvText = req.file.buffer.toString('utf-8');

    let records: any[];
    try {
      records = parse(csvText, {
        columns: true,          // Use first row as column names
        skip_empty_lines: true,
        trim: true,
        bom: true,              // Handle UTF-8 BOM
      });
    } catch (parseErr: any) {
      return res.status(400).json({ success: false, error: `CSV parse error: ${parseErr.message}` });
    }

    if (records.length === 0) {
      return res.status(400).json({ success: false, error: 'CSV file is empty or has no valid rows.' });
    }

    // Detect column names (case-insensitive)
    const headers = Object.keys(records[0]).map((h) => h.toLowerCase());
    const emailCol = headers.find((h) => h.includes('email')) ?? headers[0];
    const nameCol = headers.find((h) => h.includes('name'));

    const insert = db.prepare(`
      INSERT OR IGNORE INTO contacts (list_id, email, name, custom_fields)
      VALUES (?, ?, ?, ?)
    `);

    let imported = 0;
    let skipped = 0;

    const importMany = db.transaction((rows: any[]) => {
      for (const row of rows) {
        const email = row[Object.keys(row).find((k) => k.toLowerCase() === emailCol) ?? emailCol]?.trim();
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          skipped++;
          continue;
        }

        // Build name from name column or full name column
        const nameKey = nameCol ? Object.keys(row).find((k) => k.toLowerCase() === nameCol) : undefined;
        const name = nameKey ? row[nameKey]?.trim() ?? '' : '';

        // Put all other columns into custom_fields
        const custom: Record<string, string> = {};
        for (const [k, v] of Object.entries(row)) {
          if (k.toLowerCase() !== emailCol && k.toLowerCase() !== nameCol) {
            custom[k] = String(v ?? '');
          }
        }

        const result = insert.run(req.params.listId, email.toLowerCase(), name, JSON.stringify(custom));
        if (result.changes > 0) imported++;
        else skipped++;
      }
    });

    importMany(records);

    return res.json({ success: true, imported, skipped, total: records.length });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// EMAIL VERIFICATION
// ─────────────────────────────────────────────────────────────────────────────

// POST /api/contacts/:listId/verify — Verify all contacts in a list
router.post('/:listId/verify', async (req: Request, res: Response) => {
  try {
    const db = getDb();

    // Get all unverified (or re-verify all) contacts
    const { recheck = false } = req.body;
    const contacts = db.prepare(`
      SELECT id, email FROM contacts
      WHERE list_id = ? ${recheck ? '' : 'AND verified = 0'}
    `).all(req.params.listId) as { id: number; email: string }[];

    if (contacts.length === 0) {
      return res.json({ success: true, message: 'All contacts already verified.', results: [] });
    }

    const emails = contacts.map((c) => c.email);
    const reports = await verifyEmailsBatch(emails);

    const update = db.prepare('UPDATE contacts SET verified=? WHERE id=?');
    const updateMany = db.transaction(() => {
      for (let i = 0; i < contacts.length; i++) {
        update.run(resultToDbVerified(reports[i].result), contacts[i].id);
      }
    });
    updateMany();

    const summary = {
      valid: reports.filter((r) => r.result === 'valid').length,
      invalid: reports.filter((r) => r.result === 'invalid').length,
      unknown: reports.filter((r) => r.result === 'unknown').length,
    };

    return res.json({ success: true, summary, results: reports });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/contacts/:listId/verify-single — Verify one email address
router.post('/:listId/verify-single', async (req: Request, res: Response) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ success: false, error: 'email is required.' });

    const report = await verifyEmail(email);
    return res.json({ success: true, data: report });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

export default router;

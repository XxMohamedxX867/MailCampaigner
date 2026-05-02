import { Router, Request, Response } from 'express';
import { getDb } from '../db/db';
import { testSmtpConnection } from '../services/mailer';

const router = Router();

// ── GET /api/smtp  ────────────────────────────────────────────────────────────
// Returns all SMTP profiles (password masked)
router.get('/', (_req: Request, res: Response) => {
  try {
    const db = getDb();
    const profiles = db.prepare('SELECT * FROM smtp_profiles ORDER BY created_at DESC').all();
    // Mask passwords before sending to client
    const masked = (profiles as any[]).map((p) => ({ ...p, password: '••••••••' }));
    res.json({ success: true, data: masked });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── POST /api/smtp  ───────────────────────────────────────────────────────────
// Create a new SMTP profile
router.post('/', (req: Request, res: Response) => {
  try {
    const db = getDb();
    const {
      name, provider = 'custom', host, port, secure = 0,
      user, password, daily_limit = 50, hourly_limit = 10,
      warmup_mode = 0, is_default = 0,
    } = req.body;

    if (!name || !host || !user || !password) {
      return res.status(400).json({ success: false, error: 'name, host, user, and password are required.' });
    }

    // If this is set as default, unset all others
    if (is_default) {
      db.prepare('UPDATE smtp_profiles SET is_default = 0').run();
    }

    const result = db
      .prepare(
        `INSERT INTO smtp_profiles (name, provider, host, port, secure, user, password,
          daily_limit, hourly_limit, warmup_mode, is_default)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(name, provider, host, port, secure, user, password, daily_limit, hourly_limit, warmup_mode, is_default);

    const created = db.prepare('SELECT * FROM smtp_profiles WHERE id = ?').get(result.lastInsertRowid);
    return res.status(201).json({ success: true, data: { ...(created as any), password: '••••••••' } });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ── PUT /api/smtp/:id  ────────────────────────────────────────────────────────
// Update an existing SMTP profile
router.put('/:id', (req: Request, res: Response) => {
  try {
    const db = getDb();
    const { id } = req.params;
    const existing = db.prepare('SELECT * FROM smtp_profiles WHERE id = ?').get(id) as any;
    if (!existing) return res.status(404).json({ success: false, error: 'Profile not found.' });

    const {
      name = existing.name,
      provider = existing.provider,
      host = existing.host,
      port = existing.port,
      secure = existing.secure,
      user = existing.user,
      password,               // Only update password if provided
      daily_limit = existing.daily_limit,
      hourly_limit = existing.hourly_limit,
      warmup_mode = existing.warmup_mode,
      is_default = existing.is_default,
    } = req.body;

    const newPassword = password && password !== '••••••••' ? password : existing.password;

    if (is_default) {
      db.prepare('UPDATE smtp_profiles SET is_default = 0').run();
    }

    db.prepare(
      `UPDATE smtp_profiles SET name=?, provider=?, host=?, port=?, secure=?, user=?, password=?,
       daily_limit=?, hourly_limit=?, warmup_mode=?, is_default=? WHERE id=?`
    ).run(name, provider, host, port, secure, user, newPassword, daily_limit, hourly_limit, warmup_mode, is_default, id);

    const updated = db.prepare('SELECT * FROM smtp_profiles WHERE id = ?').get(id);
    return res.json({ success: true, data: { ...(updated as any), password: '••••••••' } });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ── DELETE /api/smtp/:id  ─────────────────────────────────────────────────────
router.delete('/:id', (req: Request, res: Response) => {
  try {
    const db = getDb();
    const result = db.prepare('DELETE FROM smtp_profiles WHERE id = ?').run(req.params.id);
    if (result.changes === 0) return res.status(404).json({ success: false, error: 'Profile not found.' });
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ── POST /api/smtp/:id/test  ──────────────────────────────────────────────────
// Test SMTP connection
router.post('/:id/test', async (req: Request, res: Response) => {
  try {
    const db = getDb();
    const profile = db.prepare('SELECT * FROM smtp_profiles WHERE id = ?').get(req.params.id) as any;
    if (!profile) return res.status(404).json({ success: false, error: 'Profile not found.' });

    const result = await testSmtpConnection(profile);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

export default router;

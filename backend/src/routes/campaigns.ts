import { Router, Request, Response } from 'express';
import { getDb } from '../db/db';
import { startQueue } from '../services/queue';

const router = Router();

// GET /api/campaigns — list all campaigns
router.get('/', (_req: Request, res: Response) => {
  try {
    const db = getDb();
    const campaigns = db.prepare(`
      SELECT c.*, l.name as list_name, s.name as smtp_name
      FROM campaigns c
      LEFT JOIN contact_lists l ON c.list_id = l.id
      LEFT JOIN smtp_profiles s ON c.smtp_profile_id = s.id
      ORDER BY c.created_at DESC
    `).all();
    res.json({ success: true, data: campaigns });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/campaigns/:id — get single campaign
router.get('/:id', (req: Request, res: Response) => {
  try {
    const db = getDb();
    const campaign = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(req.params.id);
    if (!campaign) return res.status(404).json({ success: false, error: 'Campaign not found' });
    res.json({ success: true, data: campaign });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/campaigns — create draft
router.post('/', (req: Request, res: Response) => {
  try {
    const db = getDb();
    const { name, subject_a, subject_b, ab_split_percent = 50, body_html, list_id, smtp_profile_id, send_delay_min = 3, send_delay_max = 10 } = req.body;
    
    if (!name || !subject_a || !body_html) {
      return res.status(400).json({ success: false, error: 'Name, Subject A, and Body HTML are required.' });
    }

    const result = db.prepare(`
      INSERT INTO campaigns (name, subject_a, subject_b, ab_split_percent, body_html, list_id, smtp_profile_id, send_delay_min, send_delay_max)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(name, subject_a, subject_b, ab_split_percent, body_html, list_id, smtp_profile_id, send_delay_min, send_delay_max);

    const created = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json({ success: true, data: created });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT /api/campaigns/:id — update draft
router.put('/:id', (req: Request, res: Response) => {
  try {
    const db = getDb();
    const existing = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(req.params.id) as any;
    if (!existing) return res.status(404).json({ success: false, error: 'Campaign not found' });
    if (existing.status !== 'draft') return res.status(400).json({ success: false, error: 'Cannot edit a campaign that is not a draft' });

    const { 
      name = existing.name, subject_a = existing.subject_a, subject_b = existing.subject_b, 
      ab_split_percent = existing.ab_split_percent, body_html = existing.body_html, 
      list_id = existing.list_id, smtp_profile_id = existing.smtp_profile_id,
      send_delay_min = existing.send_delay_min, send_delay_max = existing.send_delay_max
    } = req.body;

    db.prepare(`
      UPDATE campaigns SET name=?, subject_a=?, subject_b=?, ab_split_percent=?, body_html=?, 
      list_id=?, smtp_profile_id=?, send_delay_min=?, send_delay_max=?, updated_at=CURRENT_TIMESTAMP
      WHERE id=?
    `).run(name, subject_a, subject_b, ab_split_percent, body_html, list_id, smtp_profile_id, send_delay_min, send_delay_max, req.params.id);

    const updated = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(req.params.id);
    res.json({ success: true, data: updated });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE /api/campaigns/:id
router.delete('/:id', (req: Request, res: Response) => {
  try {
    const db = getDb();
    const result = db.prepare('DELETE FROM campaigns WHERE id = ?').run(req.params.id);
    if (result.changes === 0) return res.status(404).json({ success: false, error: 'Campaign not found' });
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/campaigns/:id/start — Start sending
router.post('/:id/start', (req: Request, res: Response) => {
  try {
    const db = getDb();
    const campaignId = req.params.id;
    const campaign = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(campaignId) as any;
    
    if (!campaign) return res.status(404).json({ success: false, error: 'Campaign not found' });
    if (!campaign.list_id || !campaign.smtp_profile_id) {
      return res.status(400).json({ success: false, error: 'Campaign must have a contact list and SMTP profile assigned.' });
    }
    if (campaign.status === 'sending' || campaign.status === 'done') {
      return res.status(400).json({ success: false, error: 'Campaign is already sending or done.' });
    }

    const contacts = db.prepare('SELECT id FROM contacts WHERE list_id = ? AND subscribed = 1 AND verified != 2').all(campaign.list_id) as any[];
    
    if (contacts.length === 0) {
      return res.status(400).json({ success: false, error: 'No valid subscribed contacts in this list.' });
    }

    // Insert send jobs if they don't exist
    const insertJob = db.prepare(`
      INSERT OR IGNORE INTO send_jobs (campaign_id, contact_id, status)
      VALUES (?, ?, 'pending')
    `);
    
    const createJobs = db.transaction(() => {
      for (const contact of contacts) {
        insertJob.run(campaignId, contact.id);
      }
      
      // Update campaign status
      db.prepare('UPDATE campaigns SET status = ?, total_recipients = ? WHERE id = ?').run('sending', contacts.length, campaignId);
    });

    createJobs();
    
    // Kick off queue background processor
    startQueue();

    res.json({ success: true, message: 'Campaign started', total_recipients: contacts.length });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/campaigns/:id/pause
router.post('/:id/pause', (req: Request, res: Response) => {
  try {
    const db = getDb();
    db.prepare("UPDATE campaigns SET status = 'paused' WHERE id = ? AND status = 'sending'").run(req.params.id);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/campaigns/:id/resume
router.post('/:id/resume', (req: Request, res: Response) => {
  try {
    const db = getDb();
    db.prepare("UPDATE campaigns SET status = 'sending' WHERE id = ? AND status = 'paused'").run(req.params.id);
    startQueue();
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/campaigns/:id/recipients — Get list of recipients and their status/tracking
router.get('/:id/recipients', (req: Request, res: Response) => {
  try {
    const db = getDb();
    const campaignId = req.params.id;
    
    // We want to join send_jobs with contacts, and left join tracking_events to see opens/clicks
    const recipients = db.prepare(`
      SELECT 
        sj.id as job_id,
        c.email,
        c.name,
        sj.status,
        sj.sent_at,
        sj.error,
        (SELECT MIN(occurred_at) FROM tracking_events te WHERE te.campaign_id = sj.campaign_id AND te.contact_id = sj.contact_id AND te.event_type = 'open') as opened_at,
        (SELECT MIN(occurred_at) FROM tracking_events te WHERE te.campaign_id = sj.campaign_id AND te.contact_id = sj.contact_id AND te.event_type = 'click') as clicked_at
      FROM send_jobs sj
      JOIN contacts c ON sj.contact_id = c.id
      WHERE sj.campaign_id = ?
      ORDER BY sj.id ASC
    `).all(campaignId);

    res.json({ success: true, data: recipients });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;

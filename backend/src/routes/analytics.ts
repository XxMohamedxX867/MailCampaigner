import { Router, Request, Response } from 'express';
import { getDb } from '../db/db';

const router = Router();

// GET /api/analytics/dashboard
router.get('/dashboard', (_req: Request, res: Response) => {
  try {
    const db = getDb();
    
    const totalCampaigns = (db.prepare('SELECT COUNT(*) as c FROM campaigns').get() as any).c;
    const totalContacts = (db.prepare('SELECT COUNT(*) as c FROM contacts').get() as any).c;
    
    const totalSent = (db.prepare("SELECT COUNT(*) as c FROM send_jobs WHERE status = 'sent'").get() as any).c;
    const totalOpened = (db.prepare("SELECT COUNT(*) as c FROM tracking_events WHERE event_type = 'open'").get() as any).c;
    const totalClicked = (db.prepare("SELECT COUNT(*) as c FROM tracking_events WHERE event_type = 'click'").get() as any).c;

    const openRate = totalSent > 0 ? Math.round((totalOpened / totalSent) * 100) : 0;
    const clickRate = totalSent > 0 ? Math.round((totalClicked / totalSent) * 100) : 0;

    const recentCampaigns = db.prepare(`
      SELECT id, name, status, sent_count, total_recipients, created_at 
      FROM campaigns 
      ORDER BY created_at DESC 
      LIMIT 5
    `).all();

    res.json({
      success: true,
      data: {
        totalCampaigns,
        totalContacts,
        totalSent,
        totalOpened,
        totalClicked,
        openRate,
        clickRate,
        recentCampaigns,
      }
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/analytics/timeline
router.get('/timeline', (_req: Request, res: Response) => {
  try {
    const db = getDb();
    
    // Get daily counts for all time
    const timeline = db.prepare(`
      SELECT 
        date(occurred_at) as date,
        SUM(CASE WHEN event_type = 'open' THEN 1 ELSE 0 END) as opens,
        SUM(CASE WHEN event_type = 'click' THEN 1 ELSE 0 END) as clicks
      FROM tracking_events
      GROUP BY date(occurred_at)
      ORDER BY date ASC
    `).all();

    res.json({ success: true, data: timeline });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;

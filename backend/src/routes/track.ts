import { Router, Request, Response } from 'express';
import { getDb } from '../db/db';

const router = Router();

// A 1x1 transparent GIF buffer
const TRANSPARENT_GIF = Buffer.from(
  'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
  'base64'
);

// GET /api/track/open/:jobId.gif
router.get('/open/:jobId.gif', (req: Request, res: Response) => {
  const jobId = req.params.jobId;
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const ua = req.get('user-agent') || 'unknown';

  try {
    const db = getDb();
    const job = db.prepare('SELECT campaign_id, contact_id FROM send_jobs WHERE id = ?').get(jobId) as any;
    
    if (job) {
      // Record the open event
      db.prepare(`
        INSERT INTO tracking_events (campaign_id, contact_id, event_type, ip_address, user_agent)
        VALUES (?, ?, 'open', ?, ?)
      `).run(job.campaign_id, job.contact_id, ip, ua);
    }
  } catch (err) {
    console.error('[Track] Error recording open:', err);
  }

  res.writeHead(200, {
    'Content-Type': 'image/gif',
    'Content-Length': TRANSPARENT_GIF.length,
    'Cache-Control': 'no-cache, no-store, must-revalidate',
    'Pragma': 'no-cache',
    'Expires': '0'
  });
  res.end(TRANSPARENT_GIF);
});

// GET /api/track/click/:jobId
router.get('/click/:jobId', (req: Request, res: Response) => {
  const jobId = req.params.jobId;
  const targetUrl = req.query.url as string;
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const ua = req.get('user-agent') || 'unknown';

  if (!targetUrl) {
    return res.status(400).send('Missing URL');
  }

  try {
    const db = getDb();
    const job = db.prepare('SELECT campaign_id, contact_id FROM send_jobs WHERE id = ?').get(jobId) as any;
    
    if (job) {
      // Record the click event
      db.prepare(`
        INSERT INTO tracking_events (campaign_id, contact_id, event_type, link_url, ip_address, user_agent)
        VALUES (?, ?, 'click', ?, ?, ?)
      `).run(job.campaign_id, job.contact_id, targetUrl, ip, ua);
    }
  } catch (err) {
    console.error('[Track] Error recording click:', err);
  }

  res.redirect(302, targetUrl);
});

// GET /api/track/unsubscribe/:contactId
router.get('/unsubscribe/:contactId', (req: Request, res: Response) => {
  const contactId = req.params.contactId;

  try {
    const db = getDb();
    db.prepare("UPDATE contacts SET subscribed = 0 WHERE id = ?").run(contactId);
    
    // Simple HTML response for unsubscribe
    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Unsubscribed</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #1a1f2e; color: #f0f2f8; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; text-align: center; }
          .container { max-width: 400px; padding: 40px; background: #232a3b; border-radius: 12px; box-shadow: 0 4px 20px rgba(0,0,0,0.2); }
          h1 { color: #f87171; font-size: 24px; margin-top: 0; }
          p { color: #94a3b8; }
        </style>
      </head>
      <body>
        <div class="container">
          <h1>Successfully Unsubscribed</h1>
          <p>You have been removed from this mailing list and will no longer receive these emails.</p>
        </div>
      </body>
      </html>
    `;
    res.send(html);
  } catch (err) {
    console.error('[Track] Error unsubscribing:', err);
    res.status(500).send('Server Error');
  }
});

export default router;

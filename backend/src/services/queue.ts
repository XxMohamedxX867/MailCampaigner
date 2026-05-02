import { getDb } from '../db/db';
import { createTransporter, getSendCounts } from './mailer';
import nodemailer from 'nodemailer';

let isRunning = false;

/**
 * Start the background queue processor. It will run as long as there are pending jobs
 * in sending campaigns. If it's already running, this is a no-op.
 */
export function startQueue() {
  if (isRunning) return;
  isRunning = true;
  console.log('[Queue] Starting background processor...');
  processQueue().catch(err => {
    console.error('[Queue] Unhandled error:', err);
    isRunning = false;
  });
}

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

function replaceVariables(text: string, contactName: string, customFields: any): string {
  let result = text.replace(/\{\{name\}\}/gi, contactName || '');
  for (const [key, value] of Object.entries(customFields || {})) {
    result = result.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'gi'), String(value));
  }
  return result;
}

async function processQueue() {
  const db = getDb();
  
  while (true) {
    // 1. Find a pending job belonging to a 'sending' campaign
    const jobInfo = db.prepare(`
      SELECT sj.id as job_id, sj.contact_id, c.id as campaign_id, c.smtp_profile_id, 
             c.subject_a, c.subject_b, c.ab_split_percent, c.body_html,
             c.send_delay_min, c.send_delay_max, c.name as campaign_name,
             p.host, p.port, p.secure, p.user, p.password, p.daily_limit, p.hourly_limit, p.provider,
             contact.email, contact.name as contact_name, contact.custom_fields, contact.subscribed
      FROM send_jobs sj
      JOIN campaigns c ON sj.campaign_id = c.id
      JOIN smtp_profiles p ON c.smtp_profile_id = p.id
      JOIN contacts contact ON sj.contact_id = contact.id
      WHERE sj.status = 'pending' AND c.status = 'sending'
      ORDER BY sj.id ASC
      LIMIT 1
    `).get() as any;

    if (!jobInfo) {
      console.log('[Queue] No pending jobs. Processor going to sleep.');
      isRunning = false;
      
      // Mark campaigns as done if all jobs are finished
      db.prepare(`
        UPDATE campaigns 
        SET status = 'done' 
        WHERE status = 'sending' AND id NOT IN (SELECT DISTINCT campaign_id FROM send_jobs WHERE status = 'pending')
      `).run();
      break;
    }

    // 2. Check limits
    const { sentThisHour, sentToday } = getSendCounts(jobInfo.smtp_profile_id);
    
    if (sentToday >= jobInfo.daily_limit) {
      console.log(`[Queue] Daily limit reached for profile ${jobInfo.smtp_profile_id}. Pausing campaign ${jobInfo.campaign_id}.`);
      db.prepare("UPDATE campaigns SET status = 'paused' WHERE id = ?").run(jobInfo.campaign_id);
      continue;
    }

    if (sentThisHour >= jobInfo.hourly_limit) {
      console.log(`[Queue] Hourly limit reached for profile ${jobInfo.smtp_profile_id}. Sleeping for 5 minutes.`);
      await sleep(5 * 60 * 1000); // Sleep for 5 mins then try again
      continue;
    }

    // 3. Check if contact is still subscribed
    if (!jobInfo.subscribed) {
      db.prepare("UPDATE send_jobs SET status = 'skipped', error = 'Unsubscribed' WHERE id = ?").run(jobInfo.job_id);
      continue;
    }

    // 4. Determine A/B subject
    // We can do a random split based on percentage.
    let selectedSubject = jobInfo.subject_a;
    if (jobInfo.subject_b && jobInfo.ab_split_percent < 100) {
      const rand = Math.random() * 100;
      if (rand >= jobInfo.ab_split_percent) {
        selectedSubject = jobInfo.subject_b;
      }
    }

    // 5. Prepare email content (Variable substitution)
    const customFields = JSON.parse(jobInfo.custom_fields || '{}');
    const finalSubject = replaceVariables(selectedSubject, jobInfo.contact_name, customFields);
    let finalHtml = replaceVariables(jobInfo.body_html, jobInfo.contact_name, customFields);

    // ── Phase 3: Tracking & Unsubscribe Injection ──
    const publicUrl = process.env.PUBLIC_URL || 'http://localhost:3001';
    
    // Rewrite links for click tracking (Basic regex rewrite)
    // Only rewrite http and https links
    finalHtml = finalHtml.replace(/href=["'](https?:\/\/[^"']+)["']/gi, (match, url) => {
      const trackingUrl = `${publicUrl}/api/track/click/${jobInfo.job_id}?url=${encodeURIComponent(url)}`;
      return `href="${trackingUrl}"`;
    });

    // Append Unsubscribe Link
    const unsubUrl = `${publicUrl}/api/track/unsubscribe/${jobInfo.contact_id}`;
    finalHtml += `<br><br><div style="font-size: 11px; color: #666;">
      <a href="${unsubUrl}" style="color: #666; text-decoration: underline;">Unsubscribe</a> from these emails.
    </div>`;

    // Append Tracking Pixel
    const pixelUrl = `${publicUrl}/api/track/open/${jobInfo.job_id}.gif`;
    finalHtml += `<img src="${pixelUrl}" width="1" height="1" style="display:none;" />`;

    // 6. Send the email
    try {
      const transporter = createTransporter({
        id: jobInfo.smtp_profile_id,
        host: jobInfo.host, port: jobInfo.port, secure: jobInfo.secure,
        user: jobInfo.user, password: jobInfo.password,
        name: '', provider: jobInfo.provider,
        daily_limit: jobInfo.daily_limit, hourly_limit: jobInfo.hourly_limit,
        warmup_mode: 0
      });

      console.log(`[Queue] Sending to ${jobInfo.email} (Job ${jobInfo.job_id})`);
      
      await transporter.sendMail({
        from: `"${jobInfo.campaign_name}" <${jobInfo.user}>`,
        to: jobInfo.email,
        subject: finalSubject,
        html: finalHtml
      });

      // Update success
      db.prepare("UPDATE send_jobs SET status = 'sent', sent_at = CURRENT_TIMESTAMP, subject_used = ? WHERE id = ?")
        .run(selectedSubject, jobInfo.job_id);
        
      db.prepare("UPDATE campaigns SET sent_count = sent_count + 1 WHERE id = ?").run(jobInfo.campaign_id);

    } catch (err: any) {
      console.error(`[Queue] Error sending to ${jobInfo.email}:`, err.message);
      
      // Update failure
      db.prepare("UPDATE send_jobs SET status = 'failed', error = ? WHERE id = ?")
        .run(err.message || 'Unknown error', jobInfo.job_id);
    }

    // 7. Apply random delay to prevent ban
    const minMs = jobInfo.send_delay_min * 1000;
    const maxMs = jobInfo.send_delay_max * 1000;
    const delay = Math.floor(Math.random() * (maxMs - minMs + 1) + minMs);
    console.log(`[Queue] Sleeping for ${delay}ms before next email...`);
    await sleep(delay);
  }
}

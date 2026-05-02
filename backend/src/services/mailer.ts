import nodemailer from 'nodemailer';
import { getDb } from '../db/db';

export interface SmtpProfile {
  id: number;
  name: string;
  provider: string;
  host: string;
  port: number;
  secure: number;
  user: string;
  password: string;
  daily_limit: number;
  hourly_limit: number;
  warmup_mode: number;
}

/**
 * Create a Nodemailer transporter from an SMTP profile ID or object.
 */
export function createTransporter(profile: SmtpProfile) {
  return nodemailer.createTransport({
    host: profile.host,
    port: profile.port,
    secure: profile.secure === 1,
    auth: {
      user: profile.user,
      pass: profile.password,
    },
    tls: {
      // Allow self-signed certs for custom domains
      rejectUnauthorized: false,
    },
  });
}

/**
 * Test SMTP connection by verifying credentials.
 * Returns { success: true } or { success: false, error: string }
 */
export async function testSmtpConnection(
  profile: SmtpProfile
): Promise<{ success: boolean; error?: string }> {
  try {
    const transporter = createTransporter(profile);
    await transporter.verify();
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message ?? String(err) };
  }
}

/**
 * Get the number of emails sent via a profile in the last hour / today.
 */
export function getSendCounts(profileId: number): {
  sentThisHour: number;
  sentToday: number;
} {
  const db = getDb();

  const oneHourAgo = new Date(Date.now() - 3600 * 1000).toISOString();
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const sentThisHour = (
    db
      .prepare(
        `SELECT COUNT(*) as cnt FROM send_jobs sj
         JOIN campaigns c ON c.id = sj.campaign_id
         WHERE c.smtp_profile_id = ? AND sj.status = 'sent' AND sj.sent_at >= ?`
      )
      .get(profileId, oneHourAgo) as { cnt: number }
  ).cnt;

  const sentToday = (
    db
      .prepare(
        `SELECT COUNT(*) as cnt FROM send_jobs sj
         JOIN campaigns c ON c.id = sj.campaign_id
         WHERE c.smtp_profile_id = ? AND sj.status = 'sent' AND sj.sent_at >= ?`
      )
      .get(profileId, startOfDay.toISOString()) as { cnt: number }
  ).cnt;

  return { sentThisHour, sentToday };
}

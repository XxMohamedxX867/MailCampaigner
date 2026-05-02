/**
 * Bounce Handler Service
 * 
 * For personal use with Gmail/Outlook, true automated bounce handling via IMAP is 
 * complex to set up due to strict OAuth/App Password requirements for IMAP access.
 * 
 * In this version, we will stub out the bounce handling. 
 * If you decide you want to automatically read your inbox to find bounce emails,
 * you would use a package like 'imap-simple' here to look for:
 * Subject: "Undelivered Mail Returned to Sender" or "Delivery Status Notification (Failure)"
 * 
 * For now, bounces can be manually marked via the API or managed implicitly 
 * (you'll see the bounces in your Gmail/Outlook inbox).
 */

import { getDb } from '../db/db';

export function markContactBounced(contactId: number) {
  const db = getDb();
  
  // Increment bounce count
  db.prepare("UPDATE contacts SET bounce_count = bounce_count + 1 WHERE id = ?").run(contactId);
  
  // Get new count
  const contact = db.prepare("SELECT bounce_count FROM contacts WHERE id = ?").get(contactId) as { bounce_count: number };
  
  // If bounce count >= 2, auto-unsubscribe
  if (contact && contact.bounce_count >= 2) {
    db.prepare("UPDATE contacts SET subscribed = 0 WHERE id = ?").run(contactId);
    console.log(`[Bounce] Contact ${contactId} hard bounced twice. Auto-unsubscribed.`);
  }
}

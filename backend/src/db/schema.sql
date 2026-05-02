-- ============================================================
-- MailCampaigner SQLite Schema
-- ============================================================

-- SMTP Profiles (Gmail, Outlook, custom domain)
CREATE TABLE IF NOT EXISTS smtp_profiles (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT    NOT NULL,
  provider    TEXT    NOT NULL DEFAULT 'custom', -- 'gmail' | 'outlook' | 'custom'
  host        TEXT    NOT NULL,
  port        INTEGER NOT NULL DEFAULT 587,
  secure      INTEGER NOT NULL DEFAULT 0,        -- 0=STARTTLS, 1=SSL
  user        TEXT    NOT NULL,
  password    TEXT    NOT NULL,
  daily_limit   INTEGER NOT NULL DEFAULT 50,
  hourly_limit  INTEGER NOT NULL DEFAULT 10,
  warmup_mode   INTEGER NOT NULL DEFAULT 0,      -- 0=off, 1=on
  warmup_day    INTEGER NOT NULL DEFAULT 1,      -- current day in warmup schedule
  is_default    INTEGER NOT NULL DEFAULT 0,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Contact Lists
CREATE TABLE IF NOT EXISTS contact_lists (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT    NOT NULL,
  description TEXT,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Contacts
CREATE TABLE IF NOT EXISTS contacts (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  list_id       INTEGER NOT NULL REFERENCES contact_lists(id) ON DELETE CASCADE,
  email         TEXT    NOT NULL,
  name          TEXT,
  custom_fields TEXT,                            -- JSON blob: {"company":"Acme","city":"Dubai"}
  subscribed    INTEGER NOT NULL DEFAULT 1,      -- 0 = unsubscribed
  verified      INTEGER NOT NULL DEFAULT 0,      -- 0=unchecked, 1=valid, 2=invalid, 3=unknown
  bounce_count  INTEGER NOT NULL DEFAULT 0,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(list_id, email)
);

-- Email Templates
CREATE TABLE IF NOT EXISTS templates (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT    NOT NULL,
  subject     TEXT    NOT NULL,
  body_html   TEXT    NOT NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Campaigns
CREATE TABLE IF NOT EXISTS campaigns (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  name                TEXT    NOT NULL,
  subject_a           TEXT    NOT NULL,          -- Primary / A variant subject
  subject_b           TEXT,                      -- B variant (null = no A/B test)
  ab_split_percent    INTEGER NOT NULL DEFAULT 50, -- % receiving subject_a
  body_html           TEXT    NOT NULL,
  list_id             INTEGER REFERENCES contact_lists(id),
  smtp_profile_id     INTEGER REFERENCES smtp_profiles(id),
  status              TEXT    NOT NULL DEFAULT 'draft', -- draft|scheduled|sending|paused|done
  scheduled_at        DATETIME,
  send_delay_min      INTEGER NOT NULL DEFAULT 3,   -- seconds between emails
  send_delay_max      INTEGER NOT NULL DEFAULT 10,
  total_recipients    INTEGER NOT NULL DEFAULT 0,
  sent_count          INTEGER NOT NULL DEFAULT 0,
  created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Per-recipient send records
CREATE TABLE IF NOT EXISTS send_jobs (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  campaign_id   INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  contact_id    INTEGER NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  subject_used  TEXT,                            -- which A/B subject was sent
  status        TEXT    NOT NULL DEFAULT 'pending', -- pending|sent|failed|bounced|skipped
  sent_at       DATETIME,
  error         TEXT
);

-- Tracking events (open + click)
CREATE TABLE IF NOT EXISTS tracking_events (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  campaign_id   INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  contact_id    INTEGER NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  event_type    TEXT    NOT NULL,                -- 'open' | 'click'
  link_url      TEXT,                            -- for click events: original URL
  occurred_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ip_address    TEXT,
  user_agent    TEXT
);

-- Unsubscribe tokens (to handle unsubscribe links in emails)
CREATE TABLE IF NOT EXISTS unsubscribe_tokens (
  token       TEXT    PRIMARY KEY,
  contact_id  INTEGER NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

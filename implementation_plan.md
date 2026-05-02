# Email Campaign Web Application — Final Implementation Plan

## Overview

A **personal-use** email campaign tool built as a full-stack web app, packaged into a **single portable Windows `.exe`** for easy sharing. No installation required for your friend — just double-click and go.

---

## ✅ Confirmed Feature Set

| Feature | Status |
|---------|--------|
| Contact List Manager (CSV import + tagging) | ✅ Included |
| Rich Text Email Template Editor (with `{{name}}` variables) | ✅ Included |
| Bounce Detection (auto-disable bad addresses) | ✅ Included |
| A/B Subject Line Testing | ✅ Included |
| Analytics Dashboard (open rate, click rate, bounce rate) | ✅ Included |
| Multiple SMTP Profiles (Gmail + Outlook/custom domain) | ✅ Included |
| Click Tracking (which links clicked + when) | ✅ Included |
| Dark Mode UI | ✅ Included |
| Email Existence Check (before sending) | ✅ Included |
| Open Tracking (who opened + timestamp) | ✅ Included |
| Anti-Ban Queue (delays + rate limits) | ✅ Included |
| Unsubscribe Link (auto-injected) | ✅ Included |
| Campaign Scheduler (send later) | ✅ Included |

---

## 🖥️ Portable Distribution Strategy

> [!IMPORTANT]
> This is the most critical architectural decision. Here's the approach:

### How it works

```
Your friend receives a folder:
  MailCampaigner/
  ├── MailCampaigner.exe    ← Double-click this
  ├── data/                 ← SQLite database lives here (auto-created)
  └── README.txt            ← "Double-click MailCampaigner.exe to start"
```

1. **Frontend** (Vite + React) is built into static HTML/CSS/JS files
2. **Backend** (Express) serves both the API **and** the static frontend from the same server
3. **`pkg`** bundles the entire Node.js backend + frontend assets into a single `MailCampaigner.exe`
4. On launch, the `.exe` starts the server on `localhost:3000` and **auto-opens the browser**
5. SQLite database file is stored next to the `.exe` in a `data/` folder
6. You run `npm run build:exe` to produce the distributable `.exe`

> [!NOTE]
> The `.exe` includes the Node.js runtime inside it. Your friend needs zero installations — no Node.js, no npm, nothing.

---

## Tech Stack

| Layer | Technology | Reason |
|-------|-----------|--------|
| Frontend | **Vite + React + TypeScript** | Fast, modern, component-driven |
| Styling | **Vanilla CSS + CSS Variables** | Full design control, dark mode support |
| Backend | **Node.js + Express** | Lightweight, simple |
| Database | **SQLite (better-sqlite3)** | Zero-config, file-based, portable |
| Email Sending | **Nodemailer** | Works with Gmail, Outlook, any SMTP |
| Email Verification | **Custom SMTP prober + DNS MX check** | Pre-send existence check |
| Rich Text Editor | **TipTap** | Best-in-class React email editor |
| Charts | **Recharts** | Easy analytics charts |
| Scheduler | **node-cron** | Delayed/timed campaign sends |
| Packaging | **pkg** | Bundles everything into `.exe` |

---

## Project Structure

```
d:\Projects\Email Campaigns Project\
├── frontend/                         # Vite + React app
│   ├── src/
│   │   ├── pages/
│   │   │   ├── Dashboard.tsx         # Stats overview + recent activity
│   │   │   ├── Campaigns.tsx         # Campaign list, status, A/B config
│   │   │   ├── Compose.tsx           # Template editor + variable substitution
│   │   │   ├── Contacts.tsx          # Contact lists + CSV import + verify emails
│   │   │   ├── Analytics.tsx         # Open/click/bounce charts per campaign
│   │   │   └── Settings.tsx          # SMTP profiles + sending limits + dark mode
│   │   ├── components/
│   │   │   ├── Layout.tsx            # Sidebar + topbar
│   │   │   ├── SmtpForm.tsx          # Add/edit SMTP profile form
│   │   │   ├── ContactTable.tsx      # Sortable contact table
│   │   │   ├── CampaignCard.tsx      # Campaign status card
│   │   │   └── TrackingModal.tsx     # Per-contact tracking detail popup
│   │   └── App.tsx
│   └── vite.config.ts
│
├── backend/
│   ├── src/
│   │   ├── routes/
│   │   │   ├── campaigns.ts          # CRUD + A/B config
│   │   │   ├── contacts.ts           # CRUD + CSV import + email verify
│   │   │   ├── send.ts               # Queue + trigger campaign send
│   │   │   ├── track.ts              # Open pixel + click redirect endpoints
│   │   │   ├── smtp.ts               # SMTP profile management + test connection
│   │   │   └── analytics.ts          # Stats queries
│   │   ├── services/
│   │   │   ├── mailer.ts             # Nodemailer wrapper (Gmail + Outlook)
│   │   │   ├── queue.ts              # Anti-ban delay + rate-limit send queue
│   │   │   ├── emailVerifier.ts      # DNS MX + SMTP RCPT probe
│   │   │   ├── tracker.ts            # Open/click event logger
│   │   │   ├── bounceHandler.ts      # Parse bounces, disable contacts
│   │   │   └── scheduler.ts          # node-cron for scheduled campaigns
│   │   ├── db/
│   │   │   ├── schema.sql            # SQLite table definitions
│   │   │   └── db.ts                 # DB connection singleton
│   │   └── index.ts                  # Express entry point + auto-open browser
│   └── package.json
│
├── package.json                      # Root scripts: dev, build, build:exe
└── README.txt                        # Friend instructions
```

---

## Database Schema

```sql
-- SMTP Profiles (Gmail, Outlook, custom)
CREATE TABLE smtp_profiles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,                  -- e.g. "My Gmail", "Business Domain"
  host TEXT NOT NULL,                  -- smtp.gmail.com / smtp-mail.outlook.com
  port INTEGER NOT NULL,               -- 587 (TLS) or 465 (SSL)
  secure INTEGER DEFAULT 0,            -- 0=STARTTLS, 1=SSL
  user TEXT NOT NULL,
  password TEXT NOT NULL,              -- stored locally (not transmitted anywhere)
  daily_limit INTEGER DEFAULT 50,
  hourly_limit INTEGER DEFAULT 10,
  warmup_mode INTEGER DEFAULT 0,       -- 0=off, 1=gradual ramp-up
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Contact Lists
CREATE TABLE contact_lists (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Contacts
CREATE TABLE contacts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  list_id INTEGER REFERENCES contact_lists(id),
  email TEXT NOT NULL,
  name TEXT,
  custom_fields TEXT,                  -- JSON: {"company": "Acme", "city": "Dubai"}
  subscribed INTEGER DEFAULT 1,        -- 0 = unsubscribed (never re-send)
  verified INTEGER DEFAULT 0,          -- 0=unchecked, 1=valid, 2=invalid, 3=unknown
  bounce_count INTEGER DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Campaigns
CREATE TABLE campaigns (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  subject_a TEXT NOT NULL,             -- Primary subject (or A variant)
  subject_b TEXT,                      -- B variant for A/B testing
  ab_split_percent INTEGER DEFAULT 50, -- % sent subject_a, rest get subject_b
  body_html TEXT NOT NULL,
  list_id INTEGER REFERENCES contact_lists(id),
  smtp_profile_id INTEGER REFERENCES smtp_profiles(id),
  status TEXT DEFAULT 'draft',         -- draft|scheduled|sending|paused|done
  scheduled_at DATETIME,
  send_delay_min INTEGER DEFAULT 3,    -- seconds
  send_delay_max INTEGER DEFAULT 10,   -- seconds
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Per-recipient send records
CREATE TABLE send_jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  campaign_id INTEGER REFERENCES campaigns(id),
  contact_id INTEGER REFERENCES contacts(id),
  subject_used TEXT,                   -- which A/B subject was used
  status TEXT DEFAULT 'pending',       -- pending|sent|failed|bounced|skipped
  sent_at DATETIME,
  error TEXT
);

-- All tracking events (open + click)
CREATE TABLE tracking_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  campaign_id INTEGER REFERENCES campaigns(id),
  contact_id INTEGER REFERENCES contacts(id),
  event_type TEXT NOT NULL,            -- 'open' | 'click'
  link_url TEXT,                       -- populated for click events
  occurred_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  ip_address TEXT,
  user_agent TEXT
);
```

---

## Anti-Ban Queue Algorithm

```
START campaign send:
  Load all contacts for campaign (status = pending, subscribed = 1)
  
  For each contact:
    ① CHECK LIMITS
       - Count emails sent this hour via this SMTP profile
       - Count emails sent today via this SMTP profile
       - If hourly_limit hit → PAUSE, wait until next hour window
       - If daily_limit hit → PAUSE, resume next day

    ② SKIP INVALID
       - If contact.verified = 2 (invalid) → mark job as 'skipped', continue
       - If contact.subscribed = 0 → mark job as 'skipped', continue

    ③ SEND EMAIL
       - Inject tracking pixel: <img src="http://localhost:3000/track/open/{cId}/{rId}">
       - Rewrite all links to: http://localhost:3000/track/click/{cId}/{rId}/{encoded_url}
       - Inject unsubscribe footer
       - Send via Nodemailer using selected SMTP profile

    ④ LOG RESULT
       - On success: update send_job.status = 'sent', send_job.sent_at = NOW
       - On bounce: update send_job.status = 'bounced', increment contact.bounce_count
                    if bounce_count >= 2: set contact.subscribed = 0 (auto-disable)

    ⑤ WAIT
       - delay = random(send_delay_min, send_delay_max) seconds
       - Sleep before next recipient
```

---

## Email Existence Check (Pre-Send Verification)

> [!NOTE]
> This runs **before** sending and can also be run on-demand per contact list.

### How it works (3-layer check):

```
Layer 1: Syntax Check
  - Validate email format with regex
  - Result: INVALID if format is wrong

Layer 2: DNS MX Record Check
  - Look up MX records for the domain (e.g. gmail.com, company.com)
  - If no MX records → domain cannot receive mail → INVALID
  - Uses Node.js built-in dns.resolveMx()

Layer 3: SMTP RCPT TO Probe (best-effort)
  - Connect to the domain's mail server
  - Send: EHLO → MAIL FROM: <verify@test.com> → RCPT TO: <target@domain.com>
  - If server responds 250 → VALID
  - If server responds 550/551/553 → INVALID (user does not exist)
  - If server responds 421/450 or times out → UNKNOWN (server blocked probe)
  - Immediately disconnect without sending

⚠️ Limitation: Gmail and Microsoft always return 250 (accept-all policy)
   for privacy reasons. The UNKNOWN result is expected for those providers.
   This check is most effective for custom/corporate domain servers.
```

---

## SMTP Configuration (Gmail vs Outlook)

### Gmail Setup
```
Host: smtp.gmail.com
Port: 587 (TLS)
User: yourname@gmail.com
Password: [App Password — requires 2FA enabled in Google Account]
Daily Safe Limit: 50/day (Gmail free limit is 500/day but stay safe)
```

### Outlook / Custom Domain (Hosted on Microsoft)
```
Host: smtp-mail.outlook.com  OR  smtp.office365.com
Port: 587 (TLS)
User: you@yourdomain.com
Password: [Your email password or App Password]
Daily Safe Limit: 300/day
```

> [!TIP]
> The app will pre-fill the correct host/port when you select Gmail or Outlook from a dropdown. You only need to enter your email and password.

---

## Tracking System

### Open Tracking
```
Each email contains:
  <img src="http://localhost:3000/track/open/CAMPAIGN_ID/CONTACT_ID" 
       width="1" height="1" style="display:none">

When mail client loads this image:
  → Express logs: campaign_id, contact_id, timestamp, IP, user-agent
  → Returns: 1x1 transparent GIF
  → Dashboard shows: "Opened on May 3 at 10:32 AM"
```

### Click Tracking
```
Links in email are rewritten:
  Original:  https://mywebsite.com/offer
  Rewritten: http://localhost:3000/track/click/CAMPAIGN_ID/CONTACT_ID/aHR0cHM...

When recipient clicks:
  → Express logs: click event with original URL + timestamp
  → 302 redirects to original URL (seamless for user)
  → Dashboard shows: "Clicked 'mywebsite.com/offer' at 10:35 AM"
```

> [!WARNING]
> Tracking only works when the `.exe` server is running on the machine that sent the emails. For permanent tracking (even after restart), the server must be running. The app will warn you if you try to close it while a campaign is pending.

---

## Build & Distribution

### Developer workflow (you)
```bash
npm run dev          # Start both frontend + backend in dev mode
npm run build        # Build frontend static files
npm run build:exe    # Package everything into MailCampaigner.exe
```

### What your friend receives
```
MailCampaigner/
├── MailCampaigner.exe    ← Double-click this to launch
├── data/                 ← Created automatically on first run
│   └── campaigns.db      ← All data stored here
└── README.txt
```

`README.txt` contents:
> Double-click **MailCampaigner.exe** to start.
> Your browser will open automatically.
> Keep this window open while using the app.
> To stop: close this window.

---

## UI Pages Summary

| Page | Key Features |
|------|-------------|
| **Dashboard** | Total sent, open rate, click rate, recent campaigns, quick actions |
| **Campaigns** | List all campaigns, status badges, A/B results, pause/resume/delete |
| **Compose** | Rich-text editor, subject A/B fields, variable picker (`{{name}}`), preview mode |
| **Contacts** | Lists manager, CSV import, email verify button, unsubscribe toggle, bounce indicator |
| **Analytics** | Per-campaign charts: opens over time, click heatmap, A/B winner |
| **Settings** | SMTP profiles (add/edit/test/delete), default send limits, dark mode toggle |

---

## Implementation Phases

### Phase 1 — Foundation (Backend + DB)
- [ ] Project scaffold (Vite frontend + Express backend monorepo)
- [ ] SQLite schema + migration runner
- [ ] SMTP profile API + test-connection endpoint
- [ ] Contact list API + CSV import + email verifier service

### Phase 2 — Campaign Engine
- [ ] Campaign CRUD API (with A/B subject fields)
- [ ] Anti-ban send queue service (delay + rate limiting)
- [ ] Nodemailer integration (Gmail + Outlook configs)
- [ ] Bounce handler service

### Phase 3 — Tracking System
- [ ] Open tracking pixel endpoint
- [ ] Click tracking redirect endpoint
- [ ] Tracking event storage + query API

### Phase 4 — Frontend UI
- [ ] Layout (sidebar nav, dark mode CSS variables)
- [ ] Dashboard page + Analytics page (charts)
- [ ] Campaigns page + Compose page (TipTap editor)
- [ ] Contacts page (table + CSV import UI)
- [ ] Settings page (SMTP form + limits)

### Phase 5 — Packaging
- [ ] Configure Express to serve Vite static build
- [ ] Auto-open browser on server start
- [ ] pkg configuration + `npm run build:exe` script
- [ ] Test distributable `.exe` on a clean machine

---

## Verification Plan

- Run full send flow against a test email on Gmail and Outlook SMTP
- Verify tracking pixel fires and records the open event
- Verify click redirect works and logs correctly
- Test A/B subject split (50/50 distribution check)
- Test email existence checker on known-valid and known-invalid addresses
- Test daily limit pause/resume behavior
- Build the `.exe` and run it on a machine without Node.js installed


import express from 'express';
import cors from 'cors';
import path from 'path';
import { initDb } from './db/db';
import smtpRoutes from './routes/smtp';
import contactRoutes from './routes/contacts';
import campaignRoutes from './routes/campaigns';
import trackRoutes from './routes/track';
import analyticsRoutes from './routes/analytics';

const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT) : 3001;
const IS_PROD = process.env.NODE_ENV === 'production' || !!(process as any).pkg;

// ── Middleware ────────────────────────────────────────────────────────────────
app.use(cors({ origin: IS_PROD ? false : 'http://localhost:5173' }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// ── API Routes ────────────────────────────────────────────────────────────────
app.use('/api/smtp', smtpRoutes);
app.use('/api/contacts', contactRoutes);
app.use('/api/campaigns', campaignRoutes);
app.use('/api/track', trackRoutes);
app.use('/api/analytics', analyticsRoutes);

// ── Serve Frontend in Production ──────────────────────────────────────────────
// When packaged as .exe, the built frontend is embedded in the binary.
if (IS_PROD) {
  // __dirname is inside the snapshot: C:\snapshot\backend\dist
  const frontendPath = path.join(__dirname, '..', 'frontend_dist');
  app.use(express.static(frontendPath));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(frontendPath, 'index.html'));
  });
}

// ── Health Check ──────────────────────────────────────────────────────────────
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', mode: IS_PROD ? 'production' : 'development' });
});

// ── Start Server ──────────────────────────────────────────────────────────────
async function start() {
  // Initialize database (runs schema migrations)
  initDb();

  app.listen(PORT, '127.0.0.1', async () => {
    const url = `http://localhost:${PORT}`;
    console.log(`\n🚀 MailCampaigner server running at ${url}`);
    console.log(`   Mode: ${IS_PROD ? 'Production' : 'Development'}\n`);

    // In production: auto-open browser
    if (IS_PROD) {
      try {
        const { default: open } = await import('open');
        await open(url);
      } catch {
        console.log(`   Open your browser and go to ${url}`);
      }
    }
  });
}

start().catch((err) => {
  console.error('Fatal error starting server:', err);
  process.exit(1);
});

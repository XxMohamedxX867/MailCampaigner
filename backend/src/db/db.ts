import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

// In production (packaged .exe), store DB next to the executable.
// In development, store in backend/data/.
function getDbPath(): string {
  // If running via pkg, process.pkg is defined.
  // We want the data directory to sit right next to the .exe file.
  if ((process as any).pkg) {
    const exeDir = path.dirname(process.execPath);
    const dataDir = path.join(exeDir, 'data');
    if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
    return path.join(dataDir, 'campaigns.db');
  }

  // Development fallback
  const dataDir = path.join(__dirname, '..', '..', 'data');
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
  return path.join(dataDir, 'campaigns.db');
}

let _db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (!_db) throw new Error('Database not initialized. Call initDb() first.');
  return _db;
}

export function initDb(): void {
  const dbPath = getDbPath();
  console.log(`[DB] Using database at: ${dbPath}`);

  _db = new Database(dbPath);

  // Enable WAL mode for better concurrent performance
  _db.pragma('journal_mode = WAL');
  _db.pragma('foreign_keys = ON');

  // Run schema migrations
  // In development/prod, tsc doesn't copy .sql to dist/db. It's in src/db.
  let schemaPath = path.join(__dirname, 'schema.sql'); // in case it gets copied
  if (!fs.existsSync(schemaPath)) {
    schemaPath = path.join(__dirname, '..', '..', 'src', 'db', 'schema.sql');
  }
  const schema = fs.readFileSync(schemaPath, 'utf-8');

  // Split by statement and run each one (handles multi-statement SQL)
  const statements = schema
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  for (const stmt of statements) {
    _db.prepare(stmt).run();
  }

  console.log('[DB] Schema applied successfully.');
}

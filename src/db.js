// =============================================================
// db.js — SQLite (Node.js'ga o'rnatilgan node:sqlite, tashqi drayversiz)
// Navbat, kontaktlar, hodisalar va yuborilgan xabarlar jurnali bitta faylda.
// Servis qayta ishga tushsa ham hech narsa yo'qolmaydi.
// =============================================================
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS contacts (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  email        TEXT,
  phone        TEXT,
  company      TEXT,
  status       TEXT NOT NULL DEFAULT 'lead',
  unsubscribed INTEGER NOT NULL DEFAULT 0,
  updated_at   INTEGER NOT NULL
);

-- Idempotentlik: bir xil hodisa ikki marta kelsa (CRM qayta yuborsa), ikkinchisi e'tiborsiz qoladi
CREATE TABLE IF NOT EXISTS events (
  id          TEXT PRIMARY KEY,
  type        TEXT NOT NULL,
  contact_id  TEXT NOT NULL,
  received_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS jobs (
  id           INTEGER PRIMARY KEY,
  sequence     TEXT NOT NULL,
  scope        TEXT NOT NULL DEFAULT '',     -- masalan bitim ID: har bir yutilgan bitimga alohida xat
  step         INTEGER NOT NULL,
  contact_id   TEXT NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  context      TEXT NOT NULL DEFAULT '{}',
  run_at       INTEGER NOT NULL,
  status       TEXT NOT NULL DEFAULT 'pending', -- pending | processing | sent | failed | cancelled
  attempts     INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER,
  last_error   TEXT,
  updated_at   INTEGER NOT NULL,
  UNIQUE (sequence, scope, contact_id, step)
);
CREATE INDEX IF NOT EXISTS jobs_due ON jobs (status, run_at);

CREATE TABLE IF NOT EXISTS messages (
  id         INTEGER PRIMARY KEY,
  job_id     INTEGER REFERENCES jobs(id) ON DELETE SET NULL,
  contact_id TEXT NOT NULL,
  channel    TEXT NOT NULL,
  recipient  TEXT NOT NULL,
  subject    TEXT,
  body       TEXT NOT NULL,
  status     TEXT NOT NULL,                  -- sent | failed
  error      TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS messages_created ON messages (created_at);
`;

export function openDb(file = ':memory:') {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  db.exec(SCHEMA);
  return db;
}

/** Bir nechta yozuvni bitta tranzaksiyada bajarish: yoki hammasi, yoki hech biri */
export function tx(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

// ---------- kontaktlar

/** CRM'dan kelgan kontakt ma'lumotini yangilash. Kelmagan maydonlar eski qiymatini saqlaydi. */
export function upsertContact(db, c, now = Date.now()) {
  db.prepare(`
    INSERT INTO contacts (id, name, email, phone, company, status, updated_at)
    VALUES (:id, :name, :email, :phone, :company, :status, :now)
    ON CONFLICT (id) DO UPDATE SET
      name    = excluded.name,
      email   = COALESCE(excluded.email, contacts.email),
      phone   = COALESCE(excluded.phone, contacts.phone),
      company = COALESCE(excluded.company, contacts.company),
      status  = COALESCE(:statusRaw, contacts.status),
      updated_at = excluded.updated_at
  `).run({
    id: c.id, name: c.name, email: c.email ?? null, phone: c.phone ?? null,
    company: c.company ?? null, status: c.status ?? 'lead', statusRaw: c.status ?? null, now,
  });
}

export function getContact(db, id) {
  const row = db.prepare('SELECT * FROM contacts WHERE id = ?').get(String(id));
  return row ? { ...row, unsubscribed: Boolean(row.unsubscribed) } : undefined;
}

export function setUnsubscribed(db, id, now = Date.now()) {
  return db.prepare('UPDATE contacts SET unsubscribed = 1, updated_at = ? WHERE id = ?').run(now, String(id)).changes > 0;
}

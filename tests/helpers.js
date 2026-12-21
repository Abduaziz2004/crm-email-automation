import { loadConfig } from '../src/config.js';
import { openDb } from '../src/db.js';
import { AutomationEngine } from '../src/engine.js';
import { Queue } from '../src/queue.js';

export const DAY = 86_400_000;
export const HOUR = 3_600_000;
// 2026-03-02 10:00 Toshkent (UTC+5) — kunduzgi vaqt
export const T0 = Date.UTC(2026, 2, 2, 5, 0, 0);

/** Haqiqiy SQLite (xotirada) + soxta kanallar: nima yuborilganini yozib boradi */
export function setup({ env = {}, fail } = {}) {
  const config = loadConfig({ PUBLIC_URL: 'https://crm.test', ...env });
  const db = openDb(':memory:');
  const queue = new Queue(db);
  const sent = [];
  const channels = {
    email: async (m) => { if (fail?.('email', m)) throw new Error('SMTP 421'); sent.push({ channel: 'email', ...m }); },
    sms: async (m) => { if (fail?.('sms', m)) throw new Error('SMS 503'); sent.push({ channel: 'sms', ...m }); },
  };
  const log = { info() {}, warn() {}, error() {} };
  const engine = new AutomationEngine({ db, queue, channels, config, log });
  return { config, db, queue, engine, sent, log };
}

export const lead = (over = {}) => ({
  id: '1', name: 'Ali Valiyev', email: 'ali@example.uz', phone: '+998901234567', status: 'lead', ...over,
});

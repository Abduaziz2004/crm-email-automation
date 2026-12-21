// =============================================================
// index.js — Servisni ishga tushirish: HTTP server + fon worker
// =============================================================
import { createChannels } from './channels.js';
import { loadConfig } from './config.js';
import { openDb } from './db.js';
import { AutomationEngine } from './engine.js';
import { Queue } from './queue.js';
import { validateSequences } from './sequences.js';
import { createServer } from './server.js';

const config = loadConfig();
const problems = validateSequences();
if (problems.length) {
  console.error(`❌ Ketma-ketliklarda xato:\n  ${problems.join('\n  ')}`);
  process.exit(1);
}

const db = openDb(config.dbFile);
const queue = new Queue(db);
const engine = new AutomationEngine({ db, queue, config, channels: createChannels(config) });
const server = createServer({ engine, queue, db, config });

// Worker: oldingi tick tugamaguncha yangisi boshlanmaydi (sekin SMTP'da ustma-ust tushmaslik uchun)
let running = null;
const timer = setInterval(() => {
  if (running) return;
  running = engine.tick()
    .then((r) => { if (r.sent + r.failed + r.retried) console.log('⏱  tick', r); })
    .catch((err) => console.error('tick xatosi:', err))
    .finally(() => { running = null; });
}, config.tickMs);

server.listen(config.port, () => {
  console.log(`⚙️  Avtomatlashtirish servisi: http://localhost:${config.port}`);
  if (!config.smtp) console.log('   SMTP sozlanmagan — xatlar konsolga chiqadi (dev rejim)');
  if (!config.webhookSecret) console.log('   ⚠️  WEBHOOK_SECRET yo\'q — /events imzosiz qabul qilinadi (faqat lokal)');
});

// To'g'ri to'xtash: joriy tick tugaydi, keyin baza yopiladi (Docker SIGTERM)
async function shutdown(signal) {
  console.log(`${signal}: to'xtatilmoqda...`);
  clearInterval(timer);
  server.close();
  await running;
  db.close();
  process.exit(0);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

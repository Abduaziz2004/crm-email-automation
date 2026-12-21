// =============================================================
// Demo ma'lumot: so'nggi 9 kundagi CRM hodisalarini "vaqt mashinasi" bilan o'ynab chiqadi.
// Dvigatel haqiqiy — faqat kanallar soxta (hech kimga xat ketmaydi).
//   DB_FILE=data/automation.db npm run demo && npm start
// =============================================================
import { rmSync } from 'node:fs';
import { loadConfig } from '../src/config.js';
import { openDb } from '../src/db.js';
import { AutomationEngine } from '../src/engine.js';
import { Queue } from '../src/queue.js';

const config = loadConfig();
rmSync(config.dbFile, { force: true });
rmSync(`${config.dbFile}-wal`, { force: true });
rmSync(`${config.dbFile}-shm`, { force: true });
const db = openDb(config.dbFile);
const queue = new Queue(db);

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const now = Date.now();
let smsFailures = 1;   // bitta SMS provayder xatosi — qayta urinish qanday ishlashini ko'rsatish uchun
const channels = {
  email: async () => {},
  sms: async () => { if (smsFailures-- > 0) throw new Error('SMS provayder xatosi: HTTP 503'); },
};
const engine = new AutomationEngine({ db, queue, config, channels, log: { info() {}, warn() {} } });

const people = [
  ['Aziz Rahimov', 'Texnomart', 9], ['Malika Yusupova', 'Artel', 8], ['Bekzod Tursunov', null, 7],
  ['Nodira Aliyeva', 'Orient Group', 6], ['Sherzod Qodirov', 'Uzum Market', 5], ['Gulnora Ismoilova', null, 4],
  ['Jamshid Karimov', 'Akfa', 3], ['Dilfuza Nazarova', 'Korzinka', 2], ['Otabek Saidov', 'Murad Buildings', 1],
  ['Kamola Ergasheva', null, 0.2],
];
const translit = (n) => n.toLowerCase().split(' ')[0].replace(/[^a-z]/g, '');
const events = [];
people.forEach(([name, company, daysAgo], i) => {
  const contact = {
    id: `crm-${101 + i}`, name, company: company ?? undefined, status: 'lead',
    email: `${translit(name)}@example.uz`, phone: `+99890${String(1112233 + i * 1111).padStart(7, '0')}`,
  };
  events.push({ at: now - daysAgo * DAY, type: 'lead.created', contact });
});
// Ikki lid sotib oldi: reklama zanjiri to'xtaydi, "bitim yutildi" zanjiri boshlanadi
events.push({ at: now - 3 * DAY, type: 'deal.won', contact: { id: 'crm-101', name: 'Aziz Rahimov', status: 'customer' },
  context: { deal: { id: 501, title: 'CRM joriy etish', amount: 48_000_000 } } });
events.push({ at: now - 1 * DAY, type: 'deal.won', contact: { id: 'crm-104', name: 'Nodira Aliyeva', status: 'customer' },
  context: { deal: { id: 502, title: 'Telegram bot integratsiyasi', amount: 18_500_000 } } });
// Biri obunadan chiqdi
events.push({ at: now - 2 * DAY, type: 'contact.unsubscribed', contact: { id: 'crm-106', name: 'Gulnora Ismoilova' } });
events.sort((a, b) => a.at - b.at);

// Vaqtni soatma-soat oldinga surib, hodisalarni va worker'ni navbat bilan ishlatamiz
let t = events[0].at;
for (const e of events) {
  for (; t < e.at; t += HOUR) await engine.tick(t);
  engine.ingest({ type: e.type, contact: e.contact, context: e.context }, e.at);
}
for (; t <= now; t += HOUR) await engine.tick(t);

const s = engine.stats();
console.log(`✅ Demo tayyor (${config.dbFile}): ${s.messages.email_sent} email, ${s.messages.sms_sent ?? 0} SMS, navbatda ${s.jobs.pending}`);
db.close();

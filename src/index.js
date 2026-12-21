// =============================================================
// index.js — Servisni ishga tushirish
//   * HTTP webhook: CRM hodisalarni POST /events ga yuboradi
//   * node-cron: har daqiqada navbatni tekshiradi
// =============================================================
import http from 'node:http';
import cron from 'node-cron';
import { Queue } from './queue.js';
import { AutomationEngine } from './engine.js';

// Demo "CRM bazasi". Haqiqiy loyihada crm-backend-api'dan so'raladi.
const contacts = new Map();

const engine = new AutomationEngine({
  queue: new Queue('queue.json'),
  getContact: async (id) => contacts.get(id),
});

// Webhook: { "event": "lead.created", "contact": {...}, "context": {...} }
const server = http.createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/events') {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      try {
        const { event, contact, context } = JSON.parse(body);
        contacts.set(contact.id, { ...contacts.get(contact.id), ...contact });
        const started = engine.trigger(event, contact, context);
        res.writeHead(202, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ accepted: true, sequences: started }));
      } catch {
        res.writeHead(400).end('{"error":"JSON noto\'g\'ri"}');
      }
    });
  } else if (req.url === '/stats') {
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(engine.stats));
  } else {
    res.writeHead(404).end();
  }
});

cron.schedule('* * * * *', () => engine.tick());

server.listen(5050, () => console.log('⚙️  Avtomatlashtirish servisi: http://localhost:5050'));

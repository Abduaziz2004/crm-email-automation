// =============================================================
// server.js — HTTP qatlam (node:http, freymvorksiz)
//
//   POST /events                 CRM webhook (HMAC imzo bilan)
//   GET  /unsubscribe/:token     tasdiqlash sahifasi
//   POST /unsubscribe/:token     obunadan chiqish (bir bosishda — RFC 8058)
//   GET  /health
//   GET  /                       dashboard            ┐
//   GET  /api/stats|jobs|messages|sequences           │ ADMIN_TOKEN (Basic auth)
//   GET  /api/preview/:template  xatni oldindan ko'rish│
//   POST /api/test-event         dashboard'dan sinov  ┘
// =============================================================
import { createHmac, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import { parseEvent } from './events.js';
import { verifyUnsubscribeToken } from './unsubscribe.js';

const MAX_BODY = 64 * 1024;
const DASHBOARD = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');

class HttpError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    Object.assign(this, { status, extra });
  }
}

const SAMPLE = {
  id: 'preview', name: 'Aziz Rahimov', email: 'aziz@example.uz', phone: '+998901112233', company: 'Texnomart',
};
const SAMPLE_CONTEXT = { deal: { id: 1, title: 'CRM joriy etish', amount: 48_000_000 } };

export function createServer({ engine, queue, db, config, log = console }) {
  const routes = [
    ['GET', /^\/health$/, () => json(200, { status: 'ok' })],
    ['POST', /^\/events$/, receiveEvent],
    ['GET', /^\/unsubscribe\/([\w.-]+)$/, unsubscribePage],
    ['POST', /^\/unsubscribe\/([\w.-]+)$/, unsubscribeConfirm],
    ['GET', /^\/$/, admin(() => html(200, DASHBOARD))],
    ['GET', /^\/api\/stats$/, admin(() => json(200, engine.stats()))],
    ['GET', /^\/api\/jobs$/, admin((req, url) => json(200, queue.list({ status: url.searchParams.get('status') || undefined })))],
    ['GET', /^\/api\/messages$/, admin(() => json(200, recentMessages()))],
    ['GET', /^\/api\/sequences$/, admin(() => json(200, sequenceInfo()))],
    ['GET', /^\/api\/preview\/(\w+)$/, admin(preview)],
    ['POST', /^\/api\/test-event$/, admin(testEvent)],
  ];

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    let reply;
    try {
      const match = routes.find(([m, re]) => re.test(url.pathname) && m === req.method);
      if (!match) {
        const exists = routes.some(([, re]) => re.test(url.pathname));
        throw new HttpError(exists ? 405 : 404, exists ? 'Method not allowed' : 'Topilmadi');
      }
      const params = url.pathname.match(match[1]).slice(1);
      reply = await match[2](req, url, ...params);
    } catch (err) {
      if (!(err instanceof HttpError)) log.error?.(err);
      if (err instanceof HttpError) {
        const { headers, ...extra } = err.extra;
        reply = json(err.status, { error: err.message, ...extra }, headers);
      } else {
        reply = json(500, { error: 'Ichki xato' });
      }
    }
    res.writeHead(reply.status, {
      'Content-Type': reply.type,
      'X-Content-Type-Options': 'nosniff',
      ...reply.headers,
    });
    res.end(reply.body);
  });
  return server;

  // ---------- handlers

  async function receiveEvent(req) {
    const raw = await readBody(req);
    if (config.webhookSecret) verifySignature(raw, req.headers['x-signature']);
    const parsed = parseEvent(parseJson(raw), req.headers['x-event-id']);
    if (!parsed.ok) throw new HttpError(422, "Hodisa noto'g'ri", { details: parsed.errors });
    const result = engine.ingest(parsed.event);
    return json(result.duplicate ? 200 : 202, { accepted: !result.duplicate, ...result });
  }

  function unsubscribePage(req, url, token) {
    const contact = contactFromToken(token);
    // GET hech narsani o'zgartirmaydi: pochta antiviruslari havolalarni oldindan ochib chiqadi
    return html(200, page('Obunadan chiqish', `
      <p>${esc(contact.name)}, ${esc(config.brand.name)} xatlarini endi olishni xohlamaysizmi?</p>
      <form method="post"><button>Ha, obunadan chiqish</button></form>`));
  }

  function unsubscribeConfirm(req, url, token) {
    const contact = contactFromToken(token);
    engine.unsubscribe(contact.id);
    return html(200, page('Tayyor ✓', `<p>Siz obunadan chiqdingiz. Boshqa reklama xatlari yuborilmaydi.</p>`));
  }

  function contactFromToken(token) {
    const id = verifyUnsubscribeToken(config.appSecret, token);
    const contact = id && db.prepare('SELECT id, name FROM contacts WHERE id = ?').get(id);
    if (!contact) throw new HttpError(404, "Havola noto'g'ri yoki eskirgan");
    return contact;
  }

  function preview(req, url, name) {
    if (!engine.templates[name]) throw new HttpError(404, 'Shablon topilmadi');
    return html(200, engine.compose({ channel: 'email', template: name }, SAMPLE, SAMPLE_CONTEXT).html);
  }

  async function testEvent(req) {
    const parsed = parseEvent(parseJson(await readBody(req)));
    if (!parsed.ok) throw new HttpError(422, "Hodisa noto'g'ri", { details: parsed.errors });
    const result = engine.ingest(parsed.event);
    const tick = await engine.tick();          // demo uchun: 0-kundagi xabarlar darhol ketadi
    return json(202, { ...result, tick });
  }

  function recentMessages() {
    return db.prepare(`
      SELECT m.id, m.channel, m.recipient, m.subject, m.body, m.status, m.error, m.created_at,
             c.name AS contact_name, j.sequence
      FROM messages m JOIN contacts c ON c.id = m.contact_id LEFT JOIN jobs j ON j.id = m.job_id
      ORDER BY m.created_at DESC, m.id DESC LIMIT 50`).all();
  }

  function sequenceInfo() {
    return Object.entries(engine.sequences).map(([name, s]) => ({
      name, title: s.title, trigger: s.trigger,
      steps: s.steps.map((st) => ({
        afterDays: st.afterDays, channel: st.channel, template: st.template,
        // SMS: namunaviy kontakt bilan to'ldirilgan matn — xom {{shablon}} emas
        label: st.channel === 'email' ? engine.templates[st.template].title : engine.compose(st, SAMPLE, SAMPLE_CONTEXT).text,
      })),
    }));
  }

  // ---------- yordamchilar

  /** Dashboard va /api: ADMIN_TOKEN bilan Basic auth. Production'da token bo'lmasa — yopiq. */
  function admin(handler) {
    return (req, ...rest) => {
      if (config.adminToken) {
        const [scheme, value] = (req.headers.authorization ?? '').split(' ');
        const password = scheme === 'Basic' ? Buffer.from(value ?? '', 'base64').toString().split(':').slice(1).join(':') : '';
        if (!safeEqual(password, config.adminToken)) {
          throw new HttpError(401, 'Avtorizatsiya kerak', { headers: { 'WWW-Authenticate': 'Basic realm="automation"' } });
        }
      } else if (config.production) {
        throw new HttpError(403, "Dashboard o'chirilgan: ADMIN_TOKEN o'rnatilmagan");
      }
      return handler(req, ...rest);
    };
  }

  function verifySignature(raw, header) {
    const expected = `sha256=${createHmac('sha256', config.webhookSecret).update(raw).digest('hex')}`;
    if (!safeEqual(String(header ?? ''), expected)) throw new HttpError(401, "Imzo noto'g'ri (X-Signature)");
  }
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(new HttpError(413, "So'rov juda katta (64 KB gacha)"));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function parseJson(raw) {
  try {
    return JSON.parse(raw.toString('utf8'));
  } catch {
    throw new HttpError(400, "JSON noto'g'ri");
  }
}

function safeEqual(a, b) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const json = (status, data, headers) => ({ status, type: 'application/json; charset=utf-8', body: JSON.stringify(data), headers });
const html = (status, body) => ({ status, type: 'text/html; charset=utf-8', body });
const page = (title, body) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>${title}</title><style>body{font-family:Segoe UI,Arial,sans-serif;background:#f4f5f7;display:grid;place-items:center;min-height:90vh;margin:0}
main{background:#fff;padding:36px;border-radius:14px;max-width:420px;box-shadow:0 4px 24px #0001}h1{margin-top:0;font-size:22px}
button{background:#4f46e5;color:#fff;border:0;padding:12px 20px;border-radius:8px;font:600 15px inherit;font-family:inherit;cursor:pointer}</style>
<main><h1>${title}</h1>${body}</main>`;

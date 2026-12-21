import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getContact, upsertContact } from '../src/db.js';
import { BACKOFF, MAX_ATTEMPTS } from '../src/queue.js';
import { DAY, HOUR, lead, setup, T0 } from './helpers.js';

const ev = (type, contact = lead(), extra = {}) => ({ type, contact, ...extra });

test("new_lead: xatlar kunma-kun ketadi va hech biri ikki marta yuborilmaydi", async () => {
  const { engine, sent } = setup();
  assert.deepEqual(engine.ingest(ev('lead.created'), T0).sequences, ['new_lead']);

  await engine.tick(T0);
  assert.deepEqual(sent.map((s) => s.subject), ['Xush kelibsiz, Ali! 👋']);
  await engine.tick(T0 + HOUR);                       // qayta tick — dublikat yo'q
  assert.equal(sent.length, 1);
  await engine.tick(T0 + 2 * DAY);
  await engine.tick(T0 + 5 * DAY);
  await engine.tick(T0 + 6 * DAY);
  assert.deepEqual(sent.map((s) => s.channel), ['email', 'email', 'email', 'sms']);
  assert.equal(sent[3].text, "Ali, 15% chegirma ertaga tugaydi! Savollar: +998 71 200 00 00");
});

test('email: matn versiyasi va bir bosishda obunadan chiqish sarlavhalari bor', async () => {
  const { engine, sent } = setup();
  engine.ingest(ev('lead.created', lead({ company: 'Artel' })), T0);
  await engine.tick(T0);
  const [mail] = sent;
  assert.match(mail.html, /<b>Artel<\/b> jamoasi/);
  assert.match(mail.text, /Artel jamoasi/);
  assert.match(mail.headers['List-Unsubscribe'], /^<https:\/\/crm\.test\/unsubscribe\/[\w-]+\.[\w-]+>$/);
  assert.equal(mail.headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
});

test("bir xil hodisa ikki marta kelsa — e'tiborsiz (idempotentlik)", () => {
  const { engine, queue } = setup();
  assert.equal(engine.ingest({ id: 'evt-1', ...ev('lead.created') }, T0).duplicate, false);
  assert.equal(engine.ingest({ id: 'evt-1', ...ev('lead.created') }, T0).duplicate, true);
  // Boshqa ID bilan, lekin o'sha lid — zanjir qayta boshlanmaydi
  assert.deepEqual(engine.ingest({ id: 'evt-2', ...ev('lead.created') }, T0).sequences, []);
  assert.equal(queue.counts().pending, 4);
});

test("deal.won: har bir bitimga alohida xat (scope)", async () => {
  const { engine, sent } = setup();
  const customer = lead({ status: 'customer' });
  engine.ingest(ev('deal.won', customer, { context: { deal: { id: 1, title: 'CRM', amount: 1e6 } } }), T0);
  engine.ingest(ev('deal.won', customer, { context: { deal: { id: 2, title: 'Bot', amount: 2e6 } } }), T0);
  await engine.tick(T0);
  const mails = sent.filter((s) => s.channel === 'email');
  assert.equal(mails.length, 2);
  assert.match(mails[1].html, /2 000 000 so&#39;m/);
});

test("lid mijozga aylansa — reklama zanjiri to'xtaydi", async () => {
  const { engine, sent, queue } = setup();
  engine.ingest(ev('lead.created'), T0);
  await engine.tick(T0);
  engine.ingest(ev('contact.updated', lead({ status: 'customer' })), T0 + DAY);
  await engine.tick(T0 + 7 * DAY);
  assert.equal(sent.length, 1);
  assert.equal(queue.counts().cancelled, 3);
});

test("obunadan chiqqan kontaktga hech narsa yuborilmaydi", async () => {
  const { engine, sent, queue } = setup();
  engine.ingest(ev('lead.created'), T0);
  engine.ingest(ev('contact.unsubscribed'), T0);
  await engine.tick(T0 + 7 * DAY);
  assert.equal(sent.length, 0);
  assert.equal(queue.counts().cancelled, 4);
  // Keyingi hodisalar ham xat boshlamaydi
  engine.ingest(ev('deal.won', lead({ status: 'customer' }), { context: { deal: { id: 9 } } }), T0);
  await engine.tick(T0 + DAY);
  assert.equal(sent.length, 0);
});

test("SMS tunda yuborilmaydi — ertalab 9:00 ga suriladi", async () => {
  const { engine, sent, queue } = setup();
  const night = Date.UTC(2026, 2, 2, 18, 0);          // 23:00 Toshkent
  engine.ingest(ev('deal.won', lead({ status: 'customer' }), { context: { deal: { id: 1, title: 'X', amount: 1 } } }), night);
  const r = await engine.tick(night);
  assert.deepEqual([r.sent, r.deferred], [1, 1]);     // email ketdi, SMS kutadi
  const sms = queue.list({ status: 'pending' }).find((j) => j.step === 1);
  assert.equal(sms.run_at, Date.UTC(2026, 2, 3, 4, 0)); // 09:00 Toshkent
  assert.equal(sms.attempts, 0);                       // urinish hisoblanmaydi
  await engine.tick(sms.run_at);
  assert.deepEqual(sent.map((s) => s.channel), ['email', 'sms']);
});

test("email yo'q kontakt: email qadami bekor, SMS baribir ketadi", async () => {
  const { engine, sent, queue } = setup();
  engine.ingest(ev('lead.created', lead({ email: undefined })), T0);
  await engine.tick(T0 + 6 * DAY);
  assert.deepEqual(sent.map((s) => s.channel), ['sms']);
  assert.equal(queue.list({ status: 'cancelled' })[0].last_error, "kontaktda email yo'q");
});

test('provayder xatosi: 1 → 5 → 30 daqiqa kutib qayta urinish, keyin failed', async () => {
  const { engine, queue, db } = setup({ fail: () => true });
  engine.ingest(ev('lead.created'), T0);
  let t = T0;
  const outcomes = [];
  for (let i = 0; i < MAX_ATTEMPTS; i++) {
    const r = await engine.tick(t);
    outcomes.push(r.failed ? 'failed' : 'retried');
    const job = queue.get(1);
    if (i < BACKOFF.length) assert.equal(job.run_at, t + BACKOFF[i]);
    t = job.run_at;
  }
  assert.deepEqual(outcomes, ['retried', 'retried', 'retried', 'failed']);
  assert.equal(queue.get(1).status, 'failed');
  assert.equal(queue.get(1).last_error, 'SMTP 421');
  assert.equal(db.prepare("SELECT COUNT(*) n FROM messages WHERE status = 'failed'").get().n, 4);
});

test("vaqtincha xato: qayta urinishda muvaffaqiyatli yuboriladi", async () => {
  let calls = 0;
  const { engine, sent } = setup({ fail: () => ++calls === 1 });
  engine.ingest(ev('lead.created'), T0);
  assert.equal((await engine.tick(T0)).retried, 1);
  assert.equal((await engine.tick(T0 + BACKOFF[0])).sent, 1);
  assert.equal(sent.length, 1);
});

test('atomar band qilish: ikkinchi worker o\'sha vazifani olmaydi; lease tugasa qaytadi', () => {
  const { engine, queue } = setup();
  engine.ingest(ev('lead.created'), T0);
  assert.equal(queue.claimDue(T0).length, 1);
  assert.equal(queue.claimDue(T0).length, 0);              // parallel worker
  assert.equal(queue.claimDue(T0 + 6 * 60_000).length, 1);  // birinchi worker "o'ldi" — lease tugadi
});

test("o'chirilgan ketma-ketlikdagi vazifa bekor qilinadi", async () => {
  const { engine, queue } = setup();
  engine.ingest(ev('lead.created'), T0);
  engine.sequences = {};
  assert.equal((await engine.tick(T0)).skipped, 1);
  assert.match(queue.get(1).last_error, /o'chirilgan/);
});

test("kontakt yangilanishi bo'sh maydonlarni o'chirib yubormaydi", () => {
  const { db } = setup();
  upsertContact(db, lead({ company: 'Artel' }), T0);
  upsertContact(db, { id: '1', name: 'Ali Valiyev' }, T0);
  const c = getContact(db, '1');
  assert.deepEqual([c.email, c.company, c.status], ['ali@example.uz', 'Artel', 'lead']);
});

test('statistika', async () => {
  const { engine } = setup();
  engine.ingest(ev('lead.created'), T0);
  await engine.tick(T0);
  const s = engine.stats();
  assert.equal(s.messages.email_sent, 1);
  assert.equal(s.jobs.pending, 3);
  assert.deepEqual(s.contacts, { total: 1, unsubscribed: 0 });
});

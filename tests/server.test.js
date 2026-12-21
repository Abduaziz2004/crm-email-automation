import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { after, before, test } from 'node:test';
import { createServer } from '../src/server.js';
import { unsubscribeToken } from '../src/unsubscribe.js';
import { setup } from './helpers.js';

const SECRET = 'whsec_test';
let ctx, base, server;

before(async () => {
  ctx = setup({ env: { WEBHOOK_SECRET: SECRET, ADMIN_TOKEN: 'admin-pass' } });
  server = createServer({ ...ctx });
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const sign = (body) => `sha256=${createHmac('sha256', SECRET).update(body).digest('hex')}`;
const event = (id = 'e1', contact = {}) => JSON.stringify({
  id, event: 'lead.created', contact: { id: 'c1', name: 'Malika Yusupova', email: 'malika@x.uz', ...contact },
});
const post = (body, headers = {}) => fetch(`${base}/events`, { method: 'POST', body, headers: { 'X-Signature': sign(body), ...headers } });
const adminAuth = { Authorization: `Basic ${Buffer.from('admin:admin-pass').toString('base64')}` };

test('health', async () => {
  assert.deepEqual(await (await fetch(`${base}/health`)).json(), { status: 'ok' });
});

test("webhook: imzo to'g'ri — 202, takror — 200 duplicate", async () => {
  const body = event();
  const r1 = await post(body);
  assert.equal(r1.status, 202);
  assert.deepEqual(await r1.json(), { accepted: true, duplicate: false, sequences: ['new_lead'] });
  const r2 = await post(body);
  assert.equal(r2.status, 200);
  assert.equal((await r2.json()).duplicate, true);
});

test("webhook: imzosiz yoki soxta imzo — 401", async () => {
  const body = event('e2');
  assert.equal((await fetch(`${base}/events`, { method: 'POST', body })).status, 401);
  assert.equal((await post(body, { 'X-Signature': sign('boshqa tana') })).status, 401);
});

test("webhook: noto'g'ri JSON — 400, validatsiya — 422 tafsilotlar bilan", async () => {
  assert.equal((await post('{yomon')).status, 400);
  const r = await post(event('e3', { email: 'yomon', name: 'A' }));
  assert.equal(r.status, 422);
  assert.equal((await r.json()).details.length, 2);
});

test('webhook: 64 KB dan katta tana — 413', async () => {
  const r = await post(JSON.stringify({ x: 'a'.repeat(70_000) })).catch((e) => e);
  assert.ok(r.status === 413 || r instanceof Error);
});

test('obunadan chiqish: GET faqat sahifa, POST obunani bekor qiladi', async () => {
  const token = unsubscribeToken(ctx.config.appSecret, 'c1');
  const page = await fetch(`${base}/unsubscribe/${token}`);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /Malika Yusupova/);
  assert.equal(ctx.engine.stats().contacts.unsubscribed, 0);    // GET hech narsani o'zgartirmadi

  assert.equal((await fetch(`${base}/unsubscribe/${token}`, { method: 'POST' })).status, 200);
  assert.equal(ctx.engine.stats().contacts.unsubscribed, 1);
  assert.equal(ctx.queue.counts().pending, 0);
});

test('obunadan chiqish: soxta token — 404', async () => {
  const fake = unsubscribeToken('boshqa-kalit', 'c1');
  assert.equal((await fetch(`${base}/unsubscribe/${fake}`, { method: 'POST' })).status, 404);
});

test('admin: tokensiz 401, token bilan dashboard va API', async () => {
  const r = await fetch(`${base}/api/stats`);
  assert.equal(r.status, 401);
  assert.match(r.headers.get('www-authenticate'), /Basic/);
  assert.equal((await fetch(`${base}/`, { headers: adminAuth })).status, 200);
  const seqs = await (await fetch(`${base}/api/sequences`, { headers: adminAuth })).json();
  assert.deepEqual(seqs.map((s) => s.name), ['new_lead', 'deal_won', 'reactivation']);
  const preview = await (await fetch(`${base}/api/preview/deal_won`, { headers: adminAuth })).text();
  assert.match(preview, /48 000 000 so&#39;m/);
  assert.equal((await fetch(`${base}/api/preview/yoq`, { headers: adminAuth })).status, 404);
});

test('admin: sinov hodisasi darhol 0-kun xatini yuboradi', async () => {
  const r = await fetch(`${base}/api/test-event`, {
    method: 'POST', headers: adminAuth,
    body: JSON.stringify({ event: 'lead.created', contact: { id: 'c9', name: 'Test Lid', email: 't@x.uz' } }),
  });
  assert.equal(r.status, 202);
  assert.equal((await r.json()).tick.sent, 1);
  const msgs = await (await fetch(`${base}/api/messages`, { headers: adminAuth })).json();
  assert.equal(msgs[0].contact_name, 'Test Lid');
  const jobs = await (await fetch(`${base}/api/jobs?status=pending`, { headers: adminAuth })).json();
  assert.ok(jobs.every((j) => j.status === 'pending'));
});

test("404 va 405", async () => {
  assert.equal((await fetch(`${base}/yoq`)).status, 404);
  assert.equal((await fetch(`${base}/events`)).status, 405);
});

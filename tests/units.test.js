import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadConfig } from '../src/config.js';
import { normalizePhone, parseEvent } from '../src/events.js';
import { quietUntil } from '../src/quiet-hours.js';
import { SEQUENCES, sequencesFor, validateSequences } from '../src/sequences.js';
import { unsubscribeToken, verifyUnsubscribeToken } from '../src/unsubscribe.js';

const QH = { start: 21, end: 9, utcOffset: 5 };
const tashkent = (h, m = 0, day = 2) => Date.UTC(2026, 2, day, h - 5, m);

test('tungi soatlar: kunduzi null, kechasi — ertalab 9:00 gacha', () => {
  assert.equal(quietUntil(tashkent(10), QH), null);
  assert.equal(quietUntil(tashkent(20, 59), QH), null);
  assert.equal(quietUntil(tashkent(21), QH), tashkent(9, 0, 3));      // kechqurun → ertasi kuni
  assert.equal(quietUntil(tashkent(23, 30), QH), tashkent(9, 0, 3));
  assert.equal(quietUntil(tashkent(3), QH), tashkent(9, 0, 2));       // tunda → shu kuni ertalab
  assert.equal(quietUntil(tashkent(9), QH), null);
});

test("tungi soatlar: yarim tundan o'tmaydigan oraliq ham ishlaydi", () => {
  const lunch = { start: 13, end: 14, utcOffset: 5 };
  assert.equal(quietUntil(tashkent(13, 30), lunch), tashkent(14));
  assert.equal(quietUntil(tashkent(15), lunch), null);
});

test('obunadan chiqish tokeni: imzo tekshiriladi', () => {
  const token = unsubscribeToken('s3cret', '42');
  assert.equal(verifyUnsubscribeToken('s3cret', token), '42');
  assert.equal(verifyUnsubscribeToken('boshqa', token), null);
  const forged = `${Buffer.from('43').toString('base64url')}.${token.split('.')[1]}`;
  assert.equal(verifyUnsubscribeToken('s3cret', forged), null);      // ID'ni almashtirib bo'lmaydi
  assert.equal(verifyUnsubscribeToken('s3cret', 'garbage'), null);
});

test('telefon normallashtirish', () => {
  assert.equal(normalizePhone('+998 (90) 123-45-67'), '+998901234567');
  assert.equal(normalizePhone('901234567'), '+998901234567');
  assert.equal(normalizePhone('12345'), null);
  assert.equal(normalizePhone(''), undefined);
});

test("hodisa validatsiyasi: to'g'ri hodisa normallashtiriladi", () => {
  const r = parseEvent({ event: 'lead.created', contact: { id: 7, name: '  Malika   Yusupova ', email: 'M@X.UZ', phone: '935554433' } });
  assert.ok(r.ok);
  assert.deepEqual(r.event.contact, { id: '7', name: 'Malika Yusupova', email: 'm@x.uz', phone: '+998935554433', company: undefined, status: undefined });
});

test('hodisa validatsiyasi: barcha xatolar birdaniga qaytadi', () => {
  const r = parseEvent({ event: 'DROP TABLE', contact: { name: 'A', email: 'yomon', phone: '123', status: 'vip' }, context: [] });
  assert.equal(r.ok, false);
  assert.equal(r.errors.length, 7);
  assert.equal(parseEvent([]).ok, false);
});

test("ketma-ketliklar konfiguratsiyasi to'g'ri va xatolar topiladi", () => {
  assert.deepEqual(validateSequences(), []);
  const bad = { x: { steps: [{ afterDays: 3, channel: 'email', template: 'yoq' }, { afterDays: 1, channel: 'fax' }] } };
  assert.equal(validateSequences(bad).length, 3);
  assert.deepEqual(sequencesFor('lead.created').map((s) => s.name), ['new_lead']);
  assert.equal(sequencesFor('nomalum').length, 0);
  assert.ok(SEQUENCES.deal_won.scope({ deal: { id: 5 } }) === 5);
});

test("config: production'da maxfiy kalitlarsiz ishga tushmaydi", () => {
  assert.throws(() => loadConfig({ NODE_ENV: 'production' }), /APP_SECRET/);
  assert.throws(() => loadConfig({ NODE_ENV: 'production', APP_SECRET: 'x'.repeat(32) }), /WEBHOOK_SECRET/);
  const c = loadConfig({ NODE_ENV: 'production', APP_SECRET: 'x'.repeat(32), WEBHOOK_SECRET: 'w', PUBLIC_URL: 'https://a.uz/' });
  assert.equal(c.publicUrl, 'https://a.uz');
  assert.equal(loadConfig({}).smtp, null);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { htmlToText, render } from '../src/template.js';

test("o'zgaruvchi, filtr, shart va XSS himoyasi", () => {
  const out = render('Salom {{name | first}}{{#if company}} ({{company}}){{/if}} {{x}}', {
    name: 'Aziz Rahimov', company: 'Artel', x: '<script>',
  });
  assert.equal(out, 'Salom Aziz (Artel) &lt;script&gt;');
});

test("shart yolg'on bo'lsa blok chiqmaydi, ichma-ich qiymat va money filtri", () => {
  assert.equal(render('A{{#if company}}B{{/if}}C', {}), 'AC');
  assert.equal(render('{{deal.amount | money}}', { deal: { amount: 48000000 } }, { escape: false }), "48 000 000 so'm");
});

test('SMS uchun escape o\'chiriladi (oddiy matn)', () => {
  assert.equal(render("{{name}}", { name: "O'g'il" }, { escape: false }), "O'g'il");
  assert.equal(render("{{name}}", { name: "O'g'il" }), 'O&#39;g&#39;il');
});

test("noma'lum filtr — darhol xato (jim bo'sh matn emas)", () => {
  assert.throws(() => render('{{name | nope}}', { name: 'x' }), /filtr/);
});

test('HTML → matn: havolalar va ro\'yxat saqlanadi', () => {
  const text = htmlToText('<p>Salom &amp; xush kelibsiz</p><ul><li>bir</li><li>ikki</li></ul><a href="https://x.uz">Bosing</a>');
  assert.equal(text, 'Salom & xush kelibsiz\n• bir\n• ikki\nBosing (https://x.uz)');
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render } from '../src/template.js';
import { Queue } from '../src/queue.js';
import { AutomationEngine } from '../src/engine.js';

const DAY = 86_400_000;

test('shablon: o\'zgaruvchi, filtr, shart va XSS himoyasi', () => {
  const out = render('Salom {{name | first}}{{#if company}} ({{company}}){{/if}} {{x}}', {
    name: 'Aziz Rahimov', company: 'Artel', x: '<script>',
  });
  assert.equal(out, 'Salom Aziz (Artel) &lt;script&gt;');
});

test('new_lead zanjiri vaqt bo\'yicha yuboriladi va mijozga aylansa to\'xtaydi', async () => {
  const sent = [];
  const contact = { id: 1, name: 'Ali Valiyev', email: 'ali@x.uz', phone: '+998901234567', status: 'lead' };
  const engine = new AutomationEngine({
    queue: new Queue(null), // faylga yozmaydi
    getContact: async () => contact,
    channels: {
      sendEmail: async (m) => sent.push(m.subject),
      sendSms: async (m) => sent.push('SMS'),
    },
  });

  const t0 = Date.now();
  engine.trigger('lead.created', contact);
  await engine.tick(t0);            // 0-kun: welcome
  assert.equal(sent.length, 1);
  await engine.tick(t0 + 2 * DAY);  // 2-kun: case study
  assert.equal(sent.length, 2);

  contact.status = 'customer';      // mijoz sotib oldi
  await engine.tick(t0 + 7 * DAY);  // qolgan xatlar yuborilmasligi kerak
  assert.equal(sent.length, 2);
});

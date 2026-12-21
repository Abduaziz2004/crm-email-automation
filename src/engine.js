// =============================================================
// engine.js — Avtomatlashtirish dvigateli
//   ingest(event) — CRM hodisasi: kontaktni saqlash + mos zanjirlarni navbatga qo'yish (bitta tranzaksiya)
//   tick(now)     — vaqti kelgan xabarlarni yuborish
//
// Har bir xabar yuborishdan oldin qayta tekshiriladi: obunadan chiqqanmi, mijozga aylanganmi,
// email/telefoni bormi, hozir tunmi. Shuning uchun navbatdagi eski reja hech qachon noo'rin xat yubormaydi.
// =============================================================
import { randomUUID } from 'node:crypto';
import { getContact, setUnsubscribed, tx, upsertContact } from './db.js';
import { quietUntil } from './quiet-hours.js';
import { SEQUENCES, sequencesFor } from './sequences.js';
import { htmlToText, render } from './template.js';
import { TEMPLATES } from './templates.js';
import { unsubscribeToken } from './unsubscribe.js';

export class AutomationEngine {
  /**
   * @param {object} deps
   * @param {import('node:sqlite').DatabaseSync} deps.db
   * @param {import('./queue.js').Queue} deps.queue
   * @param {{email: Function, sms: Function}} deps.channels
   * @param {ReturnType<import('./config.js').loadConfig>} deps.config
   */
  constructor({ db, queue, channels, config, sequences = SEQUENCES, templates = TEMPLATES, log = console }) {
    Object.assign(this, { db, queue, channels, config, sequences, templates, log });
  }

  /** CRM hodisasini qabul qilish. Qaytaradi: { duplicate, sequences: [...] } */
  ingest({ id = randomUUID(), type, contact, context = {} }, now = Date.now()) {
    return tx(this.db, () => {
      const fresh = this.db.prepare('INSERT OR IGNORE INTO events (id, type, contact_id, received_at) VALUES (?, ?, ?, ?)')
        .run(id, type, contact.id, now).changes === 1;
      if (!fresh) return { duplicate: true, sequences: [] };

      upsertContact(this.db, contact, now);
      if (type === 'contact.unsubscribed') {
        this.unsubscribe(contact.id, now);
        return { duplicate: false, sequences: [] };
      }
      const started = [];
      for (const seq of sequencesFor(type, this.sequences)) {
        if (this.queue.enqueueSequence(seq, contact.id, context, now) > 0) started.push(seq.name);
      }
      return { duplicate: false, sequences: started };
    });
  }

  unsubscribe(contactId, now = Date.now()) {
    const ok = setUnsubscribed(this.db, contactId, now);
    if (ok) this.queue.cancelFor(contactId, null, 'obunadan chiqdi', now);
    return ok;
  }

  /** Bir martalik ishlov: vaqti kelgan vazifalarni yuborish */
  async tick(now = Date.now()) {
    const result = { sent: 0, skipped: 0, deferred: 0, retried: 0, failed: 0 };
    for (const job of this.queue.claimDue(now, this.config.batchSize)) {
      result[await this.#process(job, now)]++;
    }
    return result;
  }

  async #process(job, now) {
    const seq = this.sequences[job.sequence];
    const step = seq?.steps[job.step];
    if (!step) {
      this.queue.cancel(job.id, "ketma-ketlik konfiguratsiyadan o'chirilgan", now);
      return 'skipped';
    }

    const contact = getContact(this.db, job.contact_id);
    if (contact.unsubscribed) {
      this.queue.cancelFor(contact.id, null, 'obunadan chiqqan', now);
      return 'skipped';
    }
    if (seq.stopIf?.(contact)) {
      // Faqat shu zanjir to'xtaydi: masalan, sotib olgan mijozga "chegirma" xatlari kerak emas
      this.queue.cancelFor(contact.id, job.sequence, "to'xtash sharti bajarildi", now);
      return 'skipped';
    }
    const recipient = step.channel === 'email' ? contact.email : contact.phone;
    if (!recipient) {
      this.queue.cancel(job.id, step.channel === 'email' ? "kontaktda email yo'q" : "kontaktda telefon yo'q", now);
      return 'skipped';
    }
    if (step.channel === 'sms') {
      const later = quietUntil(now, this.config.quietHours);
      if (later) {
        this.queue.reschedule(job.id, later, now);
        return 'deferred';
      }
    }

    const message = this.compose(step, contact, job.context);
    try {
      if (step.channel === 'email') {
        await this.channels.email({
          to: recipient, subject: message.subject, html: message.html, text: htmlToText(message.html),
          // Gmail/Yahoo 2024 talabi: bir bosishda obunadan chiqish (RFC 8058)
          headers: {
            'List-Unsubscribe': `<${message.unsubscribeUrl}>`,
            'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
          },
        });
      } else {
        await this.channels.sms({ phone: recipient, text: message.text });
      }
      this.queue.complete(job.id, now);
      this.#log(job, contact, step.channel, recipient, message, 'sent', null, now);
      return 'sent';
    } catch (err) {
      const outcome = this.queue.retry(job, err.message, now);
      this.#log(job, contact, step.channel, recipient, message, 'failed', err.message, now);
      this.log.warn?.(`⚠️  ${job.sequence}#${job.step} → ${recipient}: ${err.message} (${outcome})`);
      return outcome === 'failed' ? 'failed' : 'retried';
    }
  }

  /** Xabar matnini tayyorlash (dashboard'dagi oldindan ko'rish ham shuni ishlatadi) */
  compose(step, contact, context = {}) {
    const unsubscribeUrl = `${this.config.publicUrl}/unsubscribe/${unsubscribeToken(this.config.appSecret, contact.id)}`;
    const data = { ...context, ...contact, brand: this.config.brand, unsubscribeUrl };
    if (step.channel === 'sms') return { text: render(step.sms, data, { escape: false }), unsubscribeUrl };
    const tpl = this.templates[step.template];
    return { subject: render(tpl.subject, data, { escape: false }), html: render(tpl.html, data), unsubscribeUrl };
  }

  stats() {
    const messages = this.db.prepare(`
      SELECT channel, status, COUNT(*) AS n FROM messages GROUP BY channel, status`).all();
    const contacts = this.db.prepare(`
      SELECT COUNT(*) AS total, SUM(unsubscribed) AS unsubscribed FROM contacts`).get();
    return {
      jobs: this.queue.counts(),
      messages: Object.fromEntries(messages.map((m) => [`${m.channel}_${m.status}`, m.n])),
      contacts: { total: contacts.total, unsubscribed: contacts.unsubscribed ?? 0 },
    };
  }

  #log(job, contact, channel, recipient, message, status, error, now) {
    this.db.prepare(`
      INSERT INTO messages (job_id, contact_id, channel, recipient, subject, body, status, error, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(job.id, contact.id, channel, recipient, message.subject ?? null,
        channel === 'sms' ? message.text : htmlToText(message.html).slice(0, 2000), status, error, now);
  }
}

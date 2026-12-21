// =============================================================
// engine.js — Avtomatlashtirish dvigateli
//   1) trigger(event, contact) — CRM'dan hodisa keladi -> ketma-ketlik navbatga
//   2) tick()                  — har daqiqada vaqti kelgan xabarlarni yuboradi
// =============================================================
import { render } from './template.js';
import { TEMPLATES } from './templates.js';
import { SEQUENCES, sequencesFor } from './sequences.js';
import { sendEmail, sendSms } from './channels.js';

export class AutomationEngine {
  /**
   * @param {object} deps
   * @param {import('./queue.js').Queue} deps.queue
   * @param {(id:number)=>Promise<object>} deps.getContact — CRM'dan kontaktni olish
   * @param {object} [deps.channels] — test uchun almashtirish mumkin
   */
  constructor({ queue, getContact, channels = { sendEmail, sendSms } }) {
    this.queue = queue;
    this.getContact = getContact;
    this.channels = channels;
    this.stats = { sent: 0, failed: 0, skipped: 0 };
  }

  trigger(event, contact, context = {}) {
    const seqs = sequencesFor(event);
    seqs.forEach((s) => this.queue.enqueueSequence(s, contact, context));
    return seqs.map((s) => s.name);
  }

  async tick(now = Date.now()) {
    for (const job of this.queue.due(now)) {
      const contact = await this.getContact(job.contactId);
      const seq = SEQUENCES[job.sequence];

      // To'xtash sharti: masalan, lid allaqachon mijozga aylangan
      if (!contact || seq.stopIf?.(contact) || contact.unsubscribed) {
        this.queue.cancelFor(job.contactId, job.sequence);
        this.stats.skipped++;
        continue;
      }

      const data = { ...contact, ...job.context, unsubscribeUrl: `https://example.uz/u/${contact.id}` };
      try {
        if (job.step.channel === 'sms') {
          await this.channels.sendSms({ phone: contact.phone, text: render(job.step.sms, data) });
        } else {
          const tpl = TEMPLATES[job.step.template];
          await this.channels.sendEmail({ to: contact.email, subject: render(tpl.subject, data), html: render(tpl.html, data) });
        }
        this.queue.mark(job.id, 'sent');
        this.stats.sent++;
      } catch (err) {
        // Xato bo'lsa 3 martagacha qayta urinamiz, har safar 10 daqiqa kechiktirib
        const attempts = (job.attempts ?? 0) + 1;
        this.queue.mark(job.id, attempts >= 3 ? 'failed' : 'pending', {
          attempts, error: err.message, runAt: now + 10 * 60 * 1000,
        });
        this.stats.failed++;
      }
    }
    return this.stats;
  }
}

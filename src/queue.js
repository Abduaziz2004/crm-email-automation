// =============================================================
// queue.js — Rejalashtirilgan xabarlar navbati
// Soddalik uchun JSON faylda saqlanadi. Katta hajm uchun Redis + BullMQ
// yoki PostgreSQL jadvaliga almashtiriladi (interfeys o'zgarmaydi).
// =============================================================
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const DAY = 24 * 60 * 60 * 1000;

export class Queue {
  constructor(file = 'queue.json') {
    this.file = file;
    this.jobs = file && existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : [];
  }

  save() {
    if (this.file) writeFileSync(this.file, JSON.stringify(this.jobs, null, 2));
  }

  /** Ketma-ketlikning barcha qadamlarini kelajakdagi vaqt bilan navbatga qo'yadi */
  enqueueSequence(sequence, contact, context = {}, now = Date.now()) {
    for (const [index, step] of sequence.steps.entries()) {
      this.jobs.push({
        id: `${sequence.name}:${contact.id}:${index}`,
        sequence: sequence.name,
        contactId: contact.id,
        step,
        context,
        runAt: now + step.afterDays * DAY,
        status: 'pending',
      });
    }
    this.save();
  }

  /** Vaqti kelgan va hali yuborilmagan vazifalar */
  due(now = Date.now()) {
    return this.jobs.filter((j) => j.status === 'pending' && j.runAt <= now);
  }

  mark(id, status, extra = {}) {
    const job = this.jobs.find((j) => j.id === id);
    if (job) Object.assign(job, { status, ...extra, updatedAt: Date.now() });
    this.save();
  }

  /** Kontakt uchun qolgan barcha xabarlarni bekor qilish */
  cancelFor(contactId, sequence) {
    this.jobs
      .filter((j) => j.contactId === contactId && j.status === 'pending' && (!sequence || j.sequence === sequence))
      .forEach((j) => (j.status = 'cancelled'));
    this.save();
  }
}

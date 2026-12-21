// =============================================================
// queue.js — Rejalashtirilgan xabarlar navbati (SQLite ustida)
//
//  * enqueue idempotent: UNIQUE(sequence, scope, contact, step) — dublikat xat bo'lmaydi
//  * claimDue atomar: vazifa "processing" ga o'tadi va lease oladi. Bir nechta worker
//    bir vaqtda ishlasa ham bitta xat ikki marta yuborilmaydi; worker o'lib qolsa,
//    lease tugagach vazifa boshqa worker'ga qaytadi.
//  * Xatoda eksponensial kutish: 1 → 5 → 30 daqiqa, so'ng "failed".
// =============================================================

const DAY = 86_400_000;
const MINUTE = 60_000;
export const BACKOFF = [1 * MINUTE, 5 * MINUTE, 30 * MINUTE];
export const MAX_ATTEMPTS = BACKOFF.length + 1;
const LEASE_MS = 5 * MINUTE;

const parse = (row) => row && { ...row, context: JSON.parse(row.context) };

export class Queue {
  constructor(db) {
    this.db = db;
  }

  /** Ketma-ketlikning barcha qadamlarini kelajakdagi vaqt bilan qo'yadi. Qaytaradi: yangi qo'shilganlar soni */
  enqueueSequence(sequence, contactId, context = {}, now = Date.now()) {
    const scope = String(sequence.scope?.(context) ?? '');
    const insert = this.db.prepare(`
      INSERT OR IGNORE INTO jobs (sequence, scope, step, contact_id, context, run_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)`);
    let added = 0;
    sequence.steps.forEach((step, index) => {
      added += insert.run(sequence.name, scope, index, String(contactId), JSON.stringify(context),
        now + step.afterDays * DAY, now).changes;
    });
    return added;
  }

  /** Vaqti kelgan vazifalarni atomar "band qilish" */
  claimDue(now = Date.now(), limit = 50) {
    return this.db.prepare(`
      UPDATE jobs SET status = 'processing', locked_until = :lease, updated_at = :now
      WHERE id IN (
        SELECT id FROM jobs
        WHERE (status = 'pending' AND run_at <= :now)
           OR (status = 'processing' AND locked_until <= :now)
        ORDER BY run_at LIMIT :limit)
      RETURNING *`).all({ now, lease: now + LEASE_MS, limit }).map(parse).sort((a, b) => a.run_at - b.run_at);
  }

  complete(id, now = Date.now()) {
    this.#set(id, { status: 'sent', locked_until: null, last_error: null }, now);
  }

  /** Xato: keyingi urinishni kechiktirib rejalashtiradi yoki butunlay "failed" qiladi */
  retry(job, error, now = Date.now()) {
    const attempts = job.attempts + 1;
    const final = attempts >= MAX_ATTEMPTS;
    this.#set(job.id, {
      status: final ? 'failed' : 'pending',
      attempts,
      last_error: String(error).slice(0, 500),
      locked_until: null,
      run_at: final ? job.run_at : now + BACKOFF[attempts - 1],
    }, now);
    return final ? 'failed' : 'retry';
  }

  /** Urinish hisoblanmaydi — masalan, tungi vaqt tufayli ertalabga surish */
  reschedule(id, runAt, now = Date.now()) {
    this.#set(id, { status: 'pending', run_at: runAt, locked_until: null }, now);
  }

  cancel(id, reason, now = Date.now()) {
    this.#set(id, { status: 'cancelled', last_error: reason, locked_until: null }, now);
  }

  /** Kontaktning (ixtiyoriy: bitta ketma-ketlikdagi) qolgan barcha xabarlarini bekor qilish */
  cancelFor(contactId, sequence, reason, now = Date.now()) {
    return this.db.prepare(`
      UPDATE jobs SET status = 'cancelled', last_error = ?, locked_until = NULL, updated_at = ?
      WHERE contact_id = ? AND status IN ('pending', 'processing') AND (? IS NULL OR sequence = ?)`)
      .run(reason, now, String(contactId), sequence ?? null, sequence ?? null).changes;
  }

  get(id) {
    return parse(this.db.prepare('SELECT * FROM jobs WHERE id = ?').get(id));
  }

  list({ status, limit = 50 } = {}) {
    return this.db.prepare(`
      SELECT j.*, c.name AS contact_name FROM jobs j JOIN contacts c ON c.id = j.contact_id
      WHERE (? IS NULL OR j.status = ?) ORDER BY j.run_at DESC LIMIT ?`)
      .all(status ?? null, status ?? null, limit).map(parse);
  }

  counts() {
    const out = { pending: 0, processing: 0, sent: 0, failed: 0, cancelled: 0 };
    for (const r of this.db.prepare('SELECT status, COUNT(*) AS n FROM jobs GROUP BY status').all()) out[r.status] = r.n;
    return out;
  }

  #set(id, fields, now) {
    const keys = Object.keys(fields);
    this.db.prepare(`UPDATE jobs SET ${keys.map((k) => `${k} = :${k}`).join(', ')}, updated_at = :now WHERE id = :id`)
      .run({ ...fields, now, id });
  }
}

// =============================================================
// events.js — CRM'dan keladigan hodisani tekshirish va normallashtirish.
// Tashqi ma'lumotga hech qachon ishonmaymiz: noto'g'ri hodisa navbatga tushmaydi.
// =============================================================

const EVENT_RE = /^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/;          // lead.created, contact.inactive_60d
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const STATUSES = ['lead', 'customer', 'churned'];

/** "+998 (90) 123-45-67", "901234567" → "+998901234567". Noto'g'ri bo'lsa null */
export function normalizePhone(raw) {
  if (raw == null || raw === '') return undefined;
  let d = String(raw).replace(/\D/g, '');
  if (d.length === 9) d = `998${d}`;
  return /^998\d{9}$/.test(d) ? `+${d}` : null;
}

/**
 * @returns {{ ok: true, event: object } | { ok: false, errors: string[] }}
 */
export function parseEvent(body, headerId) {
  const errors = [];
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok: false, errors: ["Tana JSON obyekt bo'lishi kerak"] };

  const { event: type, contact = {}, context = {} } = body;
  if (typeof type !== 'string' || !EVENT_RE.test(type)) errors.push('event: "lead.created" ko\'rinishida bo\'lishi kerak');

  const id = contact.id;
  if (!(typeof id === 'string' || Number.isInteger(id)) || String(id).length === 0 || String(id).length > 64) {
    errors.push('contact.id: majburiy (satr yoki butun son)');
  }
  const name = typeof contact.name === 'string' ? contact.name.trim().replace(/\s+/g, ' ') : '';
  if (name.length < 2 || name.length > 120) errors.push('contact.name: 2–120 belgi');

  const email = contact.email ? String(contact.email).trim().toLowerCase() : undefined;
  if (email !== undefined && !EMAIL_RE.test(email)) errors.push("contact.email: noto'g'ri format");

  const phone = normalizePhone(contact.phone);
  if (phone === null) errors.push("contact.phone: O'zbekiston raqami kutilgan (+998XXXXXXXXX)");

  if (contact.status !== undefined && !STATUSES.includes(contact.status)) {
    errors.push(`contact.status: ${STATUSES.join(' | ')}`);
  }
  if (typeof context !== 'object' || context === null || Array.isArray(context)) errors.push("context: obyekt bo'lishi kerak");

  const eventId = body.id ?? headerId;
  if (eventId !== undefined && (typeof eventId !== 'string' || eventId.length > 100)) errors.push('id: 100 belgigacha satr');

  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    event: {
      id: eventId,
      type,
      contact: { id: String(id), name, email, phone, company: contact.company?.trim() || undefined, status: contact.status },
      context,
    },
  };
}

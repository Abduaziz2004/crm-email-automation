// =============================================================
// Obunadan chiqish havolasi: kontakt ID + HMAC imzo.
// Imzosiz bo'lsa, birov boshqa ID'larni terib hammani obunadan chiqarib yuborishi mumkin edi.
// =============================================================
import { createHmac, timingSafeEqual } from 'node:crypto';

const sign = (secret, id) => createHmac('sha256', secret).update(`unsub:${id}`).digest('base64url').slice(0, 22);

export function unsubscribeToken(secret, contactId) {
  return `${Buffer.from(String(contactId)).toString('base64url')}.${sign(secret, contactId)}`;
}

/** To'g'ri token bo'lsa kontakt ID, aks holda null */
export function verifyUnsubscribeToken(secret, token) {
  const [idPart, sig] = String(token).split('.');
  if (!idPart || !sig) return null;
  const id = Buffer.from(idPart, 'base64url').toString();
  const expected = Buffer.from(sign(secret, id));
  const given = Buffer.from(sig);
  return given.length === expected.length && timingSafeEqual(given, expected) ? id : null;
}

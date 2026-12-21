// =============================================================
// Tungi soatlar: SMS kechasi kelsa mijozning g'ashiga tegadi.
// Agar hozir "jim" oraliqda bo'lsak — keyingi ruxsat etilgan vaqtni qaytaradi, aks holda null.
// Oraliq yarim tundan o'tishi mumkin (21 → 9).
// =============================================================
const HOUR = 3_600_000;

export function quietUntil(now, { start, end, utcOffset }) {
  const offset = utcOffset * HOUR;
  const local = new Date(now + offset);             // UTC metodlari bilan "mahalliy" vaqt sifatida o'qiymiz
  const h = local.getUTCHours();
  const quiet = start > end ? h >= start || h < end : h >= start && h < end;
  if (!quiet) return null;

  const next = new Date(local);
  next.setUTCHours(end, 0, 0, 0);
  if (next <= local) next.setUTCDate(next.getUTCDate() + 1);
  return next.getTime() - offset;
}

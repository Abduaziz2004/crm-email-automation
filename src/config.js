// =============================================================
// config.js — Barcha sozlamalar muhit o'zgaruvchilaridan (12-factor)
// =============================================================

const HOUR = 3_600_000;

export function loadConfig(env = process.env) {
  const production = env.NODE_ENV === 'production';
  const appSecret = env.APP_SECRET ?? (production ? '' : 'dev-secret-faqat-lokal-uchun');
  if (production && appSecret.length < 32) {
    throw new Error("APP_SECRET kamida 32 belgi bo'lishi kerak (openssl rand -hex 32)");
  }
  if (production && !env.WEBHOOK_SECRET) {
    throw new Error("Production'da WEBHOOK_SECRET majburiy — aks holda har kim xat yuborishni boshlay oladi");
  }

  return {
    production,
    port: Number(env.PORT ?? 5050),
    dbFile: env.DB_FILE ?? 'data/automation.db',
    publicUrl: (env.PUBLIC_URL ?? `http://localhost:${env.PORT ?? 5050}`).replace(/\/$/, ''),
    tickMs: Number(env.TICK_MS ?? 30_000),
    batchSize: Number(env.BATCH_SIZE ?? 50),

    appSecret,                                   // obunadan chiqish tokenlarini imzolash
    webhookSecret: env.WEBHOOK_SECRET ?? '',     // CRM so'rovlarining HMAC imzosi
    adminToken: env.ADMIN_TOKEN ?? '',           // dashboard va /api uchun (Basic auth paroli)

    // SMS faqat kunduzi: 21:00–09:00 (Toshkent, UTC+5) oralig'idagi xabarlar ertalabga suriladi
    quietHours: {
      start: Number(env.QUIET_START ?? 21),
      end: Number(env.QUIET_END ?? 9),
      utcOffset: Number(env.UTC_OFFSET ?? 5),
    },

    brand: {
      name: env.BRAND_NAME ?? 'SmartCRM',
      phone: env.BRAND_PHONE ?? '+998 71 200 00 00',
      site: env.BRAND_SITE ?? 'https://example.uz',
    },
    mailFrom: env.MAIL_FROM ?? 'SmartCRM <no-reply@example.uz>',
    smtp: env.SMTP_HOST
      ? { host: env.SMTP_HOST, port: Number(env.SMTP_PORT ?? 587), user: env.SMTP_USER, pass: env.SMTP_PASS }
      : null,
    sms: env.SMS_API_URL ? { url: env.SMS_API_URL, token: env.SMS_API_TOKEN ?? '' } : null,
  };
}

export { HOUR };

// =============================================================
// channels.js — Yuborish kanallari: Email (SMTP) va SMS (HTTP provayder)
// Sozlanmagan bo'lsa — dev rejim: xabar konsolga chiqadi va jurnalga yoziladi.
// =============================================================
import nodemailer from 'nodemailer';

export function createChannels(config, log = console) {
  const transporter = config.smtp
    ? nodemailer.createTransport({
        host: config.smtp.host,
        port: config.smtp.port,
        secure: config.smtp.port === 465,
        auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
        pool: true,            // bitta ulanish orqali ko'p xat
      })
    : null;

  return {
    async email({ to, subject, html, text, headers }) {
      if (!transporter) {
        log.info(`📧 [DEV] → ${to} | ${subject}`);
        return { dev: true };
      }
      const info = await transporter.sendMail({ from: config.mailFrom, to, subject, html, text, headers });
      return { id: info.messageId };
    },

    /**
     * O'zbekistonda Eskiz.uz, PlayMobile kabi provayderlar ishlatiladi —
     * so'rov formati shu yerda moslashtiriladi.
     */
    async sms({ phone, text }) {
      if (!config.sms) {
        log.info(`📱 [DEV] → ${phone} | ${text}`);
        return { dev: true };
      }
      const res = await fetch(config.sms.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.sms.token}` },
        body: JSON.stringify({ mobile_phone: phone.replace('+', ''), message: text }),
        signal: AbortSignal.timeout(10_000),     // provayder osilib qolsa navbat to'xtamasin
      });
      if (!res.ok) throw new Error(`SMS provayder xatosi: HTTP ${res.status}`);
      return res.json().catch(() => ({}));
    },
  };
}

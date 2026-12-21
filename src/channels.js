// =============================================================
// channels.js — Yuborish kanallari: Email (SMTP) va SMS
// SMTP sozlanmagan bo'lsa, xatlar konsolga chiqariladi (dev rejim).
// =============================================================
import nodemailer from 'nodemailer';

const transporter = process.env.SMTP_HOST
  ? nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    })
  : null;

export async function sendEmail({ to, subject, html }) {
  if (!transporter) {
    console.log(`📧 [DEV] -> ${to} | ${subject}`);
    return { dev: true };
  }
  return transporter.sendMail({ from: process.env.MAIL_FROM || 'SmartCRM <no-reply@example.uz>', to, subject, html });
}

/**
 * SMS yuborish. O'zbekistonda Eskiz.uz yoki PlayMobile kabi provayderlar
 * ishlatiladi — shu funksiya ichida ularning API'si chaqiriladi.
 */
export async function sendSms({ phone, text }) {
  if (!process.env.SMS_API_URL) {
    console.log(`📱 [DEV] -> ${phone} | ${text}`);
    return { dev: true };
  }
  const res = await fetch(process.env.SMS_API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.SMS_API_TOKEN}` },
    body: JSON.stringify({ mobile_phone: phone.replace('+', ''), message: text }),
  });
  if (!res.ok) throw new Error(`SMS xatosi: ${res.status}`);
  return res.json();
}

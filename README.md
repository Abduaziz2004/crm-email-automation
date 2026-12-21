# ✉️ CRM Marketing Automation

Lidlarni avtomatik "isitadigan" **email va SMS ketma-ketliklari** dvigateli. CRM'da hodisa yuz berganda (yangi lid, bitim yutildi, mijoz faolsiz) tegishli zanjir ishga tushadi va xabarlar belgilangan kunlarda yuboriladi.

> Drip-campaign engine for a CRM: event triggers, multi-step email/SMS sequences, stop conditions, retries, and a tiny safe template engine.

## ✨ Imkoniyatlar
- ⚡ **Trigger'lar** — `lead.created`, `deal.won`, `contact.inactive_60d`
- 🪜 **Ko'p bosqichli zanjirlar** — 0, 2, 5, 6-kunlarda turli xabarlar
- 🛑 **To'xtash sharti** — lid mijozga aylansa qolgan xatlar bekor qilinadi
- ✉️ **Email (SMTP / nodemailer)** va 📱 **SMS** (Eskiz / PlayMobile uchun tayyor)
- 🧩 **Shablonlar** — `{{name | first}}`, `{{#if company}}`, `{{deal.amount | money}}`, XSS himoyasi
- 🔁 **Qayta urinish** — 3 martagacha
- 🌐 **Webhook** — `POST /events`, statistika `GET /stats`

## 🚀 Ishga tushirish
```bash
npm install
npm start      # http://localhost:5050
npm test
```
```bash
curl -X POST localhost:5050/events -H "Content-Type: application/json" -d '{
  "event":"lead.created",
  "contact":{"id":7,"name":"Malika Yusupova","email":"malika@example.uz","phone":"+998935554433","status":"lead"}}'
```

SMTP uchun muhit o'zgaruvchilari: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`. SMS: `SMS_API_URL`, `SMS_API_TOKEN`.

## 📁 Tuzilma
```
src/
 ├─ engine.js      # trigger + tick, to'xtash shartlari, retry
 ├─ sequences.js   # zanjirlar konfiguratsiyasi
 ├─ templates.js   # email shablonlari
 ├─ template.js    # shablon dvigateli
 ├─ queue.js       # rejalashtirilgan vazifalar navbati
 ├─ channels.js    # email / SMS
 └─ index.js       # webhook server + cron
```

## 💼 Buyurtmachi uchun
Mijozlaringizga to'g'ri vaqtda to'g'ri xabar — qo'lda ishsiz. Telegram, WhatsApp kanallari va A/B test qo'shish mumkin.

MIT License

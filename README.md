<div align="center">

# ✉️ CRM Marketing Automation

**Lidlarni avtomatik «isitadigan» email va SMS ketma-ketliklari servisi. CRM hodisasi kelsa, kerakli xabarlar o'z vaqtida ketadi**

[![CI](https://github.com/Abduaziz2004/crm-email-automation/actions/workflows/ci.yml/badge.svg)](https://github.com/Abduaziz2004/crm-email-automation/actions/workflows/ci.yml)
![Node.js](https://img.shields.io/badge/Node.js-22%20%7C%2024-339933?logo=nodedotjs&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-node%3Asqlite-003B57?logo=sqlite)
![Tests](https://img.shields.io/badge/tests-37%20passed-brightgreen)
![Coverage](https://img.shields.io/badge/coverage-99%25-brightgreen)
![Docker](https://img.shields.io/badge/Docker-ready-2496ED?logo=docker&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-blue)

*Event-driven drip-campaign service for a CRM: HMAC-signed idempotent webhooks, durable SQLite job queue with atomic claiming, leases and exponential backoff, quiet hours for SMS, signed one-click unsubscribe (RFC 8058), safe template engine, and an admin dashboard. One runtime dependency (nodemailer).*

<img src="docs/dashboard.png" alt="Dashboard" width="900">

</div>

---

## Bu nima va nima uchun kerak

Lid saytdan ariza qoldiradi. Keyin menejer unga o'z vaqtida xat yozishni unutadi va lid boshqa kompaniyaga ketib qoladi. Bu servis shu jarayonni avtomatlashtiradi:

```
lead.created  →  darhol: «Xush kelibsiz»  →  2-kun: mijoz tajribasi  →  5-kun: chegirma  →  6-kun: SMS eslatma
                                     ⛔ lid sotib olsa — reklama xatlari o'sha zahoti to'xtaydi
deal.won      →  darhol: «Shartnoma tuzildi» + SMS  →  30-kun: fikr-mulohaza so'rovi
contact.inactive_60d  →  «Sizni sog'indik» + 7-kun: SMS
```

## ✨ Imkoniyatlar

| | |
|---|---|
| 🪜 **Ketma-ketliklar** | ko'p qadamli email va SMS zanjirlari bitta konfiguratsiya faylida. Ishga tushishda tekshiriladi: xato shablon nomi production'gacha yetib bormaydi |
| 🛑 **Aqlli to'xtash** | har bir xabar yuborishdan oldin kontakt qayta tekshiriladi: mijozga aylanganmi, obunadan chiqqanmi, email yoki telefoni bormi |
| 🌙 **Tungi soatlar** | 21:00–09:00 oralig'ida SMS yuborilmaydi, ertalabga suriladi (Toshkent vaqti) |
| 🔁 **Ishonchli navbat** | SQLite'da saqlanadi va servis qayta ishga tushsa ham yo'qolmaydi. Xato bo'lsa 1, 5 va 30 daqiqadan keyin qayta uriniladi |
| 🔐 **Imzolangan webhook** | HMAC-SHA256 (GitHub va Stripe'dagidek). Imzosiz so'rov rad etiladi |
| ♻️ **Idempotentlik** | CRM bir hodisani ikki marta yuborsa ham, mijoz ikkita xat olmaydi |
| 🚪 **Obunadan chiqish** | imzolangan havola va Gmail/Yahoo talab qiladigan `List-Unsubscribe` sarlavhasi bor. Havolani almashtirib boshqani obunadan chiqarib bo'lmaydi |
| 📊 **Dashboard** | statistika, zanjirlar sxemasi, xatlarni oldindan ko'rish, yuborilgan xabarlar jurnali, navbat va sinov hodisasi yuborish formasi |

| Zanjirlar va xatni oldindan ko'rish | Xat mijozda shunday ko'rinadi |
|---|---|
| <img src="docs/sequences.png" width="520"> | <img src="docs/email-deal-won.png" width="330"> |

<details><summary>Boshqa skrinshotlar: «Xush kelibsiz» xati, obunadan chiqish sahifasi</summary>
<img src="docs/email-welcome.png" width="380"> <img src="docs/unsubscribe.png" width="380">
</details>

## 🏗 Arxitektura

```mermaid
flowchart LR
    CRM[CRM] -->|POST /events<br/>X-Signature: HMAC| S[server.js<br/>imzo, validatsiya]
    S --> E[engine.ingest<br/>tranzaksiya]
    E --> DB[(SQLite<br/>contacts · events · jobs · messages)]
    W[worker<br/>har 30 s] --> T[engine.tick]
    T -->|claimDue: atomar + lease| DB
    T --> C{kanal}
    C -->|SMTP| M[📧 Email]
    C -->|HTTP| SMS[📱 Eskiz / PlayMobile]
    U[Mijoz] -->|/unsubscribe/:token| S
```

```
src/
 ├─ server.js       HTTP: webhook, obunadan chiqish, admin API (freymvorksiz node:http)
 ├─ events.js       kelgan hodisani tekshirish va normallashtirish (telefon → +998…)
 ├─ engine.js       ⭐ ingest (hodisa → zanjir) va tick (yuborishdan oldingi tekshiruvlar)
 ├─ queue.js        ⭐ navbat: idempotent enqueue, atomar claim, lease, backoff
 ├─ db.js           SQLite sxemasi (node:sqlite, Node.js'ga o'rnatilgan)
 ├─ sequences.js    zanjirlar konfiguratsiyasi va uni tekshirish
 ├─ templates.js    email shablonlari
 ├─ template.js     shablon dvigateli: {{var | filtr}}, {{#if}}, XSS himoyasi, HTML → matn
 ├─ quiet-hours.js  tungi soatlar
 ├─ unsubscribe.js  HMAC bilan imzolangan obunadan chiqish tokeni
 ├─ channels.js     SMTP (nodemailer) va SMS provayder (10 s timeout)
 └─ index.js        ishga tushirish, worker, to'g'ri to'xtash (SIGTERM)
public/index.html   dashboard
scripts/demo.js     9 kunlik tarixni «vaqt mashinasi» bilan o'ynab beradigan demo
```

**Muhim yechimlar:**
- **Bitta xat ikki marta yuborilmaydi:**
  - `UNIQUE(sequence, scope, contact, step)` va `events.id` ikki marta navbatga tushishning oldini oladi;
  - `UPDATE … RETURNING` bilan atomar «band qilish» bor, shuning uchun bir nechta worker parallel ishlasa ham xat takrorlanmaydi;
  - worker ishlayotganda o'chib qolsa, lease muddati tugagach vazifa navbatga qaytadi.
- **Reja emas, joriy holat muhim.** Navbatga 5 kun oldin qo'yilgan «chegirma» xati yuborish vaqtida qayta tekshiriladi. Shu orada lid sotib olgan bo'lsa, xat yuborilmaydi.
- **`scope`** orqali har bir yutilgan bitimga alohida «rahmat» xati ketadi. Lekin bir lid uchun «xush kelibsiz» zanjiri qayta boshlanmaydi.
- **GET hech narsani o'zgartirmaydi.** Pochta antiviruslari xatdagi havolalarni oldindan ochib chiqadi. Agar GET so'rovi obunadan chiqarsa, mijozlar o'zlari bilmagan holda ro'yxatdan chiqib ketardi. Shuning uchun obunadan chiqish faqat POST orqali ishlaydi.
- **Bog'liqliklar minimal.** Ishlash uchun faqat `nodemailer` kerak. SQLite, HTTP, kriptografiya va testlar Node.js'ning o'zida bor.

## 🚀 Ishga tushirish

```bash
git clone https://github.com/Abduaziz2004/crm-email-automation.git
cd crm-email-automation && npm install
npm run demo      # 10 ta kontakt va 9 kunlik tarixdan iborat demo baza
npm start         # http://localhost:5050 — dashboard
```

**Docker:**
```bash
cp .env.example .env    # APP_SECRET, WEBHOOK_SECRET, ADMIN_TOKEN ni to'ldiring
docker compose up -d --build
```

**CRM tomonidan hodisa yuborish:**
```bash
BODY='{"id":"evt-1001","event":"lead.created","contact":{"id":7,"name":"Malika Yusupova","email":"malika@example.uz","phone":"+998935554433"}}'
SIG="sha256=$(printf '%s' "$BODY" | openssl dgst -sha256 -hmac "$WEBHOOK_SECRET" -hex | awk '{print $NF}')"
curl -X POST localhost:5050/events -H "X-Signature: $SIG" -d "$BODY"
# 202 {"accepted":true,"duplicate":false,"sequences":["new_lead"]}
```

| Hodisa | Nima bo'ladi |
|---|---|
| `lead.created` | «Yangi lid» zanjiri boshlanadi |
| `deal.won` (`context.deal`) | «Bitim yutildi» zanjiri ishga tushadi (har bir bitim uchun alohida) |
| `contact.inactive_60d` | «Qayta faollashtirish» zanjiri boshlanadi |
| `contact.updated` | ma'lumot yangilanadi (`status: customer` bo'lsa reklama zanjiri to'xtaydi) |
| `contact.unsubscribed` | rejalashtirilgan barcha xabarlar bekor qilinadi |

Production rejimida servis `APP_SECRET` va `WEBHOOK_SECRET` berilmasa ishga tushmaydi. Dashboard'ga faqat `ADMIN_TOKEN` bilan kiriladi.

## 🧪 Testlar

```bash
npm test               # 37 ta test
npm run test:coverage  # qamrov: 99% qator (CI'da 90% dan past bo'lsa xato)
```

Testlar haqiqiy SQLite bazasida ishlaydi, faqat email va SMS kanallari soxta. Vaqt parametr sifatida beriladi, shuning uchun «6 kun o'tdi» kabi holatlar bir zumda tekshiriladi. Tekshiriladigan holatlar:
- zanjir kunma-kun yuboriladi;
- takroriy hodisa ikkinchi marta navbatga tushmaydi;
- lid mijozga aylansa yoki obunadan chiqsa, zanjir to'xtaydi;
- tunda SMS ertalabga suriladi;
- xatoda 1 → 5 → 30 daqiqalik qayta urinishlar, keyin `failed` holati;
- parallel worker'lar va lease;
- soxta imzo va soxta obunadan chiqish tokeni rad etiladi;
- 413 / 422 / 401 javoblari.

CI Node 22 va 24 da testlarni ishlatadi. So'ng Docker obrazini yig'ib quyidagilarni tekshiradi:
- maxfiy kalitlarsiz servis ishga tushmaydi;
- imzolangan hodisa 202 bilan qabul qilinadi;
- imzosiz hodisa 401 bilan rad etiladi;
- admin API parolsiz yopiq.

## 💼 Buyurtmachilar uchun

Lidga birinchi 5 daqiqada javob berish sotuvga aylanish ehtimolini bir necha barobar oshiradi. Bu servis shu ishni har kuni, xatosiz va menejerning vaqtini olmasdan bajaradi.

Sizning biznesingizga moslab:
- **Telegram** va **WhatsApp** kanallari, **Eskiz.uz** yoki **PlayMobile** orqali SMS;
- sizning shablonlaringiz va zanjirlaringiz: tug'ilgan kun tabrigi, to'lov eslatmasi, savatda qolgan mahsulot;
- amoCRM, Bitrix24 yoki o'zingizning CRM'ingiz bilan webhook orqali integratsiya;
- A/B testlar, xat ochilishi va havolaga bosish statistikasi.

📩 Bog'lanish: GitHub profilim orqali yoki issue qoldiring.

---

<div align="center">MIT License · © 2026 Abduaziz Tojiboyev</div>

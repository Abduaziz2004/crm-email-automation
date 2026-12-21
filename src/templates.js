// =============================================================
// Email shablonlari. Har birida mavzu (subject) va HTML tana bor.
// {{brand.*}}, {{unsubscribeUrl}} — dvigatel avtomatik qo'shadi.
// =============================================================

const button = (href, text) =>
  `<a href="${href}" style="display:inline-block;background:#4f46e5;color:#fff;padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:600">${text}</a>`;

export const layout = (body) => `<!doctype html>
<html><body style="margin:0;background:#f4f5f7;padding:32px 12px">
<div style="font-family:Segoe UI,Arial,sans-serif;max-width:560px;margin:auto;background:#fff;padding:32px;border-radius:14px;color:#1f2937;line-height:1.6">
  <div style="font-size:20px;font-weight:700;color:#4f46e5;margin-bottom:20px">✉ {{brand.name}}</div>
  ${body}
  <hr style="border:none;border-top:1px solid #eee;margin:28px 0 16px">
  <div style="color:#9ca3af;font-size:12px">{{brand.name}} · {{brand.phone}}<br>
  Bu xatlarni olishni xohlamasangiz: <a href="{{unsubscribeUrl}}" style="color:#9ca3af">obunadan chiqish</a></div>
</div></body></html>`;

export const TEMPLATES = {
  welcome: {
    title: 'Xush kelibsiz',
    subject: 'Xush kelibsiz, {{name | first}}! 👋',
    html: layout(`
      <p>Assalomu alaykum, {{name | first}}!</p>
      <p>Arizangiz uchun rahmat{{#if company}} — <b>{{company}}</b> jamoasi bilan ishlashdan xursandmiz{{/if}}.</p>
      <p>Menejerimiz 24 soat ichida siz bilan bog'lanadi va ehtiyojlaringizni aniqlaydi.</p>`),
  },
  case_study: {
    title: 'Mijoz tajribasi',
    subject: '{{name | first}}, mijozimiz lidlarni 3 baravar tez qayta ishlay boshladi',
    html: layout(`
      <p>Chakana savdo tarmog'idagi mijozimiz CRM joriy qilgach, lidga javob berish vaqti 3 soatdan 1 soatga tushdi.</p>
      <ul><li>barcha murojaatlar bitta joyda</li><li>menejerlar uchun avtomatik eslatmalar</li><li>har kuni savdo hisoboti</li></ul>
      <p>${button('{{brand.site}}/case', "Keysni o'qish →")}</p>`),
  },
  offer: {
    title: 'Chegirma taklifi',
    subject: '🎁 {{name | first}}, faqat siz uchun: 15% chegirma',
    html: layout(`
      <p>{{name | first}}, hamon o'ylayapsizmi? Shu hafta ichida buyurtma bersangiz — <b>15% chegirma</b>.</p>
      <p>${button('{{brand.site}}/offer', 'Chegirmani olish')}</p>`),
  },
  deal_won: {
    title: 'Shartnoma tuzildi',
    subject: 'Shartnoma tuzildi! Keyingi qadamlar ✅',
    html: layout(`
      <p>Hurmatli {{name}},</p>
      <p>«{{deal.title}}» loyihasi bo'yicha shartnoma imzolandi. Ishonchingiz uchun rahmat!</p>
      <table style="width:100%;border-collapse:collapse;margin:16px 0">
        <tr><td style="padding:8px 0;color:#6b7280">Loyiha</td><td style="text-align:right"><b>{{deal.title}}</b></td></tr>
        <tr><td style="padding:8px 0;color:#6b7280;border-top:1px solid #eee">Summa</td><td style="text-align:right;border-top:1px solid #eee"><b>{{deal.amount | money}}</b></td></tr>
      </table>
      <p>Loyiha menejeringiz tez orada ish rejasini yuboradi.</p>`),
  },
  feedback: {
    title: 'Fikr-mulohaza',
    subject: '{{name | first}}, bir oy o\'tdi — qanday ketyapti?',
    html: layout(`
      <p>{{name | first}}, «{{deal.title}}» ishga tushganiga bir oy bo'ldi.</p>
      <p>Fikringiz biz uchun muhim — 1 daqiqalik so'rovnomani to'ldirasizmi?</p>
      <p>${button('{{brand.site}}/feedback', 'Fikr bildirish')}</p>`),
  },
  reactivation: {
    title: 'Qayta faollashtirish',
    subject: '{{name | first}}, sizni sog\'indik 💙',
    html: layout(`
      <p>Ancha vaqtdan beri ko'rinmadingiz. Shu orada ko'p yangi imkoniyatlar qo'shdik.</p>
      <p>Qaytgan mijozlarimiz uchun — <b>10% chegirma</b>.</p>
      <p>${button('{{brand.site}}', "Yangiliklarni ko'rish")}</p>`),
  },
};

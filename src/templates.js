// =============================================================
// Email shablonlari. Har bir shablonda mavzu (subject) va HTML tana bor.
// =============================================================

const layout = (body) => `
<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:24px;border:1px solid #eee;border-radius:12px">
  <h2 style="color:#4f46e5;margin-top:0">SmartCRM</h2>
  ${body}
  <hr style="border:none;border-top:1px solid #eee;margin:24px 0">
  <small style="color:#999">Obunani bekor qilish: <a href="{{unsubscribeUrl}}">bu yerni bosing</a></small>
</div>`;

export const TEMPLATES = {
  welcome: {
    subject: 'Xush kelibsiz, {{name | first}}! 👋',
    html: layout(`
      <p>Assalomu alaykum, {{name | first}}!</p>
      <p>Arizangiz uchun rahmat{{#if company}} — {{company}} jamoasi bilan ishlashdan xursandmiz{{/if}}.</p>
      <p>Menejerimiz 24 soat ichida bog'lanadi.</p>`),
  },
  case_study: {
    subject: '{{name | first}}, mijozimiz savdoni 40% oshirdi — qanday?',
    html: layout(`
      <p>Korzinka jamoasi CRM joriy qilgach, lidlarni qayta ishlash vaqtini 3 baravar qisqartirdi.</p>
      <p><a href="https://example.uz/case">Keysni o'qish →</a></p>`),
  },
  offer: {
    subject: '🎁 Faqat siz uchun: 15% chegirma',
    html: layout(`
      <p>{{name | first}}, hamon o'ylayapsizmi? Shu hafta ichida buyurtma bersangiz — 15% chegirma.</p>
      <p><a href="https://example.uz/offer" style="background:#4f46e5;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">Chegirmani olish</a></p>`),
  },
  deal_won: {
    subject: 'Shartnoma tuzildi! Keyingi qadamlar ✅',
    html: layout(`
      <p>Hurmatli {{name}}, "{{deal.title}}" loyihasi bo'yicha shartnoma imzolandi.</p>
      <p>Summa: <b>{{deal.amount | money}}</b></p>
      <p>Loyiha menejeringiz tez orada reja yuboradi.</p>`),
  },
  reactivation: {
    subject: '{{name | first}}, sizni sog\'indik 💙',
    html: layout(`<p>Ancha vaqtdan beri ko'rinmadingiz. Yangi imkoniyatlarimiz bilan tanishing!</p>`),
  },
};

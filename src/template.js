// =============================================================
// template.js — Yengil va xavfsiz shablon dvigateli
//   {{name}}                    — o'zgaruvchi (HTML-ekranlangan → XSS yo'q)
//   {{#if company}}...{{/if}}   — shartli blok
//   {{name | first}}            — filtr: upper, first, money
// Tashqi kutubxonasiz: shablonda kod ishga tushirib bo'lmaydi.
// =============================================================

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escapeHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

export const FILTERS = {
  upper: (v) => String(v).toUpperCase(),
  first: (v) => String(v).trim().split(/\s+/)[0],              // "Aziz Rahimov" -> "Aziz"
  money: (v) => `${new Intl.NumberFormat('ru-RU').format(Number(v)).replace(/[\u00a0\u202f]/g, ' ')} so'm`,
};

/** Ichma-ich qiymat: get(data, 'deal.amount') */
const get = (obj, path) => path.split('.').reduce((o, k) => o?.[k], obj);

/**
 * @param {string} template
 * @param {object} data
 * @param {{escape?: boolean}} [opts] — SMS uchun escape: false (oddiy matn)
 */
export function render(template, data, { escape = true } = {}) {
  const out = escape ? escapeHtml : String;
  return template
    .replace(/{{#if ([\w.]+)}}([\s\S]*?){{\/if}}/g, (_, key, inner) => (get(data, key) ? inner : ''))
    .replace(/{{\s*([\w.]+)\s*(?:\|\s*(\w+)\s*)?}}/g, (_, key, filter) => {
      let value = get(data, key) ?? '';
      if (filter) {
        if (!FILTERS[filter]) throw new Error(`Noma'lum filtr: ${filter}`);
        value = FILTERS[filter](value);
      }
      return out(value);
    });
}

/** HTML xatdan oddiy matn versiyasi — spam-filtrlar multipart (html + text) xatlarni yaxshi ko'radi */
export function htmlToText(html) {
  return html
    .replace(/<(style|head)[\s\S]*?<\/\1>/gi, '')
    .replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, '$2 ($1)')
    .replace(/<(br|\/p|\/li|\/tr|\/div|hr)[^>]*>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

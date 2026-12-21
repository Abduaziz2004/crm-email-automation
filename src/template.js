// =============================================================
// template.js — Juda yengil shablon dvigateli
//   {{name}}               — o'zgaruvchi (HTML-ekranlangan)
//   {{#if company}}...{{/if}} — shartli blok
//   {{name | upper}}       — filtr
// Tashqi kutubxonasiz, shuning uchun tez va xavfsiz.
// =============================================================

const escapeHtml = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const FILTERS = {
  upper: (v) => String(v).toUpperCase(),
  first: (v) => String(v).split(' ')[0], // "Aziz Rahimov" -> "Aziz"
  money: (v) => new Intl.NumberFormat('uz-UZ').format(Number(v)) + " so'm",
};

/** Ichma-ich obyekt qiymatini olish: get(data, 'deal.amount') */
const get = (obj, path) => path.split('.').reduce((o, k) => o?.[k], obj);

export function render(template, data) {
  return template
    // 1) Shartli bloklar
    .replace(/{{#if ([\w.]+)}}([\s\S]*?){{\/if}}/g, (_, key, inner) => (get(data, key) ? inner : ''))
    // 2) O'zgaruvchilar va filtrlar
    .replace(/{{\s*([\w.]+)\s*(?:\|\s*(\w+)\s*)?}}/g, (_, key, filter) => {
      let value = get(data, key) ?? '';
      if (filter && FILTERS[filter]) value = FILTERS[filter](value);
      return escapeHtml(value);
    });
}

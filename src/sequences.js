// =============================================================
// Ketma-ketliklar (drip campaigns)
// Har bir qadam: necha kundan keyin, qaysi kanal, qaysi shablon.
//   stopIf — kontakt holatiga qarab zanjirni to'xtatish (masalan, lid sotib oldi)
//   scope  — bir kontakt uchun zanjirni qayta ishga tushirish kaliti (har bitimga alohida)
// =============================================================
import { TEMPLATES } from './templates.js';

export const SEQUENCES = {
  // Yangi lidni "isitish" (nurturing)
  new_lead: {
    title: 'Yangi lid',
    trigger: 'lead.created',
    steps: [
      { afterDays: 0, channel: 'email', template: 'welcome' },
      { afterDays: 2, channel: 'email', template: 'case_study' },
      { afterDays: 5, channel: 'email', template: 'offer' },
      { afterDays: 6, channel: 'sms', sms: "{{name | first}}, 15% chegirma ertaga tugaydi! Savollar: {{brand.phone}}" },
    ],
    // Lid mijozga aylansa — reklama xatlari to'xtaydi
    stopIf: (contact) => contact.status === 'customer',
  },

  deal_won: {
    title: 'Bitim yutildi',
    trigger: 'deal.won',
    scope: (ctx) => ctx.deal?.id,
    steps: [
      { afterDays: 0, channel: 'email', template: 'deal_won' },
      { afterDays: 0, channel: 'sms', sms: "{{name | first}}, shartnoma uchun rahmat! Menejeringiz bugun bog'lanadi." },
      { afterDays: 30, channel: 'email', template: 'feedback' },
    ],
  },

  // 60 kundan beri faol bo'lmagan mijozni qaytarish
  reactivation: {
    title: 'Qayta faollashtirish',
    trigger: 'contact.inactive_60d',
    scope: (ctx) => ctx.period,
    steps: [
      { afterDays: 0, channel: 'email', template: 'reactivation' },
      { afterDays: 7, channel: 'sms', sms: "{{name | first}}, sizni sog'indik! Qaytgan mijozlarga 10% chegirma: {{brand.site}}" },
    ],
    stopIf: (contact) => contact.status === 'lead',
  },
};

/** Trigger nomi bo'yicha mos ketma-ketliklarni topish */
export const sequencesFor = (trigger, sequences = SEQUENCES) =>
  Object.entries(sequences).filter(([, s]) => s.trigger === trigger).map(([name, s]) => ({ name, ...s }));

/** Ishga tushishda konfiguratsiyani tekshirish: xato shablon nomi production'da emas, darhol topiladi */
export function validateSequences(sequences = SEQUENCES, templates = TEMPLATES) {
  const errors = [];
  for (const [name, seq] of Object.entries(sequences)) {
    let prev = 0;
    seq.steps.forEach((step, i) => {
      const where = `${name}[${i}]`;
      if (!['email', 'sms'].includes(step.channel)) errors.push(`${where}: noma'lum kanal "${step.channel}"`);
      if (step.channel === 'email' && !templates[step.template]) errors.push(`${where}: shablon topilmadi "${step.template}"`);
      if (step.channel === 'sms' && !step.sms) errors.push(`${where}: SMS matni yo'q`);
      if (step.afterDays < prev) errors.push(`${where}: qadamlar vaqt bo'yicha tartiblanmagan`);
      prev = step.afterDays;
    });
  }
  return errors;
}

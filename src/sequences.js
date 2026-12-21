// =============================================================
// Ketma-ketliklar (drip campaigns)
// Har bir qadam: qancha kundan keyin, qaysi shablon, qaysi kanal,
// va (ixtiyoriy) qachon to'xtash sharti.
// =============================================================

export const SEQUENCES = {
  // Yangi lid uchun "isitish" (nurturing) zanjiri
  new_lead: {
    trigger: 'lead.created',
    steps: [
      { afterDays: 0, template: 'welcome', channel: 'email' },
      { afterDays: 2, template: 'case_study', channel: 'email' },
      { afterDays: 5, template: 'offer', channel: 'email' },
      { afterDays: 6, sms: '{{name | first}}, 15% chegirma ertaga tugaydi! Tel: +998901234567', channel: 'sms' },
    ],
    // Lid mijozga aylansa — zanjir to'xtaydi (ortiqcha xat yubormaslik uchun)
    stopIf: (contact) => contact.status === 'customer',
  },

  deal_won: {
    trigger: 'deal.won',
    steps: [{ afterDays: 0, template: 'deal_won', channel: 'email' }],
  },

  // 60 kundan beri faol bo'lmagan mijozlarni qaytarish
  reactivation: {
    trigger: 'contact.inactive_60d',
    steps: [{ afterDays: 0, template: 'reactivation', channel: 'email' }],
    stopIf: (contact) => contact.unsubscribed,
  },
};

/** Trigger nomi bo'yicha mos ketma-ketliklarni topish */
export const sequencesFor = (trigger) =>
  Object.entries(SEQUENCES).filter(([, s]) => s.trigger === trigger).map(([name, s]) => ({ name, ...s }));

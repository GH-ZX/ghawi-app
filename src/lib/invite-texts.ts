/*
 * Every fixed phrase on the invitation, as data: its default, what the admin
 * calls it, and where it sits. The page reads `config.texts[key]`; the admin
 * draws its fields from this table, so a phrase added here is editable at once.
 *
 * A phrase may contain tokens in braces, filled with the invitation's own
 * details (see TOKENS in invite.ts): "دعوة {المناسبة}" follows the occasion, so
 * turning a wedding into an engagement is one edit. An empty phrase hides its
 * line, except the `needed` ones (buttons, form labels), which go back to
 * their default.
 */

export const TEXT_GROUPS = ["words", "opening", "when", "venues", "rsvp", "share"] as const;
export type TextGroup = (typeof TEXT_GROUPS)[number];

type TextDef = { group: TextGroup; label: string; value: string; hint?: string; needed?: true; long?: true };

const def = <K extends string>(table: Record<K, TextDef>) => table;

export const TEXT_DEFS = def({
  /* The first card and the sentence */
  kicker: { group: "words", label: "السطر فوق الاسمين في البطاقة الأولى", value: "دعوة {المناسبة}" },
  forLine: { group: "words", label: "فوق اسم المدعو داخل الدعوة", value: "يسعدنا أن تكون الدعوة باسم" },
  heroTap: { group: "words", label: "تلميح أسفل البطاقة الأولى", value: "انقر في أي مكان للمتابعة" },
  footer: { group: "words", label: "آخر سطر في الصفحة", value: "{عنوان الدعوة}" },
  credit: { group: "words", label: "توقيع المبرمج تحت الدعوة العامة", value: "تصميم وبرمجة ghawi.app", hint: "رابط إلى ghawi.app، ويظهر في الدعوة العامة وحدها." },

  /* Welcome screen and envelope */
  splashGuestLine: { group: "opening", label: "فوق الاسمين في شاشة الترحيب (للمدعو بالاسم)", value: "إلى {المناسبة}" },
  splashSkip: { group: "opening", label: "تلميح شاشة الترحيب", value: "انقر للمتابعة" },
  envelopeLabel: { group: "opening", label: "فوق اسم المدعو عند الظرف", value: "دعوة خاصة" },
  envelopeHint: { group: "opening", label: "تلميح الظرف", value: "انقروا على الظرف لفتح الدعوة" },

  filmButton: { group: "opening", label: "زر فتح الدعوة فوق الفيديو", value: "فتح الدعوة", needed: true, hint: "يظهر عندما يكون الافتتاح فيديو. فارغ = «فتح الدعوة»" },

  /* When */
  whenTitle: { group: "when", label: "عنوان قسم الموعد", value: "موعدنا" },
  timePrefix: { group: "when", label: "قبل الوقت", value: "الساعة" },
  countNow: { group: "when", label: "بدل العدّاد وقت الحفل", value: "الفرح بدأ الآن… بانتظاركم!" },
  countAfter: { group: "when", label: "بدل العدّاد بعد الحفل", value: "تمّ الفرح، شكراً لكل من شاركنا" },

  /* Where */
  venuesTitleOne: { group: "venues", label: "عنوان القسم عند مكان واحد", value: "مكان الفرح" },
  venuesTitleTwo: { group: "venues", label: "عنوان القسم عند مكانين", value: "مكانا الفرح" },
  venuesNote: { group: "venues", label: "الجملة تحت العنوان عند مكانين", value: "الحفلتان في الوقت نفسه، ولكلٍّ منهما صالتها" },
  mapButton: { group: "venues", label: "زر الخريطة", value: "الموقع", needed: true },
  mapSoon: { group: "venues", label: "بدل زر الخريطة ما دام بلا رابط", value: "الموقع قريباً" },
  calendarButton: { group: "venues", label: "زر التقويم", value: "التقويم", needed: true },

  /* Reply */
  rsvpTitle: { group: "rsvp", label: "العنوان الصغير", value: "تأكيد الحضور" },
  rsvpQuestion: { group: "rsvp", label: "السؤال", value: "هل ستشاركوننا الفرح؟" },
  rsvpName: { group: "rsvp", label: "حقل الاسم (الرابط العام)", value: "الاسم", needed: true },
  rsvpNameHint: { group: "rsvp", label: "المثال داخل حقل الاسم", value: "مثلاً: عائلة أبو محمد" },
  rsvpYes: { group: "rsvp", label: "زر القبول", value: "بكل سرور، سنحضر", needed: true },
  rsvpNo: { group: "rsvp", label: "زر الاعتذار", value: "نعتذر عن الحضور", needed: true },
  rsvpGreeting: { group: "rsvp", label: "حقل التحية عند الاعتذار", value: "تحية لأصحاب الفرح (اختياري، يمكنكم تخطّيها)", needed: true },
  rsvpGreetingHint: { group: "rsvp", label: "المثال داخل حقل التحية", value: "ألف مبروك…" },
  rsvpSend: { group: "rsvp", label: "زر الإرسال", value: "أرسل الرد", needed: true },
  rsvpYesTitle: { group: "rsvp", label: "الشكر بعد القبول", value: "وصلنا تأكيدكم، شكراً من القلب", needed: true },
  rsvpYesText: { group: "rsvp", label: "الجملة تحته", value: "ننتظركم بشوق، وسيكون حضوركم أجمل ما في الفرح." },
  rsvpNoTitle: { group: "rsvp", label: "الشكر بعد الاعتذار", value: "وصلنا ردّكم، ونقدّر محبتكم", needed: true },
  rsvpNoText: { group: "rsvp", label: "الجملة تحته", value: "سنفتقدكم، ودعواتكم تصلنا وتكفينا." },
  rsvpEdit: { group: "rsvp", label: "زر تعديل الرد", value: "تعديل الرد", needed: true },
  rsvpClosedTitle: { group: "rsvp", label: "عند إغلاق الردود", value: "تأكيد الحضور مغلق الآن", needed: true },
  rsvpClosedText: { group: "rsvp", label: "الجملة تحته", value: "للتواصل بشأن الحضور، راسلوا العائلة مباشرة." },

  /* The link preview */
  shareTitle: { group: "share", label: "عنوان الرابط العام", value: "{اسم العريس} ♥ {اسم العروس} · دعوة {المناسبة}", needed: true },
  shareGuestTitle: { group: "share", label: "عنوان رابط المدعو بالاسم", value: "دعوة خاصة إلى {اسم المدعو}", needed: true },
  shareText: { group: "share", label: "الوصف تحت العنوان", value: "", hint: "فارغ = جملة الدعوة مع التاريخ.", long: true },
});

export type TextKey = keyof typeof TEXT_DEFS;
export const TEXT_KEYS = Object.keys(TEXT_DEFS) as TextKey[];
export type InviteTexts = Record<TextKey, string>;

export const DEFAULT_TEXTS = Object.fromEntries(TEXT_KEYS.map((key) => [key, TEXT_DEFS[key].value])) as InviteTexts;

export const textDef = (key: TextKey): TextDef => TEXT_DEFS[key];

export function sanitizeTexts(input: unknown): InviteTexts {
  const v = (input && typeof input === "object" ? input : {}) as Partial<Record<TextKey, unknown>>;
  return Object.fromEntries(
    TEXT_KEYS.map((key) => {
      const d = textDef(key);
      const value = v[key];
      if (typeof value !== "string") return [key, d.value];
      const clean = value.trim().slice(0, 300);
      return [key, clean || (d.needed ? d.value : "")];
    }),
  ) as InviteTexts;
}

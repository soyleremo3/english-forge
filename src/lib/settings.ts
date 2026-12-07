import { z } from "zod";

// profiles.settings (SPEC bölüm 11). Varsayılanlar SPEC 4, 5 ve 6'dan.
export const taskKeys = [
  "review",
  "new_words",
  "daily_test",
  "sentences",
  "journal",
  "error_review",
  "reading",
  "listening",
  "speaking",
  "ap",
] as const;
export type TaskKey = (typeof taskKeys)[number];

/** Varsayılan zorunlu görevler (SPEC 4): 1–4. Günlük yazı, Hata tekrarı, Okuma, Dinleme, Konuşma ve AP varsayılan isteğe bağlı. */
export const DEFAULT_REQUIRED_TASKS: TaskKey[] = ["review", "new_words", "daily_test", "sentences"];

export const QUIZ_DIRECTIONS = ["mixed", "tr_en", "en_tr"] as const;
export const TTS_ACCENTS = ["en-US", "en-GB"] as const;
export const CEFR_OPTIONS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;
/** Okuyucu teması (SPEC 8.1): bütün kitaplar için ortak. */
export const READER_THEMES = ["light", "dark"] as const;

export const SETTINGS_LIMITS = {
  daily_new: { min: 4, max: 24 },
  group_size: { min: 6, max: 10 },
  min_sentences: { min: 3, max: 8 },
  desired_retention: { min: 0.7, max: 0.99 },
  review_cap: { min: 10, max: 1000 },
  typed_review_every: { min: 0, max: 20 },
  /** Okuyucu yazı boyutu, yüzde (SPEC 8.1) */
  reader_font_size: { min: 80, max: 200 },
  /** AP kavram kartları (docs/AP_SPEC.md 4, 6) */
  ap_daily_new: { min: 0, max: 20 },
  ap_review_cap: { min: 10, max: 200 },
  ap_daily_minutes: { min: 15, max: 90 },
  /** Almanca (docs/DE_SPEC.md 4) */
  de_daily_new: { min: 0, max: 20 },
  de_review_cap: { min: 10, max: 200 },
  de_extra_new: { min: 0, max: 20 },
  de_daily_minutes: { min: 15, max: 120 },
} as const;

export const REVIEW_BUTTON_MODES = ["two", "four"] as const;

/** Hedef IELTS bandı sınırları (SPEC 9.1) */
export const IELTS_BAND_LIMITS = { min: 4, max: 9 } as const;

const L = SETTINGS_LIMITS;

export const settingsSchema = z.object({
  daily_new: z.number().int().min(L.daily_new.min).max(L.daily_new.max),
  group_size: z.number().int().min(L.group_size.min).max(L.group_size.max),
  shuffle_rounds: z.boolean(),
  quiz_direction: z.enum(QUIZ_DIRECTIONS),
  required_tasks: z.array(z.enum(taskKeys)).min(1),
  min_sentences: z.number().int().min(L.min_sentences.min).max(L.min_sentences.max),
  desired_retention: z.number().min(L.desired_retention.min).max(L.desired_retention.max),
  review_cap: z.number().int().min(L.review_cap.min).max(L.review_cap.max),
  /** Tekrar butonları: "two" = Bilemedim/Bildim, "four" = Again/Hard/Good/Easy (SPEC 5.5) */
  review_buttons: z.enum(REVIEW_BUTTON_MODES),
  /** Her kaç tekrar kartından biri yazılı sorulur; 0 = hiç (SPEC 5.5) */
  typed_review_every: z.number().int().min(L.typed_review_every.min).max(L.typed_review_every.max),
  tts_accent: z.enum(TTS_ACCENTS),
  ai_enabled: z.boolean(),
  journal_ai: z.boolean(),
  /** IELTS sınav tarihi; null = belirlenmedi, "Tarih belirle" görünür (SPEC 6, 9.1) */
  ielts_target_date: z.iso.date().nullable(),
  /** Hedef IELTS bandı (4.0–9.0, 0.5 adım); null = belirlenmedi (SPEC 9.1) */
  ielts_target_band: z
    .number()
    .min(IELTS_BAND_LIMITS.min)
    .max(IELTS_BAND_LIMITS.max)
    .refine((n) => Number.isInteger(n * 2), "0.5 adım")
    .nullable(),
  /** Speaking ses bilgi notu onaylandığı an (SPEC 9.2); null = henüz gösterilmedi */
  speaking_ai_notice_at: z.iso.datetime({ offset: true }).nullable(),
  cefr: z.enum(CEFR_OPTIONS),
  /** Okuyucu yazı boyutu (%), bütün kitaplar için ortak (SPEC 8.1) */
  reader_font_size: z.number().int().min(L.reader_font_size.min).max(L.reader_font_size.max),
  reader_theme: z.enum(READER_THEMES),
  /** AP: günlük yeni kavram kartı, günlük tekrar üst sınırı, günlük çalışma süresi (docs/AP_SPEC.md 4, 6) */
  ap_daily_new: z.number().int().min(L.ap_daily_new.min).max(L.ap_daily_new.max),
  ap_review_cap: z.number().int().min(L.ap_review_cap.min).max(L.ap_review_cap.max),
  ap_daily_minutes: z.number().int().min(L.ap_daily_minutes.min).max(L.ap_daily_minutes.max),
  /** AP kaydı yapıldığı an (AP_SPEC 8); doluysa kayıt hatırlatma kartı görünmez */
  ap_registered_at: z.iso.datetime({ offset: true }).nullable(),
  /** Almanca: günlük yeni kelime, tekrar üst sınırı, "Biraz daha çalış" ek yeni kelime sınırı (docs/DE_SPEC.md 4) */
  de_daily_new: z.number().int().min(L.de_daily_new.min).max(L.de_daily_new.max),
  de_review_cap: z.number().int().min(L.de_review_cap.min).max(L.de_review_cap.max),
  de_extra_new: z.number().int().min(L.de_extra_new.min).max(L.de_extra_new.max),
  /** İsimlerde artikel istenir (DE_SPEC 7) */
  de_require_article: z.boolean(),
  /** Almanca görevi zorunlu; required_tasks listesinden bağımsız (DE_SPEC 4, 9) */
  de_required: z.boolean(),
  /** Hedef dakika, plan ekranı için (DE_SPEC 11) */
  de_daily_minutes: z.number().int().min(L.de_daily_minutes.min).max(L.de_daily_minutes.max),
});

export type Settings = z.infer<typeof settingsSchema>;
export type SettingsKey = keyof Settings;

export const DEFAULT_SETTINGS: Settings = {
  daily_new: 8,
  group_size: 8,
  shuffle_rounds: true,
  quiz_direction: "mixed",
  required_tasks: [...DEFAULT_REQUIRED_TASKS],
  min_sentences: 3,
  desired_retention: 0.9,
  review_cap: 150,
  review_buttons: "two",
  typed_review_every: 5,
  tts_accent: "en-US",
  ai_enabled: false,
  journal_ai: true,
  ielts_target_date: null,
  ielts_target_band: null,
  speaking_ai_notice_at: null,
  cefr: "A2",
  reader_font_size: 100,
  reader_theme: "light",
  ap_daily_new: 5,
  ap_review_cap: 50,
  ap_daily_minutes: 45,
  ap_registered_at: null,
  de_daily_new: 5,
  de_review_cap: 40,
  de_extra_new: 5,
  de_require_article: true,
  de_required: true,
  de_daily_minutes: 15,
};

/**
 * Veritabanındaki ayarları okur: geçerli alanları alır, eksik ya da bozuk alanlarda varsayılanı kullanır.
 * Böylece yeni bir ayar eklendiğinde eski profiller bozulmaz.
 */
export function resolveSettings(raw: unknown): Settings {
  const source = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const result: Record<string, unknown> = {};
  for (const key of Object.keys(settingsSchema.shape) as SettingsKey[]) {
    const field = settingsSchema.shape[key].safeParse(source[key]);
    result[key] = field.success ? field.data : DEFAULT_SETTINGS[key];
  }
  return settingsSchema.parse(result);
}

/**
 * Okuyucu ayarları Ayarlar formunda değil, okuyucunun kendisinde değişir (SPEC 8.1).
 * Hedef band IELTS ekranında ayarlanır (SPEC 9.1). Ses bilgi notu Speaking ekranında onaylanır (SPEC 9.2).
 */
export const formSettingsSchema = settingsSchema.omit({
  reader_font_size: true,
  reader_theme: true,
  ielts_target_band: true,
  speaking_ai_notice_at: true,
  ap_registered_at: true,
  // Almanca ayarları ayrı form bölümünden okunur (parseGermanSettingsForm).
  de_daily_new: true,
  de_review_cap: true,
  de_extra_new: true,
  de_require_article: true,
  de_required: true,
  de_daily_minutes: true,
});
export type FormSettings = z.infer<typeof formSettingsSchema>;
export type FormSettingsKey = keyof FormSettings;

/** HTML formundan gelen değerleri (hepsi metin) ayar şemasına uygun tiplere çevirip doğrular. */
export const settingsFormSchema = z.object({
  daily_new: z.coerce.number(),
  group_size: z.coerce.number(),
  shuffle_rounds: z.boolean(),
  quiz_direction: z.string(),
  required_tasks: z.array(z.string()),
  min_sentences: z.coerce.number(),
  desired_retention: z.coerce.number(),
  review_cap: z.coerce.number(),
  review_buttons: z.string(),
  typed_review_every: z.coerce.number(),
  tts_accent: z.string(),
  ai_enabled: z.boolean(),
  journal_ai: z.boolean(),
  ielts_target_date: z.string().transform((v) => (v === "" ? null : v)),
  cefr: z.string(),
  ap_daily_new: z.coerce.number(),
  ap_review_cap: z.coerce.number(),
  ap_daily_minutes: z.coerce.number(),
}).pipe(formSettingsSchema);

export type SettingsFieldErrors = Partial<Record<FormSettingsKey, string[]>>;

export function parseSettingsForm(
  formData: FormData,
): { ok: true; settings: FormSettings } | { ok: false; errors: SettingsFieldErrors } {
  const text = (name: string) => String(formData.get(name) ?? "").trim();
  const parsed = settingsFormSchema.safeParse({
    daily_new: text("daily_new"),
    group_size: text("group_size"),
    shuffle_rounds: formData.get("shuffle_rounds") === "on",
    quiz_direction: text("quiz_direction"),
    required_tasks: formData.getAll("required_tasks").map(String),
    min_sentences: text("min_sentences"),
    desired_retention: text("desired_retention"),
    review_cap: text("review_cap"),
    review_buttons: text("review_buttons"),
    typed_review_every: text("typed_review_every"),
    tts_accent: text("tts_accent"),
    ai_enabled: formData.get("ai_enabled") === "on",
    journal_ai: formData.get("journal_ai") === "on",
    ielts_target_date: text("ielts_target_date"),
    cefr: text("cefr"),
    ap_daily_new: text("ap_daily_new"),
    ap_review_cap: text("ap_review_cap"),
    ap_daily_minutes: text("ap_daily_minutes"),
  });
  if (parsed.success) return { ok: true, settings: parsed.data };
  return { ok: false, errors: z.flattenError(parsed.error).fieldErrors as SettingsFieldErrors };
}

/** Almanca ayarları (docs/DE_SPEC.md 4): Ayarlar formunun "Almanca" bölümü. */
export const germanSettingsSchema = settingsSchema.pick({
  de_daily_new: true,
  de_review_cap: true,
  de_extra_new: true,
  de_require_article: true,
  de_required: true,
  de_daily_minutes: true,
});
export type GermanSettings = z.infer<typeof germanSettingsSchema>;
export type GermanSettingsKey = keyof GermanSettings;

/** Formda Almanca bölümü yoksa (eski form) null döner; ayarlar değişmez. */
export function parseGermanSettingsForm(
  formData: FormData,
): { ok: true; settings: GermanSettings } | { ok: false; errors: Partial<Record<GermanSettingsKey, string[]>> } | null {
  if (formData.get("de_section") !== "1") return null;
  const text = (name: string) => String(formData.get(name) ?? "").trim();
  const parsed = z
    .object({
      de_daily_new: z.coerce.number(),
      de_review_cap: z.coerce.number(),
      de_extra_new: z.coerce.number(),
      de_require_article: z.boolean(),
      de_required: z.boolean(),
      de_daily_minutes: z.coerce.number(),
    })
    .pipe(germanSettingsSchema)
    .safeParse({
      de_daily_new: text("de_daily_new"),
      de_review_cap: text("de_review_cap"),
      de_extra_new: text("de_extra_new"),
      de_require_article: formData.get("de_require_article") === "on",
      de_required: formData.get("de_required") === "on",
      de_daily_minutes: text("de_daily_minutes"),
    });
  if (parsed.success) return { ok: true, settings: parsed.data };
  return { ok: false, errors: z.flattenError(parsed.error).fieldErrors as Partial<Record<GermanSettingsKey, string[]>> };
}

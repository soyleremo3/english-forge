/** Çalışılan diller (docs/DE_SPEC.md 2). Varsayılan her yerde İngilizce. */
export const STUDY_LANGS = ["en", "de"] as const;
export type StudyLang = (typeof STUDY_LANGS)[number];

export function isStudyLang(value: unknown): value is StudyLang {
  return typeof value === "string" && (STUDY_LANGS as readonly string[]).includes(value);
}

/** URL parametresinden dil: bilinmeyen değer İngilizceye düşer. */
export function parseStudyLang(value: unknown): StudyLang {
  return isStudyLang(value) ? value : "en";
}

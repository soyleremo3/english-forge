// Tahmini IELTS bandları (SPEC 9.1). Hepsi TAHMİNİDİR, resmi değildir.

export const WRITING_CRITERIA = ["task", "coherence", "lexical", "grammar"] as const;
export type WritingCriterion = (typeof WRITING_CRITERIA)[number];

/** Kriter bandı: 0–9 arasına kırpılır, en yakın 0,5'e yuvarlanır (model 6.4 derse 6.5). */
export function snapHalf(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round(Math.min(9, Math.max(0, n)) * 2) / 2;
}

/**
 * Tek bir Writing görevinin bandı: dört kriterin ortalaması en yakın 0,5'e AŞAĞI yuvarlanır.
 * 6,75 → 6,5; 6,25 → 6,0; 6,5 → 6,5.
 */
export function writingTaskBand(criteria: readonly number[]): number {
  if (criteria.length === 0) return 0;
  const mean = criteria.reduce((a, b) => a + b, 0) / criteria.length;
  // 1e-9: kayan nokta hatası (ör. 6.4999999) bir alt basamağa düşürmesin.
  return Math.floor(mean * 2 + 1e-9) / 2;
}

export const SPEAKING_CRITERIA = ["fluency", "lexical", "grammar", "pronunciation"] as const;
export type SpeakingCriterion = (typeof SPEAKING_CRITERIA)[number];

/**
 * Tek bir Speaking denemesinin bandı (SPEC 9.2): Writing ile aynı kural, dört kriterin ortalaması en yakın 0,5'e
 * AŞAĞI yuvarlanır. ielts.org bölüm puanı için yuvarlama yayımlamadığından temkinli seçim.
 */
export function speakingTaskBand(criteria: readonly number[]): number {
  return writingTaskBand(criteria);
}

/**
 * Genel sınav puanı (dört becerinin ortalaması) için IELTS yuvarlaması: .25 → .5, .75 → üst tam sayı.
 * Writing ve Speaking görev bandında KULLANILMAZ (SPEC 9.1, 9.2); yalnızca genel puan için.
 */
export function roundIeltsBand(mean: number): number {
  return Math.floor(mean * 2 + 0.5 + 1e-9) / 2;
}

/** Ekranda Türkçe ondalık: 6.5 → "6,5". */
export function formatBand(n: number): string {
  return n.toFixed(1).replace(".", ",");
}

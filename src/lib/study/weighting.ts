// Zorluk ağırlığı (SPEC 5.11): zor kelimeler daha sık, kolaylar daha seyrek. Saf fonksiyonlar.
//
// ağırlık = 1 + 2·min(son 14 gündeki yanlış, 3) + 1,5·min(lapses, 4) + max(0, (difficulty − 5) / 2)
//         + (stability < 7 gün ise 1) − (son 3 cevap doğruysa 1), en az 0,5.

export const WEIGHT_LOOKBACK_DAYS = 14;

export type WeightInput = {
  /** Son 14 gündeki yanlış cevap sayısı (review_logs, bütün türler) */
  wrongRecent: number;
  lapses: number;
  /** FSRS zorluğu (1–10; kart yoksa 0) */
  difficulty: number;
  /** FSRS kararlılığı (gün) */
  stability: number;
  /** En son 3 cevabın hepsi doğru mu (3'ten az cevap varsa false) */
  lastThreeCorrect: boolean;
};

export function wordWeight(w: WeightInput): number {
  const raw =
    1 +
    2 * Math.min(Math.max(w.wrongRecent, 0), 3) +
    1.5 * Math.min(Math.max(w.lapses, 0), 4) +
    Math.max(0, (w.difficulty - 5) / 2) +
    (w.stability < 7 ? 1 : 0) -
    (w.lastThreeCorrect ? 1 : 0);
  return Math.max(0.5, Math.round(raw * 100) / 100);
}

/** Günlük testin ek kelimeleri için aday: son 14 günde yanlış, lapses ≥ 2 ya da difficulty ≥ 7. */
export function isHardCandidate(w: Pick<WeightInput, "wrongRecent" | "lapses" | "difficulty">): boolean {
  return w.wrongRecent > 0 || w.lapses >= 2 || w.difficulty >= 7;
}

/** Cevap geçmişinden (en yeniden eskiye, "correct" | "almost" | "wrong") son 3 cevabın doğru olup olmadığı. */
export function lastThreeCorrect(resultsNewestFirst: readonly string[]): boolean {
  return resultsNewestFirst.length >= 3 && resultsNewestFirst.slice(0, 3).every((r) => r !== "wrong");
}

/** Metinden deterministik 0 ≤ x < 1 üreteci (FNV-1a tohum + mulberry32). Aynı gün aynı liste. */
export function seededRng(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Ağırlıkla orantılı olasılıkla, tekrarsız en fazla k öğe seçer (seçim sırasıyla döner). */
export function weightedSample<T>(items: readonly { item: T; weight: number }[], k: number, rng: () => number): T[] {
  const pool = items.filter((i) => i.weight > 0).map((i) => ({ ...i }));
  const out: T[] = [];
  while (out.length < k && pool.length > 0) {
    const total = pool.reduce((s, i) => s + i.weight, 0);
    let r = rng() * total;
    let idx = pool.length - 1;
    for (let i = 0; i < pool.length; i++) {
      r -= pool[i].weight;
      if (r < 0) {
        idx = i;
        break;
      }
    }
    out.push(pool[idx].item);
    pool.splice(idx, 1);
  }
  return out;
}

export type DueCard = { id: number; due: string; weight: number };

/**
 * Tekrar sınırı (SPEC 5.5): vadesi gelen kartlar sınırdan fazlaysa en ağırlar alınır (eşitlikte eski vade önce);
 * seçilenler vade sırasıyla döner. Sınır aşılmıyorsa vade sırası aynen kalır.
 */
export function capByWeight<T extends DueCard>(cards: readonly T[], cap: number): T[] {
  const byDue = (a: T, b: T) => a.due.localeCompare(b.due) || a.id - b.id;
  if (cards.length <= cap) return [...cards].sort(byDue);
  const chosen = [...cards].sort((a, b) => b.weight - a.weight || byDue(a, b)).slice(0, Math.max(0, cap));
  return chosen.sort(byDue);
}

/**
 * Yazılı soru yerleri (SPEC 5.5): her N kartlık tam blokta bir tane, blokun en ağır kartında
 * (eşitlikte blokun son kartı). N = 0 ise yazılı soru yok. Dönen değer kuyruktaki indekslerdir.
 */
export function typedIndexes(weights: readonly number[], every: number): Set<number> {
  const out = new Set<number>();
  if (every <= 0) return out;
  for (let start = 0; start + every <= weights.length; start += every) {
    let best = start + every - 1;
    for (let i = start + every - 1; i >= start; i--) if (weights[i] > weights[best]) best = i;
    out.add(best);
  }
  return out;
}

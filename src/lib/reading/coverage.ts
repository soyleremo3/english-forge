import { isKnownWord, normalizeWord } from "./stem";

// Tahmini zorluk = kelime kapsaması (SPEC 8.1): kitabın kelimelerinin (token, sıklık ağırlıklı) yüzde kaçını
// bildiğin. Sayılar ve özel adlar sayılmaz. Saf; hesap tarayıcıda yapılır, sonuç books.coverage'a yazılır.

/** Bu oranın üstü "sana uygun" (SPEC 8.1). */
export const SUITABLE_COVERAGE = 0.95;

const TOKEN_RE = /[A-Za-z]+(?:['’][A-Za-z]+)*/g;

export type CoverageResult = {
  /** 0–1 */
  coverage: number;
  /** Sayılan kelime (token) sayısı */
  tokens: number;
  /** Bilinen token sayısı */
  known: number;
};

/** Metindeki kelimeler (sayılar ve noktalama hariç). */
export function tokenize(text: string): string[] {
  return text.match(TOKEN_RE) ?? [];
}

/**
 * Bilinen biçimler kümesi: kelimelerin lemma'ları ve tek kelimelik alternatifleri, küçük harfle.
 * Çok kelimeli alternatifler (phrasal verb) token eşleşmesine katılmaz.
 */
export function buildKnownSet(words: readonly { lemma: string; alternatives?: readonly string[] }[]): Set<string> {
  const set = new Set<string>();
  for (const w of words) {
    for (const form of [w.lemma, ...(w.alternatives ?? [])]) {
      const f = form.trim().toLowerCase();
      if (f && !/\s/.test(f)) set.add(normalizeWord(f));
    }
  }
  return set;
}

/**
 * Kapsama: bilinen token / sayılan token.
 * Özel ad: büyük harfle başlayan ve metinde hiç küçük harfle geçmeyen kelime (John, London) sayılmaz.
 */
export function computeCoverage(text: string, known: ReadonlySet<string>): CoverageResult {
  const tokens = tokenize(text);
  const lowerSeen = new Set<string>();
  for (const t of tokens) if (t[0] === t[0]?.toLowerCase()) lowerSeen.add(t.toLowerCase());

  const cache = new Map<string, boolean>();
  let counted = 0;
  let hits = 0;
  for (const t of tokens) {
    const lower = t.toLowerCase();
    const capitalized = t[0] !== t[0]?.toLowerCase();
    if (capitalized && !lowerSeen.has(lower)) continue;
    counted++;
    let ok = cache.get(lower);
    if (ok === undefined) {
      ok = isKnownWord(lower, known);
      cache.set(lower, ok);
    }
    if (ok) hits++;
  }
  return { coverage: counted === 0 ? 0 : hits / counted, tokens: counted, known: hits };
}

/** Gösterim için yüzde (aşağı yuvarlanmış). */
export function coveragePercent(coverage: number): number {
  return Math.floor(Math.max(0, Math.min(1, coverage)) * 100);
}

import { ERROR_CATEGORIES } from "@/lib/prompts/sentence-check";

// Hata defteri (SPEC 7.4): saf yardımcılar. Veritabanı işleri src/lib/error-log-server.ts'de.

export { ERROR_CATEGORIES };
export type ErrorCategory = (typeof ERROR_CATEGORIES)[number];

export const ERROR_SOURCES = ["sentence", "journal", "reading", "video", "ielts_writing", "speaking", "ap_csa", "german"] as const;
/** İngilizce alıştırma ve önerilerin dışında kalan kaynaklar (Almanca hataları ayrı çalışılır, DE_SPEC 10). */
export const NON_ENGLISH_ERROR_SOURCES: readonly ErrorSource[] = ["german"];
export type ErrorSource = (typeof ERROR_SOURCES)[number];

/** Yapay zekânın döndürdüğü tek hata (cümle, günlük yazı ...). */
export type FoundError = { original: string; corrected: string; category: ErrorCategory; rule_tr: string };

/** log_errors RPC'sine giden kayıt: hata + geçtiği cümle. */
export type ErrorLogItem = FoundError & { example?: string | null; example_corrected?: string | null };

export type ErrorEntry = {
  id: number;
  source: ErrorSource;
  original: string;
  corrected: string;
  category: ErrorCategory;
  ruleTr: string;
  example: string | null;
  exampleCorrected: string | null;
  timesSeen: number;
  lastSeen: string;
};

export function isErrorCategory(value: unknown): value is ErrorCategory {
  return typeof value === "string" && (ERROR_CATEGORIES as readonly string[]).includes(value);
}

/** URL'deki ?category= değeri: geçersizse filtre yok. */
export function parseCategoryFilter(value: string | string[] | undefined): ErrorCategory | null {
  const v = Array.isArray(value) ? value[0] : value;
  return isErrorCategory(v) ? v : null;
}

/**
 * Aynı hata anahtarı (veritabanındaki norm_key ile aynı kural): kategori + orijinal + düzeltilmiş,
 * küçük harf ve baş/son boşluksuz.
 */
export function errorKey(e: Pick<FoundError, "category" | "original" | "corrected">): string {
  return `${e.category}|${e.original.trim().toLowerCase()}|${e.corrected.trim().toLowerCase()}`;
}

/** Hatayı geçtiği cümleyle birlikte kayda hazırlar; boş orijinalli ya da hiç değişmeyen hatalar atılır ("i" → "I" kalır). */
export function toLogItems(errors: readonly FoundError[], example?: string | null, exampleCorrected?: string | null): ErrorLogItem[] {
  return errors
    .filter((e) => e.original.trim() !== "" && e.original.trim() !== e.corrected.trim())
    .map((e) => ({ ...e, example: example ?? null, example_corrected: exampleCorrected ?? null }));
}

/**
 * Uzun metindeki (günlük yazı) hatalar için geçtiği cümle: hatalı parçayı içeren ilk cümle ve parçası düzeltilmiş
 * hali. "Hatalarımdan çalış" yapay zekâsız modda bu cümleyi sorar. Bulunamazsa cümle yok.
 */
export function toLogItemsFromText(errors: readonly FoundError[], text: string): ErrorLogItem[] {
  const sentences = text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  return toLogItems(errors).map((item) => {
    const sentence = sentences.find((s) => s.includes(item.original));
    if (!sentence || sentence.length > 1000) return item;
    return { ...item, example: sentence, example_corrected: sentence.replace(item.original, item.corrected) };
  });
}

export type CategoryCount ={ category: ErrorCategory; count: number; seen: number };

/** Kategori sayıları; en sık görülen (toplam görülme) önce. */
export function categoryCounts(entries: readonly Pick<ErrorEntry, "category" | "timesSeen">[]): CategoryCount[] {
  const map = new Map<ErrorCategory, CategoryCount>();
  for (const e of entries) {
    const c = map.get(e.category) ?? { category: e.category, count: 0, seen: 0 };
    c.count += 1;
    c.seen += e.timesSeen;
    map.set(e.category, c);
  }
  return [...map.values()].sort(
    (a, b) => b.seen - a.seen || b.count - a.count || ERROR_CATEGORIES.indexOf(a.category) - ERROR_CATEGORIES.indexOf(b.category),
  );
}

/** En sık görülen ilk n kategori (alıştırma üretimi için). */
export function topCategories(entries: readonly Pick<ErrorEntry, "category" | "timesSeen">[], n = 3): ErrorCategory[] {
  return categoryCounts(entries)
    .slice(0, n)
    .map((c) => c.category);
}

import { z } from "zod";
import { addDays, type IsoDate } from "@/lib/time";

// Kelime bankası (SPEC 5.8): URL parametreleri, durum etiketleri, dışa aktarma biçimleri.
// Saf fonksiyonlar; veritabanına dokunmaz.

/** Bankadaki durumlar. "mature" (oturmuş) = tekrarda ve aralığı en az 21 gün. */
export const BANK_STATUSES = ["new", "learning", "review", "mature", "known", "suspended"] as const;
export type BankStatus = (typeof BANK_STATUSES)[number];

export const BANK_SOURCES = ["ngsl", "nawl", "book", "video", "manual"] as const;

/** Kullanıcının kendi eklediği kelime kaynakları: elle, kitaptan ya da videodan (SPEC 5.1, 8.1, 8.2). Yalnızca sahibine görünür. */
export const USER_WORD_SOURCES = ["manual", "book", "video"] as const;
export type UserWordSource = (typeof USER_WORD_SOURCES)[number];

export function isUserWordSource(source: string | null | undefined): source is UserWordSource {
  return (USER_WORD_SOURCES as readonly string[]).includes(source ?? "");
}
export const BANK_CEFR = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;
export const BANK_ADDED = ["all", "7", "30"] as const;
export const BANK_SORTS = ["alpha", "date", "difficulty"] as const;
export const BANK_VIEWS = ["list", "cards"] as const;

export const BANK_PAGE_SIZE = 50;
export const MATURE_DAYS = 21;

const optionalEnum = <T extends readonly [string, ...string[]]>(values: T) =>
  z.enum(values).optional().catch(undefined);

export const bankQuerySchema = z.object({
  q: z.string().trim().max(100).catch(""),
  status: optionalEnum(BANK_STATUSES),
  source: optionalEnum(BANK_SOURCES),
  cefr: optionalEnum(BANK_CEFR),
  added: z.enum(BANK_ADDED).catch("all"),
  sort: z.enum(BANK_SORTS).catch("alpha"),
  view: z.enum(BANK_VIEWS).catch("list"),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});

export type BankQuery = z.infer<typeof bankQuerySchema>;

type RawParams = Record<string, string | string[] | undefined>;

/** Next.js searchParams → doğrulanmış sorgu. Bozuk değerler varsayılana döner. */
export function parseBankQuery(params: RawParams): BankQuery {
  const pick = (key: string) => {
    const v = params[key];
    const s = Array.isArray(v) ? v[0] : v;
    return s === "" ? undefined : s;
  };
  return bankQuerySchema.parse({
    q: pick("q") ?? "",
    status: pick("status"),
    source: pick("source"),
    cefr: pick("cefr"),
    added: pick("added"),
    sort: pick("sort"),
    view: pick("view"),
    page: pick("page"),
  });
}

/** Sorguyu URL parametrelerine çevirir (varsayılan değerler yazılmaz). Sayfalama bağlantıları için. */
export function bankQueryToParams(query: BankQuery, overrides: Partial<BankQuery> = {}): URLSearchParams {
  const q = { ...query, ...overrides };
  const params = new URLSearchParams();
  if (q.q) params.set("q", q.q);
  if (q.status) params.set("status", q.status);
  if (q.source) params.set("source", q.source);
  if (q.cefr) params.set("cefr", q.cefr);
  if (q.added !== "all") params.set("added", q.added);
  if (q.sort !== "alpha") params.set("sort", q.sort);
  if (q.view !== "list") params.set("view", q.view);
  if (q.page > 1) params.set("page", String(q.page));
  return params;
}

/** Arama metni → SQL LIKE parçası: küçük harf (Türkçe kurallarıyla), joker karakterler kaçışlı. */
export function toSearchPattern(q: string): string | null {
  const s = q.trim().toLocaleLowerCase("tr").replace(/\s+/g, " ");
  if (!s) return null;
  return s.replace(/[\\%_]/g, (c) => `\\${c}`);
}

/** "Eklenme tarihi" filtresi: son 7 / 30 gün (bugün dahil). */
export function addedSince(added: BankQuery["added"], today: IsoDate): IsoDate | null {
  if (added === "7") return addDays(today, -6);
  if (added === "30") return addDays(today, -29);
  return null;
}

/** user_words kaydından bankadaki durum (kayıt yoksa "new"). */
export function bankStatus(row: { status: string; scheduled_days: number } | null | undefined): BankStatus {
  if (!row || row.status === "new") return "new";
  if (row.status === "review" && row.scheduled_days >= MATURE_DAYS) return "mature";
  if ((BANK_STATUSES as readonly string[]).includes(row.status)) return row.status as BankStatus;
  return "new";
}

/** Gösterilen Türkçe anlamlar: kullanıcının düzenlediği varsa o, yoksa katalogdaki. */
export function meaningsOf(word: { tr_meanings: readonly string[]; custom_tr?: readonly string[] | null }): string[] {
  return word.custom_tr && word.custom_tr.length > 0 ? [...word.custom_tr] : [...word.tr_meanings];
}

export const MEANING_MAX = 3;

/**
 * Anlam düzenleme kutusu: virgül, noktalı virgül ya da satırla ayrılmış 1–3 anlam.
 * Boşluklar kırpılır, tekrarlar atılır. Geçersizse null.
 */
export function parseMeaningsInput(text: string): string[] | null {
  const items = text
    .split(/[,;\n]/)
    .map((s) => s.trim().replace(/\s+/g, " "))
    .filter((s) => s.length > 0);
  const unique = [...new Set(items.map((s) => s.toLocaleLowerCase("tr")))].map(
    (lower) => items.find((s) => s.toLocaleLowerCase("tr") === lower) as string,
  );
  if (unique.length < 1 || unique.length > MEANING_MAX) return null;
  if (unique.some((s) => s.length > 60)) return null;
  return unique;
}

/** İngilizce alternatif: tek kelime ya da kısa ifade, küçük harf. Geçersizse null. */
export function parseAlternative(text: string): string | null {
  const s = text.trim().toLowerCase().replace(/\s+/g, " ");
  if (s.length < 1 || s.length > 60) return null;
  if (!/^[a-z][a-z' -]*$/.test(s)) return null;
  return s;
}

/** Bir listeye öğe ekler (büyük/küçük harf duyarsız tekrar yok). */
export function addUnique(list: readonly string[], item: string): string[] {
  return list.some((x) => x.toLowerCase() === item.toLowerCase()) ? [...list] : [...list, item];
}

// ---------------------------------------------------------------------------
// Dışa aktarma: CSV ve Anki uyumlu TSV
// ---------------------------------------------------------------------------

export type ExportRow = {
  lemma: string;
  pos: string | null;
  meanings: readonly string[];
  status: BankStatus;
  due: string | null;
  cefr: string | null;
  source: string;
  example_en: string | null;
  example_tr: string | null;
};

/** CSV hücresi: RFC 4180 tırnaklama; formül gibi başlayan değerler (= + - @) etkisizleştirilir. */
export function csvCell(value: string | null | undefined): string {
  let s = value ?? "";
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const CSV_HEADER = ["lemma", "pos", "tr_meanings", "status", "next_review", "cefr", "source", "example_en", "example_tr"];

export function toCsv(rows: readonly ExportRow[]): string {
  const lines = [CSV_HEADER.join(",")];
  for (const r of rows) {
    lines.push(
      [
        r.lemma,
        r.pos,
        r.meanings.join("; "),
        r.status,
        r.due ? r.due.slice(0, 10) : "",
        r.cefr,
        r.source,
        r.example_en,
        r.example_tr,
      ]
        .map(csvCell)
        .join(","),
    );
  }
  // BOM: Excel Türkçe karakterleri doğru açsın.
  return `﻿${lines.join("\r\n")}\r\n`;
}

/** TSV hücresi: sekme ve satır sonları boşluğa çevrilir (Anki satır başına bir not bekler). */
export function tsvCell(value: string | null | undefined): string {
  return (value ?? "").replace(/[\t\r\n]+/g, " ").trim();
}

/**
 * Anki içe aktarma dosyası: Ön yüz İngilizce, arka yüz Türkçe anlamlar, örnek cümle ve etiketler.
 * Başlık satırları Anki 2.1.55+ biçiminde (#separator, #html, #columns, #tags column).
 */
export function toAnkiTsv(rows: readonly ExportRow[]): string {
  const lines = ["#separator:tab", "#html:false", "#columns:Front\tBack\tExample\tTags", "#tags column:4"];
  for (const r of rows) {
    const example = [r.example_en, r.example_tr].filter(Boolean).join(" — ");
    const tags = ["englishforge", r.source, r.cefr ?? ""].filter(Boolean).join(" ");
    lines.push([r.lemma, r.meanings.join("; "), example, tags].map(tsvCell).join("\t"));
  }
  return `${lines.join("\n")}\n`;
}

/**
 * "Sıfırla" ve "Biliyorum'u geri al": kelime hiç görülmemiş gibi olur (status='new', introduced_on boş,
 * FSRS alanları varsayılan). NGSL kelimesi kuyruktaki sırasına, elle eklenen kelime ertesi günün başına döner.
 * Özel anlamlar, kabul listeleri ve geçmiş (review_logs) korunur.
 */
export const RESET_CARD_FIELDS = {
  status: "new",
  introduced_on: null,
  due: null,
  stability: 0,
  difficulty: 0,
  elapsed_days: 0,
  scheduled_days: 0,
  learning_steps: 0,
  reps: 0,
  lapses: 0,
  state: 0,
  last_review: null,
  known_reason: null,
  known_at: null,
  status_before_known: null,
} as const;

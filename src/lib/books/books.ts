import { z } from "zod";
import { BOOK_FINISHED_FRACTION } from "@/lib/gamification";

// Kitaplık kuralları (SPEC 3, 8.1, 11). Saf; tarayıcıda ve sunucuda kullanılır.

export const BOOK_FORMATS = ["epub", "pdf"] as const;
export type BookFormat = (typeof BOOK_FORMATS)[number];

export const BOOK_SOURCES = ["upload", "gutenberg"] as const;
export type BookSource = (typeof BOOK_SOURCES)[number];

/** Storage bucket'ı (özel; yol <user_id>/<book_id>.<biçim>). */
export const BOOKS_BUCKET = "books";

const MB = 1024 * 1024;
/** Sunucuya (Storage) yüklenen kitap en fazla 50 MB. */
export const MAX_SERVER_BOOK_BYTES = 50 * MB;
/** "Sadece bu cihazda sakla" kitabı en fazla 200 MB. */
export const MAX_LOCAL_BOOK_BYTES = 200 * MB;
/** Depolama göstergesinin üst sınırı (Supabase Free Storage). */
export const STORAGE_QUOTA_BYTES = 1024 * MB;

export const MIME_TYPES: Record<BookFormat, string> = {
  epub: "application/epub+zip",
  pdf: "application/pdf",
};

/** Dosya adı ve türünden biçim; desteklenmiyorsa null. */
export function detectFormat(name: string, type: string): BookFormat | null {
  const lower = name.toLowerCase();
  if (type === MIME_TYPES.epub || lower.endsWith(".epub")) return "epub";
  if (type === MIME_TYPES.pdf || lower.endsWith(".pdf")) return "pdf";
  return null;
}

export type UploadCheck = { ok: true; format: BookFormat } | { ok: false; error: "format" | "size" | "empty" };

export function checkUpload(file: { name: string; type: string; size: number }, localOnly: boolean): UploadCheck {
  const format = detectFormat(file.name, file.type);
  if (!format) return { ok: false, error: "format" };
  if (file.size <= 0) return { ok: false, error: "empty" };
  if (file.size > (localOnly ? MAX_LOCAL_BOOK_BYTES : MAX_SERVER_BOOK_BYTES)) return { ok: false, error: "size" };
  return { ok: true, format };
}

/** Storage yolu: <user_id>/<book_id>.<epub|pdf> (her kullanıcı yalnızca kendi klasörüne erişir). */
export function storagePath(userId: string, bookId: string, format: BookFormat): string {
  return `${userId}/${bookId}.${format}`;
}

/** Dosya adından başlık (uzantısız, alt çizgi/tire boşluk). */
export function titleFromFileName(name: string): string {
  const base = name.replace(/\.[^.]+$/, "").replace(/[_]+/g, " ").replace(/\s+/g, " ").trim();
  return (base || "Untitled").slice(0, 300);
}

/** Okuma konumu (books.progress). EPUB: CFI; PDF: sayfa. fraction: kitabın 0–1'i. */
export const bookProgressSchema = z.object({
  fraction: z.number().min(0).max(1),
  cfi: z.string().max(2000).optional(),
  page: z.number().int().min(1).max(100_000).optional(),
  /** Bölüm adı (gösterim için) */
  label: z.string().max(300).optional(),
});
export type BookProgress = z.infer<typeof bookProgressSchema>;

export function parseProgress(raw: unknown): BookProgress | null {
  const parsed = bookProgressSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export function isFinished(fraction: number): boolean {
  return fraction >= BOOK_FINISHED_FRACTION;
}

/** Yarım kalmış yükleme: sunucu kitabı ama dosyası Storage'a yazılmamış. */
export function isIncompleteUpload(row: { local_only: boolean; storage_path: string | null }): boolean {
  return !row.local_only && row.storage_path === null;
}

/** Yerel önbellek anahtarı: dosya değişmedikçe aynı kalır (SPEC 8.1, veri trafiği). */
export function cacheKey(bookId: string, sizeBytes: number): string {
  return `${bookId}:${sizeBytes}`;
}

/** "12,3 MB" biçimi. */
export function formatMegabytes(bytes: number): string {
  const mb = bytes / MB;
  return `${mb.toLocaleString("tr-TR", { maximumFractionDigits: mb < 10 ? 1 : 0 })} MB`;
}

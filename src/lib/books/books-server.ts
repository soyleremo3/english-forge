import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  BOOKS_BUCKET,
  type BookFormat,
  type BookProgress,
  type BookSource,
  isFinished,
  isIncompleteUpload,
  parseProgress,
  storagePath,
} from "@/lib/books/books";
import type { Database } from "@/lib/supabase/database.types";
import type { JsonValue } from "@/lib/supabase/json";

// Kitaplık (SPEC 8.1, 11): books kayıtları ve Storage dosyaları. Dosya tarayıcıdan doğrudan Storage'a
// yüklenir; sunucu kaydı açar, yüklemeyi doğrular ve kaydı tamamlar. Yarım kalan yükleme temizlenir.

type Db = SupabaseClient<Database>;
type BookRow = Database["public"]["Tables"]["books"]["Row"];

/** Bu süreden eski, dosyası yüklenmemiş kayıt yarım kalmış sayılır (başka sekmedeki süren yüklemeye dokunma). */
const INCOMPLETE_AFTER_MS = 15 * 60 * 1000;

function fail(what: string, message: string): never {
  throw new Error(`${what}: ${message}`);
}

export type Book = {
  id: string;
  title: string;
  author: string | null;
  format: BookFormat;
  source: BookSource;
  gutenbergId: number | null;
  storagePath: string | null;
  localOnly: boolean;
  sizeBytes: number;
  progress: BookProgress | null;
  minutesRead: number;
  coverage: number | null;
  finishedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

function toBook(r: BookRow): Book {
  return {
    id: r.id,
    title: r.title,
    author: r.author,
    format: r.format === "pdf" ? "pdf" : "epub",
    source: r.source === "gutenberg" ? "gutenberg" : "upload",
    gutenbergId: r.gutenberg_id,
    storagePath: r.storage_path,
    localOnly: r.local_only,
    sizeBytes: r.size_bytes,
    progress: parseProgress(r.progress),
    minutesRead: r.minutes_read,
    coverage: r.coverage,
    finishedAt: r.finished_at,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

/** Kitaplar, son okunan/eklenen önce. Yarım kalmış yüklemeler listede görünmez. */
export async function listBooks(supabase: Db, userId: string): Promise<Book[]> {
  const { data, error } = await supabase
    .from("books")
    .select("*")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false });
  if (error) fail("Kitaplar okunamadı", error.message);
  return data.filter((r) => !isIncompleteUpload(r)).map(toBook);
}

export async function getBook(supabase: Db, userId: string, id: string): Promise<Book | null> {
  const { data, error } = await supabase.from("books").select("*").eq("user_id", userId).eq("id", id).maybeSingle();
  if (error) fail("Kitap okunamadı", error.message);
  return data && !isIncompleteUpload(data) ? toBook(data) : null;
}

/** Sunucudaki (Storage) kitapların toplam boyutu. */
export function storageUsage(books: readonly Pick<Book, "localOnly" | "storagePath" | "sizeBytes">[]): number {
  return books.filter((b) => !b.localOnly && b.storagePath !== null).reduce((sum, b) => sum + b.sizeBytes, 0);
}

/**
 * Yarım kalmış yüklemeleri siler (kitaplık açılışında): kayıt var, dosya yüklenmemiş ve 15 dakikadan eski.
 * Dosya yüklenip kayıt tamamlanamadıysa Storage'daki dosya da silinir.
 */
export async function cleanupIncompleteUploads(supabase: Db, userId: string, now: Date): Promise<number> {
  const before = new Date(now.getTime() - INCOMPLETE_AFTER_MS).toISOString();
  const { data, error } = await supabase
    .from("books")
    .select("id, format")
    .eq("user_id", userId)
    .eq("local_only", false)
    .is("storage_path", null)
    .lt("created_at", before);
  if (error) fail("Yarım yüklemeler okunamadı", error.message);
  if (data.length === 0) return 0;
  await supabase.storage
    .from(BOOKS_BUCKET)
    .remove(data.map((b) => storagePath(userId, b.id, b.format === "pdf" ? "pdf" : "epub")));
  const { error: delError } = await supabase
    .from("books")
    .delete()
    .eq("user_id", userId)
    .in(
      "id",
      data.map((b) => b.id),
    );
  if (delError) fail("Yarım yüklemeler silinemedi", delError.message);
  return data.length;
}

export type NewBookInput = {
  title: string;
  author: string | null;
  format: BookFormat;
  sizeBytes: number;
  localOnly: boolean;
  source?: BookSource;
  gutenbergId?: number | null;
};

/** Kitap kaydını açar. Sunucu kitabında dosya yolu dosya yüklenip doğrulanınca yazılır (completeUpload). */
export async function createBookRecord(
  supabase: Db,
  userId: string,
  input: NewBookInput,
  now: Date,
): Promise<{ id: string; uploadPath: string | null }> {
  const { data, error } = await supabase
    .from("books")
    .insert({
      user_id: userId,
      title: input.title.slice(0, 300),
      author: input.author ? input.author.slice(0, 200) : null,
      format: input.format,
      local_only: input.localOnly,
      source: input.source ?? "upload",
      gutenberg_id: input.gutenbergId ?? null,
      size_bytes: input.sizeBytes,
      created_at: now.toISOString(),
      updated_at: now.toISOString(),
    })
    .select("id")
    .single();
  if (error) fail("Kitap kaydedilemedi", error.message);
  return { id: data.id, uploadPath: input.localOnly ? null : storagePath(userId, data.id, input.format) };
}

/** Yüklenen dosya Storage'da var mı (ve boyutu kayıtla aynı mı)? */
async function storedSize(supabase: Db, userId: string, fileName: string): Promise<number | null> {
  const { data, error } = await supabase.storage.from(BOOKS_BUCKET).list(userId, { search: fileName, limit: 10 });
  if (error) fail("Dosya kontrol edilemedi", error.message);
  const file = data.find((f) => f.name === fileName);
  if (!file) return null;
  const size = (file.metadata as { size?: unknown } | null)?.size;
  return typeof size === "number" ? size : -1;
}

/** Dosya Storage'a yüklendiyse kaydı tamamlar; yüklenmediyse false. */
export async function completeUpload(supabase: Db, userId: string, id: string): Promise<boolean> {
  const { data: row, error } = await supabase
    .from("books")
    .select("id, format, local_only, storage_path, size_bytes")
    .eq("user_id", userId)
    .eq("id", id)
    .maybeSingle();
  if (error) fail("Kitap okunamadı", error.message);
  if (!row || row.local_only) return false;
  if (row.storage_path) return true;
  const format: BookFormat = row.format === "pdf" ? "pdf" : "epub";
  const path = storagePath(userId, id, format);
  const size = await storedSize(supabase, userId, path.slice(userId.length + 1));
  if (size === null) return false;
  const { error: upError } = await supabase
    .from("books")
    .update({ storage_path: path, ...(size > 0 ? { size_bytes: size } : {}) })
    .eq("user_id", userId)
    .eq("id", id);
  if (upError) fail("Kitap tamamlanamadı", upError.message);
  return true;
}

/** Kitabı siler: önce Storage dosyası, sonra kayıt (okuma oturumları kayıtla birlikte silinir). */
export async function deleteBook(supabase: Db, userId: string, id: string): Promise<void> {
  const { data: row, error } = await supabase
    .from("books")
    .select("id, format, local_only")
    .eq("user_id", userId)
    .eq("id", id)
    .maybeSingle();
  if (error) fail("Kitap okunamadı", error.message);
  if (!row) return;
  if (!row.local_only) {
    const path = storagePath(userId, id, row.format === "pdf" ? "pdf" : "epub");
    const { error: rmError } = await supabase.storage.from(BOOKS_BUCKET).remove([path]);
    if (rmError) fail("Kitap dosyası silinemedi", rmError.message);
  }
  const { error: delError } = await supabase.from("books").delete().eq("user_id", userId).eq("id", id);
  if (delError) fail("Kitap silinemedi", delError.message);
}

/** Okuma konumunu kaydeder. %98'e ilk ulaşınca finished_at yazılır ("İlk kitap" rozeti); true döner. */
export async function saveProgress(
  supabase: Db,
  userId: string,
  id: string,
  progress: BookProgress,
  now: Date,
): Promise<{ finishedNow: boolean }> {
  const { data, error } = await supabase
    .from("books")
    .update({ progress: progress as unknown as JsonValue, updated_at: now.toISOString() })
    .eq("user_id", userId)
    .eq("id", id)
    .select("finished_at")
    .maybeSingle();
  if (error) fail("Konum kaydedilemedi", error.message);
  if (!data || data.finished_at !== null || !isFinished(progress.fraction)) return { finishedNow: false };
  const { data: done, error: finError } = await supabase
    .from("books")
    .update({ finished_at: now.toISOString() })
    .eq("user_id", userId)
    .eq("id", id)
    .is("finished_at", null)
    .select("id");
  if (finError) fail("Kitap bitişi kaydedilemedi", finError.message);
  return { finishedNow: done.length > 0 };
}

export async function saveCoverage(supabase: Db, userId: string, id: string, coverage: number, now: Date): Promise<void> {
  const value = Math.max(0, Math.min(1, coverage));
  const { error } = await supabase
    .from("books")
    .update({ coverage: value, coverage_at: now.toISOString() })
    .eq("user_id", userId)
    .eq("id", id);
  if (error) fail("Kapsama kaydedilemedi", error.message);
}

/**
 * Kapsama için bilinen kelimeler (SPEC 8.1): öğrenme/tekrar/bilinen durumundaki kelimeler ve
 * çalışılmayan işlev kelimeleri (the, of, and…) — bunlar listede bilinen sayılır.
 */
export async function knownWordForms(supabase: Db, userId: string): Promise<{ lemma: string; alternatives: string[] }[]> {
  const PAGE = 1000;
  const out: { lemma: string; alternatives: string[] }[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("user_words")
      .select("words(lemma, en_alternatives)")
      .eq("lang", "en")
      .eq("user_id", userId)
      .in("status", ["learning", "review", "known"])
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) fail("Bilinen kelimeler okunamadı", error.message);
    for (const r of data) if (r.words) out.push({ lemma: r.words.lemma, alternatives: r.words.en_alternatives });
    if (data.length < PAGE) break;
  }
  const { data: fn, error: fnError } = await supabase
    .from("words")
    .select("lemma, en_alternatives")
    .eq("lang", "en")
    .eq("source", "ngsl")
    .eq("is_function_word", true)
    .limit(1000);
  if (fnError) fail("İşlev kelimeleri okunamadı", fnError.message);
  for (const w of fn) out.push({ lemma: w.lemma, alternatives: w.en_alternatives });
  return out;
}

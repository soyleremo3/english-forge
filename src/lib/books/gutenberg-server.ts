import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { BOOKS_BUCKET, MAX_SERVER_BOOK_BYTES, MIME_TYPES } from "@/lib/books/books";
import { completeUpload, createBookRecord, deleteBook } from "@/lib/books/books-server";
import {
  checkGutendexBook,
  GUTENDEX_URL,
  type GutenbergInfo,
  looksLikeEpub,
  parseGutenbergRdf,
  rdfUrl,
} from "@/lib/books/gutenberg";
import { BOOK_SUGGESTIONS } from "@/lib/books/suggestions";
import type { Database } from "@/lib/supabase/database.types";

// Project Gutenberg'den içe aktarma (SPEC 8.1): bilgi Gutendex'ten, EPUB (mümkünse resimsiz) Gutenberg'den
// tek seferde indirilir ve kullanıcının oturumuyla Storage'a konur. Sahte modda (testler) ağa çıkılmaz:
// e2e/fixtures/test-book.epub kullanılır.

type Db = SupabaseClient<Database>;

export type GutenbergError =
  | "not_found"
  | "copyright"
  | "language"
  | "no_epub"
  | "too_large"
  | "network"
  | "failed";

export type ImportResult =
  | { ok: true; id: string; existed: boolean; sizeBytes: number; storagePath: string }
  | { ok: false; error: GutenbergError };

export type GutenbergDeps = {
  fetch: typeof fetch;
  /** Sahte mod: Gutendex/Gutenberg yerine deneme kitabı */
  mock: boolean;
  year: number;
};

const META_TIMEOUT_MS = 20_000;
const FILE_TIMEOUT_MS = 90_000;
const FIXTURE = path.join(process.cwd(), "e2e", "fixtures", "test-book.epub");

async function fetchWithTimeout(f: typeof fetch, url: string, ms: number): Promise<Response> {
  return f(url, { signal: AbortSignal.timeout(ms), headers: { accept: "*/*" }, cache: "no-store" });
}

/** Gutendex bilgisi + telif/dil kontrolü. */
export async function fetchGutenbergInfo(id: number, deps: GutenbergDeps): Promise<{ ok: true; info: GutenbergInfo } | { ok: false; error: GutenbergError }> {
  if (deps.mock) {
    const s = BOOK_SUGGESTIONS.find((b) => b.gutenbergId === id);
    return {
      ok: true,
      info: { id, title: s?.title ?? `Test Book ${id}`, author: s?.author ?? "Test Author", epubUrls: [FIXTURE] },
    };
  }
  let raw: unknown = null;
  try {
    const res = await fetchWithTimeout(deps.fetch, `${GUTENDEX_URL}/${id}/`, META_TIMEOUT_MS);
    if (res.status === 404) return { ok: false, error: "not_found" };
    if (res.ok) raw = await res.json().catch(() => null);
  } catch {
    raw = null;
  }
  // Gutendex yanıt vermediyse: Gutenberg'in RDF kaydı (ayna).
  if (raw === null) {
    try {
      const res = await fetchWithTimeout(deps.fetch, rdfUrl(id), META_TIMEOUT_MS);
      if (res.status === 404) return { ok: false, error: "not_found" };
      if (!res.ok) return { ok: false, error: "network" };
      raw = parseGutenbergRdf(await res.text(), id);
      if (raw === null) return { ok: false, error: "not_found" };
    } catch {
      return { ok: false, error: "network" };
    }
  }
  const checked = checkGutendexBook(raw, deps.year);
  return checked.ok ? checked : { ok: false, error: checked.error };
}

/** EPUB'ı indirir (sırayla adayları dener); 50 MB sınırı. */
async function downloadEpub(info: GutenbergInfo, deps: GutenbergDeps): Promise<{ ok: true; bytes: Uint8Array } | { ok: false; error: GutenbergError }> {
  if (deps.mock) return { ok: true, bytes: new Uint8Array(await readFile(FIXTURE)) };
  let lastError: GutenbergError = "no_epub";
  for (const url of info.epubUrls) {
    try {
      const res = await fetchWithTimeout(deps.fetch, url, FILE_TIMEOUT_MS);
      if (!res.ok) {
        lastError = res.status === 404 ? "no_epub" : "network";
        continue;
      }
      const length = Number(res.headers.get("content-length") ?? "0");
      if (length > MAX_SERVER_BOOK_BYTES) return { ok: false, error: "too_large" };
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (bytes.byteLength > MAX_SERVER_BOOK_BYTES) return { ok: false, error: "too_large" };
      if (!looksLikeEpub(bytes)) {
        lastError = "no_epub";
        continue;
      }
      return { ok: true, bytes };
    } catch {
      lastError = "network";
    }
  }
  return { ok: false, error: lastError };
}

/**
 * Gutenberg kitabını içe aktarır. Aynı kitap zaten kitaplıktaysa onu döner (tekrar indirilmez).
 * Herhangi bir adımda hata olursa açılan kayıt ve yüklenen dosya geri alınır.
 */
export async function importGutenbergBook(
  supabase: Db,
  userId: string,
  gutenbergId: number,
  now: Date,
  deps: GutenbergDeps,
): Promise<ImportResult> {
  const { data: existing, error: exError } = await supabase
    .from("books")
    .select("id, storage_path, size_bytes")
    .eq("user_id", userId)
    .eq("gutenberg_id", gutenbergId)
    .maybeSingle();
  if (exError) return { ok: false, error: "failed" };
  if (existing?.storage_path) {
    return { ok: true, id: existing.id, existed: true, sizeBytes: existing.size_bytes, storagePath: existing.storage_path };
  }
  // Yarım kalmış önceki deneme: temizle ve baştan al.
  if (existing) await deleteBook(supabase, userId, existing.id).catch(() => undefined);

  const meta = await fetchGutenbergInfo(gutenbergId, deps);
  if (!meta.ok) return meta;
  const file = await downloadEpub(meta.info, deps);
  if (!file.ok) return file;

  let bookId: string | null = null;
  try {
    const created = await createBookRecord(
      supabase,
      userId,
      {
        title: meta.info.title,
        author: meta.info.author,
        format: "epub",
        sizeBytes: file.bytes.byteLength,
        localOnly: false,
        source: "gutenberg",
        gutenbergId,
      },
      now,
    );
    bookId = created.id;
    if (!created.uploadPath) throw new Error("upload path");
    const { error: upError } = await supabase.storage
      .from(BOOKS_BUCKET)
      .upload(created.uploadPath, file.bytes, { contentType: MIME_TYPES.epub, upsert: true });
    if (upError) throw new Error(upError.message);
    if (!(await completeUpload(supabase, userId, created.id))) throw new Error("not stored");
    return { ok: true, id: created.id, existed: false, sizeBytes: file.bytes.byteLength, storagePath: created.uploadPath };
  } catch {
    if (bookId) await deleteBook(supabase, userId, bookId).catch(() => undefined);
    return { ok: false, error: "failed" };
  }
}

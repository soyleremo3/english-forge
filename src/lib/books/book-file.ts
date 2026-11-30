// Kitap dosyasını getirir, meta veri ve metin çıkarır (yalnızca tarayıcı, SPEC 8.1).
// Dosya önce IndexedDB'den; yoksa (sunucu kitabıysa) Storage'dan bir kez indirilip saklanır.

import { BOOKS_BUCKET, type BookFormat, MIME_TYPES } from "@/lib/books/books";
import { getLocalFile, saveLocalFile } from "@/lib/books/local-books";
import { createClient } from "@/lib/supabase/client";

export type BookFileRef = {
  id: string;
  format: BookFormat;
  sizeBytes: number;
  localOnly: boolean;
  storagePath: string | null;
};

export type BookFileResult = { ok: true; file: File; downloaded: boolean } | { ok: false; error: "other_device" | "download" };

export async function getBookFile(book: BookFileRef): Promise<BookFileResult> {
  const name = `${book.id}.${book.format}`;
  const local = await getLocalFile(book.id, book.sizeBytes);
  if (local) return { ok: true, file: new File([local], name, { type: MIME_TYPES[book.format] }), downloaded: false };
  if (book.localOnly || !book.storagePath) return { ok: false, error: "other_device" };
  const { data, error } = await createClient().storage.from(BOOKS_BUCKET).download(book.storagePath);
  if (error || !data) return { ok: false, error: "download" };
  await saveLocalFile(book.id, book.sizeBytes, data).catch(() => undefined);
  return { ok: true, file: new File([data], name, { type: MIME_TYPES[book.format] }), downloaded: true };
}

// ---------------------------------------------------------------------------
// pdf.js (yalnızca gerektiğinde yüklenir)
// ---------------------------------------------------------------------------

type PdfJs = typeof import("pdfjs-dist");
let pdfjsPromise: Promise<PdfJs> | null = null;

export function loadPdfJs(): Promise<PdfJs> {
  pdfjsPromise ??= import("pdfjs-dist").then((pdfjs) => {
    if (!pdfjs.GlobalWorkerOptions.workerPort) {
      pdfjs.GlobalWorkerOptions.workerPort = new Worker(new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url), {
        type: "module",
      });
    }
    return pdfjs;
  });
  return pdfjsPromise;
}

/** Kapsama için PDF'de en fazla bu kadar sayfa okunur (uzun PDF'de örneklem). */
const PDF_TEXT_PAGES = 60;
/** Kapsama için EPUB'da en fazla bu kadar karakter. */
const MAX_TEXT_CHARS = 2_000_000;

export type BookMeta = { title: string | null; author: string | null };

type FoliateBook = {
  metadata?: { title?: unknown; author?: unknown };
  sections: { createDocument?: () => Promise<Document>; linear?: string }[];
};

function plainName(x: unknown): string | null {
  if (typeof x === "string") return x.trim() || null;
  if (x && typeof x === "object") {
    if ("name" in x) return plainName((x as { name: unknown }).name);
    const first = Object.values(x as Record<string, unknown>)[0];
    return plainName(first);
  }
  return null;
}

async function openEpub(file: File): Promise<FoliateBook> {
  const { makeBook } = (await import("foliate-js/view.js")) as unknown as { makeBook: (f: File) => Promise<FoliateBook> };
  return makeBook(file);
}

export async function extractMeta(file: File, format: BookFormat): Promise<BookMeta> {
  try {
    if (format === "epub") {
      const book = await openEpub(file);
      const authors = book.metadata?.author;
      return {
        title: plainName(book.metadata?.title),
        author: plainName(Array.isArray(authors) ? authors[0] : authors),
      };
    }
    const pdfjs = await loadPdfJs();
    const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    const meta = await doc.getMetadata().catch(() => null);
    const info = (meta?.info ?? {}) as { Title?: unknown; Author?: unknown };
    await doc.loadingTask.destroy();
    return { title: plainName(info.Title), author: plainName(info.Author) };
  } catch {
    return { title: null, author: null };
  }
}

/** Kitabın metni (kapsama hesabı için). */
export async function extractText(file: File, format: BookFormat): Promise<string> {
  const parts: string[] = [];
  let length = 0;
  const push = (s: string) => {
    parts.push(s);
    length += s.length;
  };
  if (format === "epub") {
    const book = await openEpub(file);
    for (const section of book.sections) {
      if (length > MAX_TEXT_CHARS) break;
      if (!section.createDocument || section.linear === "no") continue;
      const doc = await section.createDocument();
      push(doc.body?.textContent ?? "");
    }
    return parts.join("\n");
  }
  const pdfjs = await loadPdfJs();
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  try {
    const pages = Math.min(doc.numPages, PDF_TEXT_PAGES);
    for (let i = 1; i <= pages; i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      push(content.items.map((it) => ("str" in it ? it.str : "")).join(" "));
    }
  } finally {
    await doc.loadingTask.destroy();
  }
  return parts.join("\n");
}

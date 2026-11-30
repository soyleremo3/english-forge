"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/current-user";
import { BOOK_FORMATS, MAX_LOCAL_BOOK_BYTES, MAX_SERVER_BOOK_BYTES } from "@/lib/books/books";
import {
  completeUpload,
  createBookRecord,
  deleteBook,
  knownWordForms,
  saveCoverage,
} from "@/lib/books/books-server";
import { type ImportResult, importGutenbergBook } from "@/lib/books/gutenberg-server";
import { getGutenbergMock } from "@/lib/dev/gutenberg-mock";

// Kitaplık (SPEC 8.1). Dosya tarayıcıdan doğrudan Storage'a yüklenir (Vercel istek boyutu sınırına takılmaz):
// 1) createBookAction kaydı açar, 2) tarayıcı dosyayı yükler, 3) completeUploadAction doğrular.
// Yükleme başarısızsa deleteBookAction kaydı (ve varsa dosyayı) siler.

const idSchema = z.uuid();

const newBookSchema = z
  .object({
    title: z.string().trim().min(1).max(300),
    author: z.string().trim().max(200).nullable(),
    format: z.enum(BOOK_FORMATS),
    sizeBytes: z.number().int().positive(),
    localOnly: z.boolean(),
  })
  .refine((b) => b.sizeBytes <= (b.localOnly ? MAX_LOCAL_BOOK_BYTES : MAX_SERVER_BOOK_BYTES));

export type CreateBookResult = { ok: true; id: string; uploadPath: string | null } | { ok: false };

export async function createBookAction(input: z.input<typeof newBookSchema>): Promise<CreateBookResult> {
  const parsed = newBookSchema.safeParse(input);
  if (!parsed.success) return { ok: false };
  const { supabase, userId, now } = await requireUser();
  try {
    const res = await createBookRecord(supabase, userId, { ...parsed.data, author: parsed.data.author || null }, now);
    if (parsed.data.localOnly) revalidatePath("/library");
    return { ok: true, ...res };
  } catch {
    return { ok: false };
  }
}

export async function completeUploadAction(id: string): Promise<boolean> {
  if (!idSchema.safeParse(id).success) return false;
  const { supabase, userId } = await requireUser();
  try {
    const ok = await completeUpload(supabase, userId, id);
    revalidatePath("/library");
    return ok;
  } catch {
    return false;
  }
}

/** Yarım kalan yüklemeyi geri alır ya da kitabı siler (Storage dosyası dahil). */
export async function deleteBookAction(id: string): Promise<boolean> {
  if (!idSchema.safeParse(id).success) return false;
  const { supabase, userId } = await requireUser();
  try {
    await deleteBook(supabase, userId, id);
    revalidatePath("/library");
    return true;
  } catch {
    return false;
  }
}

export type ImportGutenbergResult = ImportResult;

export async function importGutenbergAction(gutenbergId: number): Promise<ImportGutenbergResult> {
  if (!z.number().int().positive().max(999_999).safeParse(gutenbergId).success) return { ok: false, error: "not_found" };
  const { supabase, userId, now } = await requireUser();
  const res = await importGutenbergBook(supabase, userId, gutenbergId, now, {
    fetch,
    mock: await getGutenbergMock(),
    year: now.getUTCFullYear(),
  });
  if (res.ok) revalidatePath("/library");
  return res;
}

/** Kapsama için bilinen kelime biçimleri (lemma + alternatifler). */
export async function knownWordsAction(): Promise<{ lemma: string; alternatives: string[] }[]> {
  const { supabase, userId } = await requireUser();
  try {
    return await knownWordForms(supabase, userId);
  } catch {
    return [];
  }
}

export async function saveCoverageAction(id: string, coverage: number): Promise<boolean> {
  if (!idSchema.safeParse(id).success || !z.number().min(0).max(1).safeParse(coverage).success) return false;
  const { supabase, userId, now } = await requireUser();
  try {
    await saveCoverage(supabase, userId, id, coverage, now);
    revalidatePath("/library");
    return true;
  } catch {
    return false;
  }
}

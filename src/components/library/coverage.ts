"use client";

import { knownWordsAction, saveCoverageAction } from "@/app/(app)/library/actions";
import type { BookFormat } from "@/lib/books/books";
import { extractText } from "@/lib/books/book-file";
import { buildKnownSet, computeCoverage } from "@/lib/reading/coverage";

/** Kitabın kelime kapsamasını tarayıcıda hesaplar ve kaydeder (SPEC 8.1). Başarısızsa null. */
export async function computeAndSaveCoverage(bookId: string, file: File, format: BookFormat): Promise<number | null> {
  try {
    const [text, known] = await Promise.all([extractText(file, format), knownWordsAction()]);
    const { coverage, tokens } = computeCoverage(text, buildKnownSet(known));
    if (tokens === 0) return null;
    return (await saveCoverageAction(bookId, coverage)) ? coverage : null;
  } catch {
    return null;
  }
}

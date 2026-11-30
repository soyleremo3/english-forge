"use server";

import { z } from "zod";
import { requireUser } from "@/lib/auth/current-user";
import { bookProgressSchema } from "@/lib/books/books";
import { saveProgress } from "@/lib/books/books-server";
import { SUMMARY_TEXT_MAX, SUMMARY_TEXT_MIN } from "@/lib/prompts/reading-summary";
import { type AddToDeckResult, addToDeck, type LookupResult, lookupWord } from "@/lib/reading/dictionary-server";
import { addReadingMinute, checkReadingSummary, type MinuteResult, type SummaryResult } from "@/lib/reading/reading-server";
import { READER_THEMES, SETTINGS_LIMITS } from "@/lib/settings";
import { loadSettings, loadToday, saveSettings } from "@/lib/study-days";

// Okuyucu (SPEC 8.1): konum, yazı boyutu/tema, okuma dakikası, sözlük, "Desteme ekle", bölüm özeti.

const idSchema = z.uuid();

export async function saveProgressAction(id: string, progress: unknown): Promise<{ finishedNow: boolean } | null> {
  const parsedId = idSchema.safeParse(id);
  const parsed = bookProgressSchema.safeParse(progress);
  if (!parsedId.success || !parsed.success) return null;
  const { supabase, userId, now } = await requireUser();
  try {
    const res = await saveProgress(supabase, userId, parsedId.data, parsed.data, now);
    // "İlk kitap" rozeti (SPEC 6): gün yüklenince rozetler eşitlenir.
    if (res.finishedNow) await loadToday(supabase, userId, now);
    return res;
  } catch {
    return null;
  }
}

const readerSettingsSchema = z.object({
  reader_font_size: z.number().int().min(SETTINGS_LIMITS.reader_font_size.min).max(SETTINGS_LIMITS.reader_font_size.max),
  reader_theme: z.enum(READER_THEMES),
});

/** Yazı boyutu ve tema bütün kitaplar için ortak (profiles.settings). */
export async function saveReaderSettingsAction(input: z.input<typeof readerSettingsSchema>): Promise<boolean> {
  const parsed = readerSettingsSchema.safeParse(input);
  if (!parsed.success) return false;
  const { supabase, userId } = await requireUser();
  try {
    await saveSettings(supabase, userId, { ...(await loadSettings(supabase, userId)), ...parsed.data });
    return true;
  } catch {
    return false;
  }
}

export async function addReadingMinuteAction(bookId: string): Promise<MinuteResult | null> {
  if (!idSchema.safeParse(bookId).success) return null;
  const { supabase, userId, now } = await requireUser();
  try {
    return await addReadingMinute(supabase, userId, bookId, now);
  } catch {
    return null;
  }
}

const lookupSchema = z.object({
  word: z.string().trim().min(1).max(60),
  sentence: z.string().max(2000),
});

export async function lookupWordAction(input: z.input<typeof lookupSchema>): Promise<LookupResult> {
  const parsed = lookupSchema.safeParse(input);
  if (!parsed.success) return { ok: false, reason: "not_found" };
  const { supabase, userId, now } = await requireUser();
  try {
    return await lookupWord(supabase, userId, now, parsed.data);
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}

const addSchema = lookupSchema.extend({
  lookup: z
    .object({
      lemma: z.string().trim().min(1).max(60),
      pos: z.string().max(30).nullable(),
      meanings: z.array(z.string().trim().min(1).max(100)).max(5),
      definition: z.string().max(300).nullable(),
      sentenceTr: z.string().max(800).nullable(),
    })
    .nullable(),
});

export async function addToDeckAction(input: z.input<typeof addSchema>): Promise<AddToDeckResult | null> {
  const parsed = addSchema.safeParse(input);
  if (!parsed.success) return null;
  const { supabase, userId, now } = await requireUser();
  try {
    return await addToDeck(supabase, userId, now, parsed.data);
  } catch {
    return null;
  }
}

const summarySchema = z.object({
  chapter: z.string().max(200_000),
  summary: z.string().trim().min(SUMMARY_TEXT_MIN).max(SUMMARY_TEXT_MAX),
});

export async function checkSummaryAction(input: z.input<typeof summarySchema>): Promise<SummaryResult | { ok: false; reason: "invalid" }> {
  const parsed = summarySchema.safeParse(input);
  if (!parsed.success) return { ok: false, reason: "invalid" };
  const { supabase, userId, now } = await requireUser();
  try {
    return await checkReadingSummary(supabase, userId, now, parsed.data);
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}

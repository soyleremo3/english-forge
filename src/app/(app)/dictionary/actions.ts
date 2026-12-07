"use server";

import { z } from "zod";
import { tr } from "@/i18n/tr";
import { requireUser } from "@/lib/auth/current-user";
import { DECK_SOURCES, DICTIONARY_CONTEXTS } from "@/lib/reading/deck-note";
import {
  type AddToDeckResult,
  addGermanToDeck,
  addToDeck,
  type LookupResult,
  lookupGermanWord,
  lookupWord,
} from "@/lib/reading/dictionary-server";
import { loadSettings } from "@/lib/study-days";

// Her yerde sözlük (SPEC 5.10): okuyucu, video ve uygulamanın bütün İngilizce metinleri aynı eylemleri kullanır.

const lookupSchema = z.object({
  word: z.string().trim().min(1).max(60),
  sentence: z.string().max(2000),
  /** Almanca bölüm (DE_SPEC 10): yalnızca Almanca bankada aranır, yapay zekâ yok */
  lang: z.enum(["en", "de"]).default("en"),
});

export type DictionaryLookup = { result: LookupResult; accent: string };

/** Anlam: kelime bankası → word_lookups → yapay zekâ (günde 40). Telaffuz için ayarlardaki aksan da döner. */
export async function dictionaryLookupAction(input: z.input<typeof lookupSchema>): Promise<DictionaryLookup> {
  const parsed = lookupSchema.safeParse(input);
  if (!parsed.success) return { result: { ok: false, reason: "not_found" }, accent: "en-US" };
  const { supabase, userId, now } = await requireUser();
  if (parsed.data.lang === "de") {
    try {
      return { result: await lookupGermanWord(supabase, userId, parsed.data), accent: "de-DE" };
    } catch {
      return { result: { ok: false, reason: "unavailable" }, accent: "de-DE" };
    }
  }
  try {
    const [result, settings] = await Promise.all([
      lookupWord(supabase, userId, now, parsed.data),
      loadSettings(supabase, userId),
    ]);
    return { result, accent: settings.tts_accent };
  } catch {
    return { result: { ok: false, reason: "unavailable" }, accent: "en-US" };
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
  source: z.enum(DECK_SOURCES),
  context: z.enum(DICTIONARY_CONTEXTS),
});

export type DictionaryAddInput = z.input<typeof addSchema>;

/** "Desteme ekle" (SPEC 5.10, 8.1): kaynak kitapta 'book', videoda 'video', diğer yerlerde 'manual'. */
export async function dictionaryAddAction(input: DictionaryAddInput): Promise<AddToDeckResult | null> {
  const parsed = addSchema.safeParse(input);
  if (!parsed.success) return null;
  const { supabase, userId, now } = await requireUser();
  const { source, context, lang, ...rest } = parsed.data;
  try {
    if (lang === "de") return await addGermanToDeck(supabase, userId, now, rest, tr.dictionary.context[context]);
    return await addToDeck(supabase, userId, now, rest, source, tr.dictionary.context[context]);
  } catch {
    return null;
  }
}

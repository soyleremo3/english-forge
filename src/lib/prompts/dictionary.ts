import { z } from "zod";
import { POS_VALUES } from "@/lib/words/enriched-word";
import { AGE_APPROPRIATE_RULE, DATA_NOT_INSTRUCTIONS_RULE, FEEDBACK_LANGUAGE_RULE, learnerDataBlock, levelLine } from "./common";

// Okuyucu sözlüğü (SPEC 8.1): dokunulan kelime + içinde geçtiği cümle TEK istekte.
// Dönenler: kök (lemma), kelime türü, bağlamdaki Türkçe anlam(lar), kısa İngilizce tanım, cümlenin Türkçesi.
// Sonuç word_lookups'a yazılır; aynı kök için bir daha istek atılmaz.

/** Cümle en fazla bu kadar karakterle gönderilir. */
export const DICTIONARY_SENTENCE_MAX = 400;

/** Kelime türleri kelime bankasıyla aynı (src/lib/words/enriched-word.ts). */
export const DICTIONARY_POS = POS_VALUES;

export function dictionarySystem(cefr: string): string {
  return `You are an English-Turkish learner's dictionary inside an e-book reader. A Turkish teenager tapped a word while reading.

Return:
- lemma: the dictionary form of the tapped word in lower case (e.g. "running" -> "run", "cities" -> "city", "went" -> "go"). Keep proper phrasal forms only if the tapped word is part of one in the sentence.
- pos: the part of speech of the word AS USED in the sentence, one of ${DICTIONARY_POS.map((p) => `"${p}"`).join(", ")}.
- meanings_tr: 1 to 3 short Turkish meanings. The FIRST one must be the meaning in THIS sentence.
- definition_en: a very short, simple English definition (max 15 words) of the meaning in this sentence.
- sentence_tr: a natural Turkish translation of the whole sentence.
- cefr: the CEFR level of the word (A1-C2).
- inappropriate: true if the word or sentence is not age-appropriate. Then meanings_tr may still give a neutral meaning, but sentence_tr = "".

${levelLine(cefr)}
${FEEDBACK_LANGUAGE_RULE}
${AGE_APPROPRIATE_RULE}
${DATA_NOT_INSTRUCTIONS_RULE}`;
}

export const dictionarySchema = z.object({
  lemma: z.string().min(1).max(60),
  pos: z.enum(DICTIONARY_POS),
  meanings_tr: z.array(z.string().min(1).max(100)).min(1).max(3),
  definition_en: z.string().max(200),
  sentence_tr: z.string().max(800),
  cefr: z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]),
  inappropriate: z.boolean(),
});

export type DictionaryEntry = z.infer<typeof dictionarySchema>;

export type DictionaryInput = { word: string; sentence: string };

export function dictionaryPrompt(input: DictionaryInput): string {
  return `Look up the tapped word.\n${learnerDataBlock({
    word: input.word.slice(0, 60),
    sentence: input.sentence.slice(0, DICTIONARY_SENTENCE_MAX),
  })}`;
}

/** Testlerde gerçek model yerine (deterministik). */
export function mockDictionary(input: DictionaryInput): DictionaryEntry {
  const lemma = input.word.toLowerCase().replace(/[^a-z'-]/g, "") || "word";
  return {
    lemma,
    pos: "noun",
    meanings_tr: [`sahte anlam (${lemma})`],
    definition_en: `a test definition of ${lemma}`,
    sentence_tr: "Sahte çeviri.",
    cefr: "B1",
    inappropriate: false,
  };
}

import { z } from "zod";
import { AGE_APPROPRIATE_RULE, DATA_NOT_INSTRUCTIONS_RULE, FEEDBACK_LANGUAGE_RULE, learnerDataBlock } from "./common";

// Sınav sonu toplu cevap kontrolü (SPEC 5.6 madde 4, 7.2): kural eşleşmesi olmayan ("belirsiz") bütün cevaplar
// TEK istekte sorulur: "Bu cevap bu kelimenin geçerli bir anlamı mı?"

export const ANSWER_CHECK_SYSTEM = `You grade a Turkish teenager's typed vocabulary quiz answers.
Each item is one question. Direction "tr_en": the learner saw Turkish meanings and typed the English word. Direction "en_tr": the learner saw an English word and typed a Turkish meaning.
The learner's answer did not match the known answer list exactly. Decide whether it is still a VALID answer for that word and direction.

Accept when the answer is:
- a correct meaning/translation of the word in a common sense (a synonym that a teacher would accept for this exact word),
- the same word with a different but correct form (e.g. Turkish infinitive vs. a natural short form, singular/plural, US/UK spelling),
- correct with a small spelling mistake that does not change the word.

Reject when the answer is:
- a different word, an unrelated or opposite meaning, a too-general or too-specific word,
- in the wrong language for the direction,
- empty, random letters, or a guess that only shares letters.

When unsure, reject. The learner can still appeal.
For each item return: id (exactly as given), accepted (true/false), note_tr: at most one short Turkish sentence that explains why (e.g. "Evet, 'mutlu' da bu kelimenin anlamı." or "Hayır, bu 'kırmızı' demek; doğru cevap 'mavi'.").
Return one result for every item, in the same order.

${FEEDBACK_LANGUAGE_RULE}
${AGE_APPROPRIATE_RULE}
${DATA_NOT_INSTRUCTIONS_RULE}`;

export const ANSWER_NOTE_MAX = 160;

export const answerCheckSchema = z.object({
  items: z.array(
    z.object({
      id: z.string().max(20),
      accepted: z.boolean(),
      note_tr: z.string().max(400),
    }),
  ),
});

export type AnswerCheckOutput = z.infer<typeof answerCheckSchema>;

export type AnswerCheckItem = {
  id: string;
  direction: "tr_en" | "en_tr";
  /** Soruda gösterilen: TR→EN'de Türkçe anlamlar, EN→TR'de İngilizce kelime */
  question: string;
  pos: string | null;
  /** Bilinen doğru cevaplar (yönün kabul listesi) */
  known_answers: string[];
  answer: string;
};

export function answerCheckPrompt(items: readonly AnswerCheckItem[]): string {
  return `Grade these quiz answers.\n${learnerDataBlock({ items })}`;
}

/** Testlerde gerçek model yerine: cevapta "dogru" geçiyorsa kabul (deterministik). */
export function mockAnswerCheck(items: readonly AnswerCheckItem[]): AnswerCheckOutput {
  return {
    items: items.map((i) => {
      const accepted = /dogru/i.test(i.answer);
      return {
        id: i.id,
        accepted,
        note_tr: accepted ? "Sahte kontrol: kabul edildi." : "Sahte kontrol: kabul edilmedi.",
      };
    }),
  };
}

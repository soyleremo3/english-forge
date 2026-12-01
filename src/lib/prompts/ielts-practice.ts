import { LISTENING_BANK, READING_BANK } from "@/lib/ielts/practice-bank";
import {
  GAP,
  LISTENING_WORDS,
  type ListeningSet,
  listeningSetSchema,
  READING_WORDS,
  type ReadingSet,
  readingSetSchema,
} from "@/lib/ielts/practice";
import { AGE_APPROPRIATE_RULE, DATA_NOT_INSTRUCTIONS_RULE, learnerDataBlock, levelLine } from "./common";

// IELTS Reading ve Listening alıştırma içeriği (SPEC 9.4): TEK istek; metin + sorular + cevaplar. Cevapları kod
// kontrol eder. Üretilen içerik kodla doğrulanır (src/lib/ielts/practice.ts); geçersizse bir kez daha, sonra banka.

const ORIGINAL = `Write original material in your own words. Do not copy from Cambridge books, past papers or websites. Choose a general academic or everyday topic a teenager can follow without special knowledge (science, nature, technology, education, history of inventions, sport, cities, health). No politics, religion, war or other sensitive subjects. Do not repeat the titles listed in "avoid".`;

const GAP_RULES = `Gap-fill questions: each "sentence" paraphrases one fact and contains the gap marker "${GAP}" exactly once. "answer" is ONE or TWO words copied EXACTLY (same spelling) from the text. "alternatives" lists other acceptable spellings of the same answer (e.g. a number written in digits), or is empty.`;

export function ieltsReadingSystem(cefr: string): string {
  return `You write ONE original IELTS Academic Reading practice set for a Turkish teenager.
Return:
- title: a short title.
- paragraphs: exactly 5 paragraphs (they will be labelled A-E), ${READING_WORDS.min + 50}-${READING_WORDS.max - 100} words in total, in a neutral academic style.
- tfng: exactly 4 statements with answer "TRUE" (the text says the same), "FALSE" (the text says the opposite) or "NOT_GIVEN" (the text gives no information). Use each answer at least once.
- headings: options = exactly 7 short headings (more than needed); answers = exactly 3 items { paragraph: one of "A"-"E", heading: 0-based index into options }. Use 3 different paragraphs and 3 different headings; the other 4 headings are distractors.
- gaps: exactly 3 gap-fill sentences.
${GAP_RULES}
${ORIGINAL}

${levelLine(cefr)}
${AGE_APPROPRIATE_RULE}
${DATA_NOT_INSTRUCTIONS_RULE}`;
}

export function ieltsListeningSystem(cefr: string): string {
  return `You write ONE original IELTS Listening practice set for a Turkish teenager. The script will be read aloud by a text-to-speech voice.
Return:
- title: a short title.
- lines: the script as a list of turns { speaker: "A" or "B", text }. Either a conversation between two people (A and B, at least 12 turns) or a talk by one person (only A, at least 8 turns). The whole script MUST be ${LISTENING_WORDS.min + 50}-${LISTENING_WORDS.max - 100} words; scripts under ${LISTENING_WORDS.min} words are rejected, so check the length. Write numbers as words where it sounds natural. No sound effects or stage directions.
- mcq: exactly 4 multiple-choice questions, each { question, options: exactly 3 different options, answer: 0-based index of the correct option }, in the order the information is heard.
- gaps: exactly 4 gap-fill sentences, in the order the information is heard. Before returning, check that every gap "answer" appears word-for-word (same form, e.g. "wooden" not "wood") in one of the lines.
${GAP_RULES}
${ORIGINAL}

${levelLine(cefr)}
${AGE_APPROPRIATE_RULE}
${DATA_NOT_INSTRUCTIONS_RULE}`;
}

export const ieltsReadingSchema = readingSetSchema;
export const ieltsListeningSchema = listeningSetSchema;

export function ieltsPracticePrompt(input: { avoid: string[] }): string {
  return `Write the practice set.\n${learnerDataBlock(input)}`;
}

/** Testlerde: bankadaki ilk set, başlığı "Mock" ile (geçerli içerik). */
export function mockReading(): ReadingSet {
  const set = READING_BANK[0]!.set;
  return { ...set, title: `Mock: ${set.title}` };
}

export function mockListening(): ListeningSet {
  const set = LISTENING_BANK[0]!.set;
  return { ...set, title: `Mock: ${set.title}` };
}

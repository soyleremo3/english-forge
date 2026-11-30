import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { normalizeAnswer } from "@/lib/answer-check";
import { type AiFailReason, runAiTask } from "@/lib/ai-task";
import { loadStudyWords, type StudyWord } from "@/lib/new-words";
import {
  ANSWER_CHECK_SYSTEM,
  ANSWER_NOTE_MAX,
  type AnswerCheckItem,
  answerCheckPrompt,
  answerCheckSchema,
  mockAnswerCheck,
} from "@/lib/prompts/answer-check";
import {
  acceptedAnswers,
  type AiVerdict,
  answerLang,
  gradeAnswer,
  type QuizDirection,
  withAppeal,
} from "@/lib/study/quiz";
import type { Database } from "@/lib/supabase/database.types";

// Sınav sonu toplu cevap kontrolü (SPEC 5.6 madde 4, 7.2). Grup sınavı, günlük test ve tekrardaki yazılı
// sorular bunu kullanır. Bütün belirsiz cevaplar TEK istekte sorulur; kabul edilen cevap doğru yönün
// kabul listesine (accepted_answers_en / _tr) yazılır. Sınav kaydı sunucuda yeniden puanlandığında bu cevap
// artık kural eşleşmesiyle "doğru" çıkar; böylece istemcinin söylediğine güvenilmez.

type Db = SupabaseClient<Database>;

/** Girdi sınırları (SPEC 13: yapay zekâ rotalarında girdi uzunluğu sınırı). */
export const ANSWER_CHECK_LIMITS = { items: 60, answerLength: 100 } as const;

export const answerCheckInputSchema = z
  .array(
    z.object({
      wordId: z.number().int().positive(),
      direction: z.enum(["tr_en", "en_tr"]),
      answer: z.string().trim().min(1).max(ANSWER_CHECK_LIMITS.answerLength),
    }),
  )
  .min(1)
  .max(ANSWER_CHECK_LIMITS.items);

export type AnswerCheckInput = z.infer<typeof answerCheckInputSchema>;

export type AnswerCheckResult = { ok: true; verdicts: AiVerdict[] } | { ok: false; reason: AiFailReason };

type Pending = { key: string; word: StudyWord; direction: QuizDirection; answer: string };

/** Aynı kelime + yön + normalize cevap tek soru olur. */
export function dedupeKey(wordId: number, direction: QuizDirection, answer: string): string {
  return `${wordId}:${direction}:${normalizeAnswer(answer, answerLang(direction))}`;
}

export function toAnswerCheckItems(pending: readonly Pending[]): AnswerCheckItem[] {
  return pending.map((p, i) => ({
    id: String(i + 1),
    direction: p.direction,
    question: p.direction === "tr_en" ? p.word.tr_meanings.join(", ") : p.word.lemma,
    pos: p.word.pos,
    known_answers: acceptedAnswers(p.word, p.direction),
    answer: p.answer,
  }));
}

export async function checkUnsureAnswers(
  supabase: Db,
  userId: string,
  now: Date,
  aiEnabled: boolean,
  input: AnswerCheckInput,
): Promise<AnswerCheckResult> {
  const words = new Map(
    (await loadStudyWords(supabase, userId, [...new Set(input.map((i) => i.wordId))])).map((w) => [w.wordId, w]),
  );

  const verdicts: AiVerdict[] = [];
  const pending = new Map<string, Pending>();
  for (const item of input) {
    const word = words.get(item.wordId);
    if (!word) continue; // kullanıcının olmayan kelime: sessizce atlanır (reddedilmiş sayılır)
    // Sunucuda yeniden puanla: bu arada kabul listesine girmiş cevap yapay zekâya gitmez.
    const result = gradeAnswer(word, item.direction, item.answer);
    if (result !== "wrong") {
      verdicts.push({ wordId: item.wordId, direction: item.direction, accepted: true, note: "" });
      continue;
    }
    const key = dedupeKey(item.wordId, item.direction, item.answer);
    if (!pending.has(key)) pending.set(key, { key, word, direction: item.direction, answer: item.answer });
  }

  const list = [...pending.values()];
  if (list.length === 0) return { ok: true, verdicts: withInputOrder(input, verdicts) };

  const items = toAnswerCheckItems(list);
  const res = await runAiTask({
    supabase,
    userId,
    now,
    aiEnabled,
    feature: "answer_check",
    schema: answerCheckSchema,
    system: ANSWER_CHECK_SYSTEM,
    prompt: answerCheckPrompt(items),
    mock: () => mockAnswerCheck(items),
  });
  if (!res.ok) return res;

  const byId = new Map(res.data.items.map((r) => [r.id, r]));
  // Aynı kelimeye birden çok kabul gelirse sırayla biriktir.
  const updated = new Map<number, StudyWord>();
  const byKey = new Map<string, { accepted: boolean; note: string }>();
  list.forEach((p, i) => {
    const r = byId.get(items[i]?.id ?? "");
    const accepted = r?.accepted === true;
    byKey.set(p.key, { accepted, note: (r?.note_tr ?? "").slice(0, ANSWER_NOTE_MAX) });
    if (accepted) {
      const base = updated.get(p.word.wordId) ?? p.word;
      updated.set(p.word.wordId, withAppeal(base, p.direction, p.answer));
    }
  });

  for (const w of updated.values()) {
    const { error } = await supabase
      .from("user_words")
      .update({ accepted_answers_en: w.accepted_answers_en, accepted_answers_tr: w.accepted_answers_tr })
      .eq("id", w.userWordId)
      .eq("user_id", userId);
    if (error) throw new Error(`Kabul listesi güncellenemedi: ${error.message}`);
  }

  for (const item of input) {
    const v = byKey.get(dedupeKey(item.wordId, item.direction, item.answer));
    if (v) verdicts.push({ wordId: item.wordId, direction: item.direction, ...v });
  }
  return { ok: true, verdicts: withInputOrder(input, verdicts) };
}

function withInputOrder(input: AnswerCheckInput, verdicts: AiVerdict[]): AiVerdict[] {
  return input.flatMap((i) => verdicts.filter((v) => v.wordId === i.wordId && v.direction === i.direction).slice(0, 1));
}

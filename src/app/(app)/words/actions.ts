"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { AiFailReason } from "@/lib/ai-task";
import { undoTooEasy } from "@/lib/too-easy-server";
import { requireUser } from "@/lib/auth/current-user";
import { loadSettings } from "@/lib/study-days";
import { parseAlternative, parseMeaningsInput } from "@/lib/word-bank";
import {
  addAlternative,
  addManualWord,
  removeAlternative,
  resetWord,
  setSuspended,
  suggestWordFields,
  updateMeanings,
} from "@/lib/word-bank-server";
import { CEFR_LEVELS, POS_VALUES } from "@/lib/words/enriched-word";

export type WordActionResult = { ok: true } | { ok: false; error: "invalid" | "failed" };

const wordId = z.number().int().positive();

async function run(id: number, fn: (ctx: Awaited<ReturnType<typeof requireUser>>) => Promise<void>): Promise<WordActionResult> {
  const ctx = await requireUser();
  try {
    await fn(ctx);
  } catch {
    return { ok: false, error: "failed" };
  }
  revalidatePath(`/words/${id}`);
  revalidatePath("/words");
  return { ok: true };
}

export async function updateMeaningsAction(id: number, text: string): Promise<WordActionResult> {
  const meanings = parseMeaningsInput(String(text ?? ""));
  if (!wordId.safeParse(id).success || !meanings) return { ok: false, error: "invalid" };
  return run(id, ({ supabase, userId }) => updateMeanings(supabase, userId, id, meanings));
}

export async function addAlternativeAction(id: number, text: string): Promise<WordActionResult> {
  const alt = parseAlternative(String(text ?? ""));
  if (!wordId.safeParse(id).success || !alt) return { ok: false, error: "invalid" };
  return run(id, ({ supabase, userId }) => addAlternative(supabase, userId, id, alt));
}

export async function removeAlternativeAction(id: number, text: string): Promise<WordActionResult> {
  const alt = parseAlternative(String(text ?? ""));
  if (!wordId.safeParse(id).success || !alt) return { ok: false, error: "invalid" };
  return run(id, ({ supabase, userId }) => removeAlternative(supabase, userId, id, alt));
}

export async function setSuspendedAction(id: number, suspended: boolean): Promise<WordActionResult> {
  if (!wordId.safeParse(id).success) return { ok: false, error: "invalid" };
  return run(id, ({ supabase, userId }) => setSuspended(supabase, userId, id, Boolean(suspended)));
}

/** "Çok kolay"ı geri al (SPEC 5.2b): önceki duruma döner; önceki durum bilinmiyorsa sıfırlanır. */
export async function undoTooEasyWordAction(id: number): Promise<WordActionResult> {
  if (!wordId.safeParse(id).success) return { ok: false, error: "invalid" };
  return run(id, ({ supabase, userId }) => undoTooEasy(supabase, userId, id));
}

export async function resetWordAction(id: number): Promise<WordActionResult> {
  if (!wordId.safeParse(id).success) return { ok: false, error: "invalid" };
  return run(id, ({ supabase, userId }) => resetWord(supabase, userId, id));
}

// ---------------------------------------------------------------------------
// Elle kelime ekleme
// ---------------------------------------------------------------------------

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((s) => (s.length > 0 ? s : null));

const manualSchema = z.object({
  lemma: z
    .string()
    .trim()
    .toLowerCase()
    .min(1)
    .max(100)
    .regex(/^[a-z][a-z' -]*$/),
  pos: z.enum(POS_VALUES).nullable(),
  meanings: z.string(),
  alternatives: z.string().max(300),
  definition: optionalText(200),
  exampleEn: optionalText(200),
  exampleTr: optionalText(220),
  cefr: z.enum(CEFR_LEVELS).nullable(),
});

export type ManualWordFields = z.input<typeof manualSchema>;

export type AddWordResult =
  | { ok: true; id: number; existed: boolean }
  | { ok: false; error: "invalid_lemma" | "invalid_meanings" | "invalid" | "failed" };

export async function addManualWordAction(input: ManualWordFields): Promise<AddWordResult> {
  const parsed = manualSchema.safeParse(input);
  if (!parsed.success) {
    const lemmaBad = parsed.error.issues.some((i) => i.path[0] === "lemma");
    return { ok: false, error: lemmaBad ? "invalid_lemma" : "invalid" };
  }
  const meanings = parseMeaningsInput(parsed.data.meanings);
  if (!meanings) return { ok: false, error: "invalid_meanings" };
  const alternatives = parsed.data.alternatives
    .split(/[,;\n]/)
    .map((s) => parseAlternative(s))
    .filter((s): s is string => s !== null)
    .slice(0, 3);

  const { supabase, userId } = await requireUser();
  try {
    const res = await addManualWord(supabase, userId, {
      lemma: parsed.data.lemma,
      pos: parsed.data.pos,
      meanings,
      alternatives,
      definition: parsed.data.definition,
      exampleEn: parsed.data.exampleEn,
      exampleTr: parsed.data.exampleTr,
      cefr: parsed.data.cefr,
    });
    revalidatePath("/words");
    return { ok: true, id: res.id, existed: res.status === "exists" };
  } catch {
    return { ok: false, error: "failed" };
  }
}

export type SuggestResult =
  | {
      ok: true;
      fields: {
        pos: string;
        meanings: string;
        alternatives: string;
        definition: string;
        exampleEn: string;
        exampleTr: string;
        cefr: string;
      };
    }
  | { ok: false; error: "invalid" }
  | { ok: false; error: "ai"; reason: AiFailReason };

/** Yapay zekâ açıksa kart alanlarını önerir (günlük bütçe kontrolüyle). */
export async function suggestWordAction(lemma: string): Promise<SuggestResult> {
  const parsedLemma = manualSchema.shape.lemma.safeParse(lemma);
  if (!parsedLemma.success) return { ok: false, error: "invalid" };
  const { supabase, userId, now } = await requireUser();
  const settings = await loadSettings(supabase, userId);
  try {
    const res = await suggestWordFields(supabase, userId, now, settings.ai_enabled, parsedLemma.data);
    if (!res.ok) return { ok: false, error: "ai", reason: res.reason };
    const w = res.word;
    if (!w) return { ok: false, error: "ai", reason: "bad_output" };
    return {
      ok: true,
      fields: {
        pos: w.pos,
        meanings: w.tr_meanings.join(", "),
        alternatives: w.en_alternatives.join(", "),
        definition: w.en_definition,
        exampleEn: w.example_en,
        exampleTr: w.example_tr,
        cefr: w.cefr,
      },
    };
  } catch {
    return { ok: false, error: "ai", reason: "unavailable" };
  }
}

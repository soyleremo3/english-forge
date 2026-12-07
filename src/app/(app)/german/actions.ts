"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/current-user";
import {
  addExtraGroup,
  type DeExerciseResult,
  type DeGroupQuizResult,
  type DeReviewResult,
  type DeLessonResult,
  markDeWordKnown,
  startDeExercise,
  startDeLesson,
  submitDeExercise,
  submitDeGroupQuiz,
  submitDeLesson,
  submitDeReview,
  undoDeWordKnown,
} from "@/lib/de/de-server";
import { completeDePlacement, recordDePlacementPage, saveDePlacementChoices } from "@/lib/de/de-placement-server";
import type { DeExerciseItem } from "@/lib/de/exercises";
import type { DeStudyWord } from "@/lib/de/word";

// Almanca eylemleri (docs/DE_SPEC.md 5, 6, 9). Hata atmaz; başarısızlıkta null döner, ekran mesaj gösterir.

const id = z.number().int().positive();
const direction = z.enum(["tr_de", "de_tr"]);
const answerText = z.string().max(300);

function refresh() {
  revalidatePath("/german");
  revalidatePath("/today");
}

const quizSchema = z.object({
  groupIndex: z.number().int().min(0).max(50),
  extra: z.boolean(),
  answers: z.array(z.object({ wordId: id, direction, answer: answerText, appealed: z.boolean() })).min(1).max(40),
});

export async function submitDeGroupQuizAction(input: unknown): Promise<DeGroupQuizResult | null> {
  const parsed = quizSchema.safeParse(input);
  if (!parsed.success) return null;
  const { supabase, userId, now } = await requireUser();
  try {
    const result = await submitDeGroupQuiz(supabase, userId, now, parsed.data);
    refresh();
    return result;
  } catch (e) {
    console.error("Almanca grup sınavı kaydedilemedi:", e instanceof Error ? e.message : e);
    return null;
  }
}

const reviewSchema = z.object({
  wordId: id,
  grade: z.enum(["again", "hard", "good", "easy"]),
  typed: z.object({ answer: answerText, appealed: z.boolean() }).optional(),
});

export async function submitDeReviewAction(input: unknown): Promise<DeReviewResult | null> {
  const parsed = reviewSchema.safeParse(input);
  if (!parsed.success) return null;
  const { supabase, userId, now } = await requireUser();
  try {
    const result = await submitDeReview(supabase, userId, now, parsed.data);
    refresh();
    return result;
  } catch (e) {
    console.error("Almanca tekrar kaydedilemedi:", e instanceof Error ? e.message : e);
    return null;
  }
}

const kindSchema = z.enum(["article", "plural", "conjugation", "review"]);

export async function startDeExerciseAction(
  input: unknown,
): Promise<{ ok: true; attemptId: number; items: DeExerciseItem[] } | { ok: false; reason: "not_enough_words" } | null> {
  const parsed = kindSchema.safeParse(input);
  if (!parsed.success) return null;
  const { supabase, userId, now } = await requireUser();
  try {
    return await startDeExercise(supabase, userId, now, parsed.data);
  } catch (e) {
    console.error("Almanca alıştırma başlatılamadı:", e instanceof Error ? e.message : e);
    return null;
  }
}

const exerciseSchema = z.object({
  attemptId: id,
  answers: z.array(z.object({ itemId: z.string().max(80), answer: answerText })).min(1).max(40),
});

export async function submitDeExerciseAction(input: unknown): Promise<DeExerciseResult | null> {
  const parsed = exerciseSchema.safeParse(input);
  if (!parsed.success) return null;
  const { supabase, userId, now } = await requireUser();
  try {
    const result = await submitDeExercise(supabase, userId, now, parsed.data.attemptId, parsed.data.answers);
    refresh();
    return result;
  } catch (e) {
    console.error("Almanca alıştırma kaydedilemedi:", e instanceof Error ? e.message : e);
    return null;
  }
}

const knownSchema = z.object({ wordId: id, extra: z.boolean() });

export async function markDeKnownAction(input: unknown): Promise<{ replacement: DeStudyWord | null; groupIndex: number } | null> {
  const parsed = knownSchema.safeParse(input);
  if (!parsed.success) return null;
  const { supabase, userId, now } = await requireUser();
  try {
    const result = await markDeWordKnown(supabase, userId, now, parsed.data.wordId, parsed.data.extra);
    refresh();
    return result;
  } catch (e) {
    console.error("Almanca kelime işaretlenemedi:", e instanceof Error ? e.message : e);
    return null;
  }
}

const undoSchema = z.object({
  wordId: id,
  replacementId: id.nullable(),
  groupIndex: z.number().int().min(0).max(50),
  extra: z.boolean(),
});

export async function undoDeKnownAction(input: unknown): Promise<{ restored: DeStudyWord | null } | null> {
  const parsed = undoSchema.safeParse(input);
  if (!parsed.success) return null;
  const { supabase, userId, now } = await requireUser();
  try {
    const result = await undoDeWordKnown(supabase, userId, now, parsed.data);
    refresh();
    return result;
  } catch (e) {
    console.error("Almanca işaret geri alınamadı:", e instanceof Error ? e.message : e);
    return null;
  }
}

/** "Biraz daha çalış": ek grup ekler; eklenen grubun sırasını döner (yoksa null). */
export async function addExtraGroupAction(): Promise<{ groupIndex: number } | null> {
  const { supabase, userId, now } = await requireUser();
  try {
    const { groupIndex } = await addExtraGroup(supabase, userId, now);
    refresh();
    return groupIndex !== null ? { groupIndex } : null;
  } catch (e) {
    console.error("Almanca ek grup eklenemedi:", e instanceof Error ? e.message : e);
    return null;
  }
}

const lessonIdSchema = z.string().regex(/^[a-z][a-z-]{1,39}$/);

export async function startDeLessonAction(input: unknown): Promise<{ attemptId: number } | null> {
  const parsed = lessonIdSchema.safeParse(input);
  if (!parsed.success) return null;
  const { supabase, userId, now } = await requireUser();
  try {
    return await startDeLesson(supabase, userId, now, parsed.data);
  } catch (e) {
    console.error("Ders alıştırması başlatılamadı:", e instanceof Error ? e.message : e);
    return null;
  }
}

export async function submitDeLessonAction(input: unknown): Promise<DeLessonResult | null> {
  const parsed = exerciseSchema.safeParse(input);
  if (!parsed.success) return null;
  const { supabase, userId, now } = await requireUser();
  try {
    const result = await submitDeLesson(supabase, userId, now, parsed.data.attemptId, parsed.data.answers);
    refresh();
    revalidatePath("/german/grammar");
    return result;
  } catch (e) {
    console.error("Ders alıştırması kaydedilemedi:", e instanceof Error ? e.message : e);
    return null;
  }
}

const placementIds = z.array(z.number().int().positive()).max(200);
const placementSchema = z.object({
  known: placementIds,
  unknown: placementIds,
  page: z.number().int().min(1).max(100),
  complete: z.boolean(),
});

/** Almanca seviye tespiti otomatik kaydı (DE_SPEC 16; İngilizce savePlacementAction ile aynı sözleşme). */
export async function saveDePlacementAction(input: z.infer<typeof placementSchema>): Promise<{ ok: boolean }> {
  const parsed = placementSchema.safeParse(input);
  if (!parsed.success) return { ok: false };
  const { supabase, userId, now } = await requireUser();
  try {
    await saveDePlacementChoices(supabase, userId, parsed.data, now);
    await recordDePlacementPage(supabase, userId, parsed.data.page);
    if (parsed.data.complete) await completeDePlacement(supabase, userId, now);
  } catch (e) {
    console.error("Almanca seviye tespiti kaydedilemedi:", e instanceof Error ? e.message : e);
    return { ok: false };
  }
  revalidatePath("/german");
  return { ok: true };
}

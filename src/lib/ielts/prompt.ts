import { z } from "zod";
import { task1DataSchema } from "./chart-data";
import { IELTS_MAX_DURATION_SECONDS, IELTS_RESPONSE_MAX, type WritingKind } from "./tasks";

// Bir IELTS Writing denemesinin konusu (ielts_attempts.prompt, SPEC 9.1) ve tarayıcıdaki taslağı.

export const TASK2_TYPES = ["opinion", "discussion", "problem_solution", "advantages_disadvantages", "two_part"] as const;
export type Task2Type = (typeof TASK2_TYPES)[number];

export const PROMPT_ORIGINS = ["ai", "bank"] as const;

const promptText = z.string().trim().min(20).max(800);

export const task1PromptSchema = z
  .object({
    task: z.literal("writing_task1"),
    text: promptText,
    origin: z.enum(PROMPT_ORIGINS),
    chart: task1DataSchema,
  })
  .strict();

export const task2PromptSchema = z
  .object({
    task: z.literal("writing_task2"),
    text: promptText,
    origin: z.enum(PROMPT_ORIGINS),
    task2_type: z.enum(TASK2_TYPES),
  })
  .strict();

export const ieltsPromptSchema = z.discriminatedUnion("task", [task1PromptSchema, task2PromptSchema]);
export type IeltsPrompt = z.infer<typeof ieltsPromptSchema>;
export type Task1Prompt = z.infer<typeof task1PromptSchema>;
export type Task2Prompt = z.infer<typeof task2PromptSchema>;

// --- Taslak (localStorage) -----------------------------------------------------------------------------

export const IELTS_DRAFT_PREFIX = "ef-ielts-draft-v1";

export function draftKey(kind: WritingKind): string {
  return `${IELTS_DRAFT_PREFIX}:${kind}`;
}

export const ieltsDraftSchema = z.object({
  prompt: ieltsPromptSchema,
  text: z.string().max(IELTS_RESPONSE_MAX),
  elapsedSeconds: z.number().int().min(0).max(IELTS_MAX_DURATION_SECONDS),
  savedAt: z.string().max(40),
});
export type IeltsDraft = z.infer<typeof ieltsDraftSchema>;

/** Kayıtlı taslağı okur; bozuk ya da başka göreve aitse null. */
export function parseDraft(raw: string | null, kind: WritingKind): IeltsDraft | null {
  if (!raw) return null;
  try {
    const parsed = ieltsDraftSchema.safeParse(JSON.parse(raw));
    return parsed.success && parsed.data.prompt.task === kind ? parsed.data : null;
  } catch {
    return null;
  }
}

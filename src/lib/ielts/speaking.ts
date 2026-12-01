import { z } from "zod";
import { sentenceErrorSchema } from "@/lib/prompts/sentence-check";
import { CLIP_COUNT, NOTES_MAX, TRANSCRIPT_MAX } from "@/lib/speaking/limits";
import speakingRaw from "../../../data/ielts-speaking.json";
import { snapHalf, SPEAKING_CRITERIA, speakingTaskBand } from "./band";
import type { SpeakingPart } from "./tasks";

// IELTS Speaking (SPEC 9.2, 9.3): soru bankası, deneme konusu (ielts_attempts.prompt) ve sonucu
// (ielts_attempts.feedback). Saf; tarayıcıda ve sunucuda kullanılır.

const keySchema = z.string().regex(/^[a-z0-9-]{2,60}$/);
const question = z.string().trim().min(8).max(300);

export const part1SetSchema = z
  .object({ id: keySchema, topic: z.string().min(2).max(80), questions: z.array(question).length(4) })
  .strict();
export type Part1Set = z.infer<typeof part1SetSchema>;

export const cueCardSchema = z
  .object({
    id: keySchema,
    topic: z.string().trim().min(10).max(200),
    points: z.array(z.string().trim().min(3).max(150)).min(3).max(4),
    part3: z.array(question).length(4),
  })
  .strict();
export type CueCard = z.infer<typeof cueCardSchema>;

export const speakingBankSchema = z.object({
  note: z.string(),
  part1: z.array(part1SetSchema).min(15),
  part2: z.array(cueCardSchema).min(20),
});

const BANK = speakingBankSchema.parse(speakingRaw);
export const PART1_BANK: readonly Part1Set[] = BANK.part1;
export const PART2_BANK: readonly CueCard[] = BANK.part2;

function pick<T>(items: readonly T[], skip: (item: T) => boolean, random: () => number): T {
  const pool = items.filter((i) => !skip(i));
  const from = pool.length > 0 ? pool : items;
  return from[Math.min(from.length - 1, Math.floor(random() * from.length))]!;
}

export function bankPart1(recentTopics: readonly string[], random: () => number = Math.random): Part1Set {
  return pick(PART1_BANK, (s) => recentTopics.includes(s.topic), random);
}

export function bankCard(recentTopics: readonly string[], random: () => number = Math.random): CueCard {
  return pick(PART2_BANK, (c) => recentTopics.includes(c.topic), random);
}

export function cardById(id: string): CueCard | null {
  return PART2_BANK.find((c) => c.id === id) ?? null;
}

// --- Deneme konusu (ielts_attempts.prompt) -------------------------------------------------------------

const ORIGINS = ["ai", "bank", "own"] as const;
const cardShape = z
  .object({ topic: cueCardSchema.shape.topic, points: cueCardSchema.shape.points, part3: cueCardSchema.shape.part3 })
  .strict();
export type CardShape = z.infer<typeof cardShape>;

export const part1PromptSchema = z
  .object({
    task: z.literal("speaking_part1"),
    origin: z.enum(ORIGINS),
    topic: part1SetSchema.shape.topic,
    questions: part1SetSchema.shape.questions,
  })
  .strict();

export const part2PromptSchema = z
  .object({
    task: z.literal("speaking_part2"),
    origin: z.enum(ORIGINS),
    card: cardShape,
    /** Hazırlık notları: yalnızca denemeyle saklanır, yapay zekâya gönderilmez (SPEC 9.2). */
    notes: z.string().max(NOTES_MAX),
  })
  .strict();

export const part3PromptSchema = z
  .object({
    task: z.literal("speaking_part3"),
    origin: z.enum(ORIGINS),
    card: cardShape,
    questions: cueCardSchema.shape.part3,
  })
  .strict();

export const prompt432Schema = z
  .object({ task: z.literal("speaking_432"), origin: z.enum(ORIGINS), topic: z.string().trim().min(5).max(200) })
  .strict();

export const speakingPromptSchema = z.discriminatedUnion("task", [
  part1PromptSchema,
  part2PromptSchema,
  part3PromptSchema,
  prompt432Schema,
]);
export type SpeakingPrompt = z.infer<typeof speakingPromptSchema>;
export type PartPrompt = Exclude<SpeakingPrompt, { task: "speaking_432" }>;

export function part1Prompt(set: Pick<Part1Set, "topic" | "questions">, origin: "ai" | "bank"): PartPrompt {
  return { task: "speaking_part1", origin, topic: set.topic, questions: [...set.questions] };
}

export function part2Prompt(card: CardShape, origin: "ai" | "bank", notes = ""): PartPrompt {
  return {
    task: "speaking_part2",
    origin,
    card: { topic: card.topic, points: [...card.points], part3: [...card.part3] },
    notes,
  };
}

export function part3Prompt(card: CardShape, origin: "ai" | "bank"): PartPrompt {
  return {
    task: "speaking_part3",
    origin,
    card: { topic: card.topic, points: [...card.points], part3: [...card.part3] },
    questions: [...card.part3],
  };
}

/** Kayıt başına soru metinleri (Part 2'de kartın konusu). */
export function promptQuestions(prompt: PartPrompt): string[] {
  if (prompt.task === "speaking_part2") return [prompt.card.topic];
  return [...prompt.questions];
}

/** Geçmiş listesinde gösterilecek kısa metin. */
export function speakingPromptText(prompt: SpeakingPrompt): string {
  if (prompt.task === "speaking_part1") return prompt.topic;
  if (prompt.task === "speaking_432") return prompt.topic;
  return prompt.card.topic;
}

/** Kayıt sayısı bölüme uygun mu. */
export function expectedClips(part: SpeakingPart): number {
  return CLIP_COUNT[part];
}

// --- Sonuç (ielts_attempts.feedback) -------------------------------------------------------------------

export const TRANSCRIPT_SOURCES = ["ai", "browser", "none"] as const;
export type TranscriptSource = (typeof TRANSCRIPT_SOURCES)[number];

const clipSchema = z.object({
  seconds: z.number().int().min(0).max(600),
  transcript: z.string().max(TRANSCRIPT_MAX).nullable(),
});
export type SpeakingClip = z.infer<typeof clipSchema>;

const storedCriterion = z.object({ band: z.number().min(0).max(9), reason_tr: z.string(), tip_tr: z.string() });

export const speakingAiSchema = z.object({
  criteria: z.object({
    fluency: storedCriterion,
    lexical: storedCriterion,
    grammar: storedCriterion,
    pronunciation: storedCriterion,
  }),
  band: z.number().min(0).max(9),
  comment_tr: z.string(),
  errors: z.array(sentenceErrorSchema),
  inappropriate: z.boolean(),
});
export type SpeakingAi = z.infer<typeof speakingAiSchema>;
export type SpeakingBands = SpeakingAi["criteria"];

export const speakingResultSchema = z.object({
  clips: z.array(clipSchema).min(1).max(4),
  transcript_source: z.enum(TRANSCRIPT_SOURCES),
  ai: speakingAiSchema.nullable(),
});
export type SpeakingResult = z.infer<typeof speakingResultSchema>;

export const result432Schema = z.object({
  rounds: z.array(clipSchema).length(3),
  transcript_source: z.enum(TRANSCRIPT_SOURCES),
  comment_tr: z.string().nullable(),
});
export type Result432 = z.infer<typeof result432Schema>;

export function parseSpeakingResult(raw: unknown): SpeakingResult | null {
  const p = speakingResultSchema.safeParse(raw);
  return p.success ? p.data : null;
}

export function parseResult432(raw: unknown): Result432 | null {
  const p = result432Schema.safeParse(raw);
  return p.success ? p.data : null;
}

type RawCriterion = { band: number; reason_tr: string; tip_tr: string };
export type SpeakingAiRaw = {
  criteria: Record<(typeof SPEAKING_CRITERIA)[number], RawCriterion>;
  comment_tr: string;
  errors: SpeakingAi["errors"];
  inappropriate: boolean;
};

/** Model cevabını işler: kriterler 0,5 adıma getirilir, görev bandı kodla (aşağı yuvarlama) hesaplanır. */
export function buildSpeakingAi(raw: SpeakingAiRaw): SpeakingAi {
  if (raw.inappropriate) {
    const zero = { band: 0, reason_tr: "", tip_tr: "" };
    return {
      criteria: { fluency: zero, lexical: zero, grammar: zero, pronunciation: zero },
      band: 0,
      comment_tr: raw.comment_tr,
      errors: [],
      inappropriate: true,
    };
  }
  const criteria = Object.fromEntries(
    SPEAKING_CRITERIA.map((k) => [k, { ...raw.criteria[k], band: snapHalf(raw.criteria[k].band) }]),
  ) as SpeakingBands;
  return {
    criteria,
    band: speakingTaskBand(SPEAKING_CRITERIA.map((k) => criteria[k].band)),
    comment_tr: raw.comment_tr,
    errors: raw.errors,
    inappropriate: false,
  };
}

/** Kayıtların transkriptleri tek metin (ielts_attempts.response); soru sırasıyla, boş olanlar atlanır. */
export function joinTranscripts(clips: readonly SpeakingClip[]): string {
  return clips
    .map((c) => (c.transcript ?? "").trim())
    .filter((t) => t !== "")
    .join("\n\n");
}

export function totalSeconds(clips: readonly SpeakingClip[]): number {
  return clips.reduce((a, c) => a + c.seconds, 0);
}

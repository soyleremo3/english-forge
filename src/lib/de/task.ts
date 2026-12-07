import { z } from "zod";
import { XP } from "@/lib/gamification";
import { isPlanComplete, learnedCount, type NewWordsPlan, newWordsPlanSchema } from "@/lib/study/new-words-plan";

// Bugün → Almanca görevi (docs/DE_SPEC.md 9). Saf fonksiyonlar; study_days.tasks.german biçimi burada.

/** Almanca grup boyutu (DE_SPEC 4: sabit). */
export const DE_GROUP_SIZE = 5;

/** Görevi tamamlayan kısa alıştırmanın en az soru sayısı (DE_SPEC 6, 9). */
export const DE_PRACTICE_MIN_QUESTIONS = 10;

/** Görev bittikten sonra ek çalışmanın günlük XP üst sınırı (DE_SPEC 9). */
export const DE_EXTRA_XP_CAP = 100;

/** Almanca XP birimleri: İngilizceyle aynı (DE_SPEC 9). */
export const DE_XP = {
  newWord: XP.newWord,
  reviewCard: XP.reviewCard,
  correctAnswer: XP.correctAnswer,
  taskFinish: 20,
} as const;

export const germanProgressSchema = z.object({
  done: z.boolean().default(false),
  /** Bugün öğrenilen yeni kelime + yapılan tekrar (Bugün ekranındaki sayaç) */
  count: z.number().int().min(0).default(0),
  /** Günün sabit yeni kelime planı (grup boyutu 5) */
  plan: newWordsPlanSchema.optional(),
  /** "Biraz daha çalış" ile eklenen gruplar (görevi etkilemez) */
  extraPlan: newWordsPlanSchema.optional(),
  /** Bugün FSRS'e işlenen tekrar sayısı */
  reviewsDone: z.number().int().min(0).default(0),
  /** En az bir kısa alıştırma (≥10 soru) ya da ders alıştırması bitti */
  practiced: z.boolean().default(false),
  /** Tahmini Almanca dakika (DE_SPEC 11) */
  minutes: z.number().int().min(0).default(0),
  /** Görev bittikten sonra kazanılan ek XP (üst sınır DE_EXTRA_XP_CAP) */
  extraXp: z.number().int().min(0).default(0),
  /** Görev bitiş XP'si verildi mi (bir kez) */
  finishXp: z.boolean().default(false),
});

export type GermanProgress = z.infer<typeof germanProgressSchema>;

export const EMPTY_GERMAN_PROGRESS: GermanProgress = {
  done: false,
  count: 0,
  reviewsDone: 0,
  practiced: false,
  minutes: 0,
  extraXp: 0,
  finishXp: false,
};

export function parseGermanProgress(raw: unknown): GermanProgress {
  const parsed = germanProgressSchema.safeParse(raw ?? {});
  return parsed.success ? parsed.data : { ...EMPTY_GERMAN_PROGRESS };
}

export type GermanTaskContext = {
  /** Şu an vadesi gelmiş Almanca tekrar kartı */
  dueCount: number;
  reviewCap: number;
  /** Ayardaki günlük yeni kelime (plan henüz yoksa 0 ise bu ölçüt sayılmaz) */
  dailyNew: number;
};

/** Ölçüt 1: günün yeni kelimeleri bitti (plan boşsa sayılmaz). */
export function germanNewDone(p: Pick<GermanProgress, "plan">, dailyNew: number): boolean {
  if (!p.plan) return dailyNew === 0;
  return p.plan.groups.length === 0 || isPlanComplete(p.plan);
}

/** Ölçüt 2: vadesi gelen tekrar kalmadı ya da günlük sınır doldu. */
export function germanReviewsDone(p: Pick<GermanProgress, "reviewsDone">, dueCount: number, reviewCap: number): boolean {
  return dueCount === 0 || p.reviewsDone >= reviewCap;
}

/** Görev tamamlandı mı (DE_SPEC 9: iş miktarı). */
export function germanTaskDone(p: GermanProgress, ctx: GermanTaskContext): boolean {
  return p.done || (germanNewDone(p, ctx.dailyNew) && germanReviewsDone(p, ctx.dueCount, ctx.reviewCap) && p.practiced);
}

/** Bugün ekranındaki sayaç: öğrenilen yeni kelime + tekrar. */
export function germanCount(p: Pick<GermanProgress, "plan" | "reviewsDone">): number {
  return (p.plan ? learnedCount(p.plan) : 0) + p.reviewsDone;
}

export type GermanXpResult = { xp: number; progress: GermanProgress };

/**
 * Bir işin XP'sini görev durumuna göre uygular:
 * - Görev bitmeden: tam XP. Bu işle görev bittiyse bitiş XP'si (+20, bir kez) eklenir.
 * - Görev bittikten sonra (ek çalışma): aynı birimler, günlük 100 XP sınırına kadar.
 * `after` işin uygulanmış hâli; `done` bu fonksiyon tarafından ctx'e göre güncellenir.
 */
export function applyGermanXp(before: GermanProgress, after: GermanProgress, baseXp: number, ctx: GermanTaskContext): GermanXpResult {
  const wasDone = germanTaskDone(before, ctx);
  if (wasDone) {
    const room = Math.max(0, DE_EXTRA_XP_CAP - before.extraXp);
    const xp = Math.min(Math.max(0, baseXp), room);
    return { xp, progress: { ...after, done: true, extraXp: before.extraXp + xp, count: germanCount(after) } };
  }
  const nowDone = germanTaskDone({ ...after, done: false }, ctx);
  const finish = nowDone && !after.finishXp ? DE_XP.taskFinish : 0;
  return {
    xp: Math.max(0, baseXp) + finish,
    progress: { ...after, done: nowDone, finishXp: after.finishXp || finish > 0, count: germanCount(after) },
  };
}

/**
 * "Biraz daha çalış" yarın yükü notu (DE_SPEC 9): +n kelime ≈ yarın +a–b tekrar.
 * a = n (FSRS ilk tekrarı her zaman ertesi gün); b = ⌈n × (1 + 2 × son 14 günün "Bilemedim" oranı)⌉.
 */
export function tomorrowExtraLoad(n: number, againRate: number): { min: number; max: number } {
  const count = Math.max(0, Math.floor(n));
  const rate = Math.min(1, Math.max(0, Number.isFinite(againRate) ? againRate : 0));
  return { min: count, max: Math.ceil(count * (1 + 2 * rate)) };
}

/** Planın sıradaki (sınavı yapılmamış) grubu. */
export function nextGroup(plan: NewWordsPlan | undefined): number | null {
  if (!plan) return null;
  const i = plan.groups.findIndex((_, idx) => !plan.completed.includes(idx));
  return i === -1 ? null : i;
}

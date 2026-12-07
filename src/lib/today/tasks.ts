import { z } from "zod";
import { type Settings, type TaskKey, taskKeys } from "@/lib/settings";
import { newWordsPlanSchema } from "@/lib/study/new-words-plan";
import { germanCount, germanProgressSchema, type GermanTaskContext, germanTaskDone, parseGermanProgress } from "@/lib/de/task";

// Bugün ekranının görev modeli (SPEC 4). study_days.tasks jsonb'sinin biçimi ve
// görev durumlarının hesaplanması burada; veritabanına dokunmaz (saf fonksiyonlar).

export const taskProgressSchema = z.object({
  done: z.boolean().default(false),
  count: z.number().int().min(0).default(0),
});

export type TaskProgress = z.infer<typeof taskProgressSchema>;

/** Yeni kelimeler görevi ayrıca günün sabit kelime planını taşır (SPEC 5.3). */
export const newWordsProgressSchema = taskProgressSchema.extend({
  plan: newWordsPlanSchema.optional(),
});

export type NewWordsProgress = z.infer<typeof newWordsProgressSchema>;

/** Günlük test ayrıca gün içinde sabit kalan soru listesini ve puanı taşır (SPEC 5.4). */
export const dailyTestProgressSchema = taskProgressSchema.extend({
  wordIds: z.array(z.number().int().positive()).optional(),
  score: z.number().min(0).max(100).optional(),
});

export type DailyTestProgress = z.infer<typeof dailyTestProgressSchema>;

/** AP görevi: en az 10 soruluk pratik oturumu bitti mi (AP_SPEC 8). */
export const apProgressSchema = taskProgressSchema.extend({
  practiced: z.boolean().default(false),
});

export type ApProgress = z.infer<typeof apProgressSchema>;

export const storedTasksSchema = z.object({
  review: taskProgressSchema.optional(),
  new_words: newWordsProgressSchema.optional(),
  daily_test: dailyTestProgressSchema.optional(),
  sentences: taskProgressSchema.optional(),
  /** Günlük yazı (SPEC 7.3): count = bugün kaydedilen yazı sayısı; done = 50+ kelimelik yazı */
  journal: taskProgressSchema.optional(),
  /** Hata tekrarı (SPEC 7.4): count = bugün bitirilen alıştırma sayısı */
  error_review: taskProgressSchema.optional(),
  /** Okuma (SPEC 4, 8.1): count = bugün okunan dakika; done = 15 dakika */
  reading: taskProgressSchema.optional(),
  /** Dinleme (SPEC 4, 8.2): count = bugün kaydedilen "Ne öğrendin?" sayısı; done = 2+ cümle, 15+ kelime */
  listening: taskProgressSchema.optional(),
  /** Konuşma (SPEC 4, 9.2): count = bugün kaydedilen konuşma saniyesi; done = 120 sn */
  speaking: taskProgressSchema.optional(),
  /**
   * AP (docs/AP_SPEC.md 8): count = bugün ilk kez cevaplanan AP sorusu; practiced = en az 10 soruluk bir pratik
   * oturumu bitti; done = practiced ve vadesi gelen AP kartı kalmadı (görev bitişi XP'si bir kez verilir).
   */
  ap: apProgressSchema.optional(),
  /** Almanca (docs/DE_SPEC.md 9): plan, tekrar, alıştırma, dakika, ek XP */
  german: germanProgressSchema.optional(),
  /** Hızlı kontrol (SPEC 5.2a): bugün kaydedilen tur sayısı. Görev değildir. */
  quick_check: z.object({ rounds: z.number().int().min(0) }).optional(),
});

export type StoredTasks = z.infer<typeof storedTasksSchema>;

/** study_days.tasks jsonb'sini güvenle okur; bozuk alanları yok sayar. */
export function parseTasks(raw: unknown): StoredTasks {
  const parsed = storedTasksSchema.safeParse(raw ?? {});
  return parsed.success ? parsed.data : {};
}

export function updateTaskProgress(
  tasks: StoredTasks,
  key: TaskKey,
  patch: Partial<TaskProgress>,
): StoredTasks {
  const current = tasks[key] ?? { done: false, count: 0 };
  return { ...tasks, [key]: { ...current, ...patch } };
}

export type TaskStatus = "done" | "in_progress" | "pending" | "locked";

/**
 * Bugün ekranındaki görev anahtarı. Almanca görevi (DE_SPEC 9) ayarların `required_tasks` listesinde değildir;
 * zorunluluğu ayrı `de_required` ayarından gelir.
 */
export type TodayTaskKey = TaskKey | "german";

/** Almanca görevinin bağlantısı. */
export const GERMAN_TASK_HREF = "/german";

export type TaskView = {
  key: TodayTaskKey;
  status: TaskStatus;
  /** Yapılan miktar (tekrar edilen kart, öğrenilen kelime, yazılan cümle) */
  count: number;
  /** Hedef miktar; sayaç anlamsızsa null (günlük test) */
  total: number | null;
  /** Kendiliğinden tamamlandı (ör. vadesi gelen kart yok) */
  auto: boolean;
  href: string;
};

export const TASK_HREFS: Record<TaskKey, string> = {
  review: "/study/review",
  new_words: "/study/new",
  daily_test: "/study/daily-test",
  sentences: "/sentences",
  journal: "/journal",
  error_review: "/errors/practice",
  reading: "/library",
  listening: "/videos",
  speaking: "/ielts/speaking",
  ap: "/ap",
};

/** Hata tekrarı görevinin göründüğü günler (ISO: 3 = Çarşamba, 6 = Cumartesi). SPEC 7.4. */
export const ERROR_REVIEW_WEEKDAYS: readonly number[] = [3, 6];

/** Günlük yazı görevini tamamlayan en az kelime sayısı (SPEC 4, 7.3). */
export const JOURNAL_TASK_MIN_WORDS = 50;

/** Okuma görevini tamamlayan dakika (SPEC 4, 8.1). */
export const READING_TASK_MINUTES = 15;

/** Konuşma görevini tamamlayan toplam konuşma süresi (saniye; SPEC 4, 9.2). */
export const SPEAKING_TASK_SECONDS = 120;

export type TaskContext = {
  /** Şu an vadesi gelmiş tekrar kartı sayısı */
  dueCount: number;
  settings: Pick<Settings, "daily_new" | "min_sentences" | "review_cap">;
  /** Bugün haftanın hata tekrarı günlerinden biri mi (ERROR_REVIEW_WEEKDAYS) */
  errorReviewDay?: boolean;
  /** Hata defterinde en az bir kayıt var mı */
  hasErrors?: boolean;
  /** Şu an vadesi gelmiş AP kavram kartı sayısı (AP_SPEC 8) */
  apDueCount?: number;
  /** Almanca görevi (DE_SPEC 9): verilirse görev listesine eklenir */
  german?: GermanTaskContext;
};

/** AP görevinin tamamlanma kuralı (AP_SPEC 8): pratik bitti ve vadesi gelen AP kartı kalmadı. */
export function apTaskDone(progress: Pick<ApProgress, "done" | "practiced">, apDueCount: number): boolean {
  return progress.done || (progress.practiced && apDueCount === 0);
}

function statusOf(done: boolean, count: number): TaskStatus {
  if (done) return "done";
  return count > 0 ? "in_progress" : "pending";
}

export function buildTaskViews(tasks: StoredTasks, ctx: TaskContext): TaskView[] {
  const review = tasks.review ?? { done: false, count: 0 };
  const newWords: NewWordsProgress = tasks.new_words ?? { done: false, count: 0 };
  const dailyTest = tasks.daily_test ?? { done: false, count: 0 };
  const sentences = tasks.sentences ?? { done: false, count: 0 };
  const journal = tasks.journal ?? { done: false, count: 0 };
  const errorReview = tasks.error_review ?? { done: false, count: 0 };
  const reading = tasks.reading ?? { done: false, count: 0 };
  const readingDone = reading.done || reading.count >= READING_TASK_MINUTES;
  const listening = tasks.listening ?? { done: false, count: 0 };
  const speaking = tasks.speaking ?? { done: false, count: 0 };
  const speakingDone = speaking.done || speaking.count >= SPEAKING_TASK_SECONDS;
  const ap = tasks.ap ?? { done: false, count: 0, practiced: false };
  const apDone = apTaskDone(ap, ctx.apDueCount ?? 0);

  // Tekrar: kart yoksa kendiliğinden tamam. Hedef, kalan kartlar + bugün yapılanlar (üst sınırlı).
  const reviewTotal = Math.min(ctx.dueCount + review.count, ctx.settings.review_cap);
  // Kendiliğinden tamam: bugün hiç kart yoktu (çalışılıp bitirilen gün "Tamamlandı" görünür).
  const reviewAuto = !review.done && ctx.dueCount === 0 && review.count === 0;
  const reviewDone = review.done || ctx.dueCount === 0;

  // Günlük test yalnızca yeni kelimeler bitince açılır.
  const dailyLocked = !dailyTest.done && !newWords.done;

  const sentencesDone = sentences.done || sentences.count >= ctx.settings.min_sentences;

  const views: TaskView[] = [
    {
      key: "review",
      status: statusOf(reviewDone, review.count),
      count: review.count,
      total: reviewTotal,
      auto: reviewAuto,
      href: TASK_HREFS.review,
    },
    {
      key: "new_words",
      status: statusOf(newWords.done, newWords.count),
      count: newWords.count,
      // Plan varsa günün sabit kelime sayısı, yoksa ayardaki günlük sayı.
      total: newWords.plan ? newWords.plan.groups.flat().length : ctx.settings.daily_new,
      auto: false,
      href: TASK_HREFS.new_words,
    },
    {
      key: "daily_test",
      status: dailyLocked ? "locked" : statusOf(dailyTest.done, dailyTest.count),
      count: dailyTest.count,
      total: null,
      auto: false,
      href: TASK_HREFS.daily_test,
    },
    {
      key: "sentences",
      status: statusOf(sentencesDone, sentences.count),
      count: sentences.count,
      total: ctx.settings.min_sentences,
      auto: false,
      href: TASK_HREFS.sentences,
    },
    {
      key: "journal",
      status: statusOf(journal.done, journal.count),
      count: journal.count,
      total: null,
      auto: false,
      href: TASK_HREFS.journal,
    },
    {
      key: "reading",
      status: statusOf(readingDone, reading.count),
      count: Math.min(reading.count, READING_TASK_MINUTES),
      total: READING_TASK_MINUTES,
      auto: false,
      href: TASK_HREFS.reading,
    },
    {
      key: "listening",
      status: statusOf(listening.done, listening.count),
      count: listening.count,
      total: null,
      auto: false,
      href: TASK_HREFS.listening,
    },
    {
      key: "speaking",
      status: statusOf(speakingDone, speaking.count),
      // Ekranda dakika: count saniye olarak saklanır.
      count: Math.min(Math.floor(speaking.count / 60), SPEAKING_TASK_SECONDS / 60),
      total: SPEAKING_TASK_SECONDS / 60,
      auto: false,
      href: TASK_HREFS.speaking,
    },
    {
      key: "ap",
      status: statusOf(apDone, ap.count + (ap.practiced ? 1 : 0)),
      count: ap.count,
      total: null,
      auto: false,
      href: TASK_HREFS.ap,
    },
  ];
  if (ctx.german) {
    const german = parseGermanProgress(tasks.german);
    views.push({
      key: "german",
      status: statusOf(germanTaskDone(german, ctx.german), germanCount(german) + (german.practiced ? 1 : 0)),
      count: germanCount(german),
      total: null,
      auto: false,
      href: GERMAN_TASK_HREF,
    });
  }
  // Hata tekrarı yalnızca haftanın iki gününde ve hata defteri boş değilse görünür.
  // Bugün yapıldıysa (ör. tarih değişse de) tamamlanmış hâliyle görünmeye devam eder.
  if (errorReview.done || (ctx.errorReviewDay && ctx.hasErrors)) {
    views.push({
      key: "error_review",
      status: statusOf(errorReview.done, errorReview.count),
      count: errorReview.count,
      total: null,
      auto: false,
      href: TASK_HREFS.error_review,
    });
  }
  return views;
}

export type DayProgress = { done: number; total: number; complete: boolean };

/**
 * Zorunlu görevlerin kaçı bitti; hepsi bittiyse gün tamamdır.
 * O gün görünmeyen görev (ör. Hata tekrarı Pazartesi) zorunlu olsa da sayılmaz, günü engellemez.
 */
export function dayProgress(views: readonly TaskView[], required: readonly TodayTaskKey[]): DayProgress {
  const visible = new Set<TodayTaskKey>(views.map((v) => v.key));
  const req = (required.length > 0 ? required : taskKeys).filter((k) => visible.has(k));
  const done = views.filter((v) => req.includes(v.key) && v.status === "done").length;
  return { done, total: req.length, complete: done === req.length };
}

/** Zorunlu görevler: ayardaki liste + (de_required açıksa) Almanca görevi (DE_SPEC 4, 9). */
export function requiredTodayTasks(settings: Pick<Settings, "required_tasks" | "de_required">): TodayTaskKey[] {
  const base: TodayTaskKey[] = settings.required_tasks.length > 0 ? [...settings.required_tasks] : [...taskKeys];
  return settings.de_required ? [...base, "german"] : base;
}

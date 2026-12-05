import { describe, expect, it } from "vitest";
import { DEFAULT_REQUIRED_TASKS } from "@/lib/settings";
import {
  apTaskDone,
  buildTaskViews,
  dayProgress,
  ERROR_REVIEW_WEEKDAYS,
  parseTasks,
  READING_TASK_MINUTES,
  type TaskContext,
  updateTaskProgress,
} from "./tasks";

const ctx = (dueCount: number): TaskContext => ({
  dueCount,
  settings: { daily_new: 8, min_sentences: 3, review_cap: 150 },
});

const statusOf = (views: ReturnType<typeof buildTaskViews>) =>
  Object.fromEntries(views.map((v) => [v.key, v.status]));

describe("AP görevi (docs/AP_SPEC.md 8)", () => {
  const apView = (ap: { done: boolean; count: number; practiced: boolean }, apDueCount: number) =>
    buildTaskViews({ ap }, { ...ctx(0), apDueCount }).find((v) => v.key === "ap");

  it("pratik bitti ve vadesi gelen AP kartı yoksa tamam", () => {
    expect(apView({ done: false, count: 10, practiced: true }, 0)?.status).toBe("done");
    expect(apTaskDone({ done: false, practiced: true }, 0)).toBe(true);
  });
  it("vadesi gelen AP kartı varsa ya da pratik bitmediyse tamam değil", () => {
    expect(apView({ done: false, count: 10, practiced: true }, 3)?.status).toBe("in_progress");
    expect(apView({ done: false, count: 4, practiced: false }, 0)?.status).toBe("in_progress");
    expect(apView({ done: false, count: 0, practiced: false }, 0)?.status).toBe("pending");
  });
  it("bir kez tamamlanan görev tamam kalır; varsayılan isteğe bağlı", () => {
    expect(apView({ done: true, count: 10, practiced: true }, 5)?.status).toBe("done");
    expect(apView({ done: false, count: 0, practiced: false }, 0)?.href).toBe("/ap");
  });
});

describe("parseTasks", () => {
  it("bozuk ya da boş jsonb'yi boş görev listesine çevirir", () => {
    expect(parseTasks(null)).toEqual({});
    expect(parseTasks("x")).toEqual({});
    expect(parseTasks({ review: { done: true } })).toEqual({ review: { done: true, count: 0 } });
  });
});

describe("buildTaskViews", () => {
  it("boş gün: tekrar kartı varsa hepsi bekliyor, günlük test kilitli", () => {
    const views = buildTaskViews({}, ctx(12));
    expect(statusOf(views)).toEqual({
      review: "pending",
      new_words: "pending",
      daily_test: "locked",
      sentences: "pending",
      journal: "pending",
      reading: "pending",
      listening: "pending",
      speaking: "pending",
      ap: "pending",
    });
    expect(views.find((v) => v.key === "review")?.total).toBe(12);
    expect(views.find((v) => v.key === "new_words")?.total).toBe(8);
  });

  it("vadesi gelen kart yoksa tekrar kendiliğinden tamam", () => {
    const review = buildTaskViews({}, ctx(0)).find((v) => v.key === "review");
    expect(review).toMatchObject({ status: "done", auto: true });
  });

  it("kartlar çalışılıp bitince 'kart yok' değil 'tamamlandı' görünür", () => {
    const review = buildTaskViews({ review: { done: false, count: 12 } }, ctx(0)).find((v) => v.key === "review");
    expect(review).toMatchObject({ status: "done", auto: false, count: 12, total: 12 });
  });

  it("tekrar hedefi review_cap ile sınırlanır", () => {
    const review = buildTaskViews({}, ctx(400)).find((v) => v.key === "review");
    expect(review?.total).toBe(150);
  });

  it("yeni kelimeler bitince günlük test açılır", () => {
    const views = buildTaskViews({ new_words: { done: true, count: 8 } }, ctx(5));
    expect(statusOf(views).daily_test).toBe("pending");
  });

  it("ilerleme varsa devam ediyor, cümle hedefi dolunca tamam", () => {
    const views = buildTaskViews({ review: { done: false, count: 3 }, sentences: { done: false, count: 3 } }, ctx(5));
    expect(statusOf(views).review).toBe("in_progress");
    expect(statusOf(views).sentences).toBe("done");
  });
});

describe("yeni kelimeler sayacı", () => {
  it("plan varsa hedef, planın kelime sayısıdır (ayar gün içinde değişse bile)", () => {
    const tasks = { new_words: { done: false, count: 8, plan: { groups: [[1, 2, 3, 4, 5, 6, 7, 8], [9, 10]], completed: [0] } } };
    const view = buildTaskViews(tasks, ctx(0)).find((v) => v.key === "new_words");
    expect(view).toMatchObject({ count: 8, total: 10, status: "in_progress" });
  });
});

describe("dayProgress", () => {
  const allDone = {
    review: { done: true, count: 10 },
    new_words: { done: true, count: 8 },
    daily_test: { done: true, count: 1 },
    sentences: { done: true, count: 3 },
  };

  it("bütün zorunlu görevler bitince gün tamam", () => {
    const p = dayProgress(buildTaskViews(allDone, ctx(0)), ["review", "new_words", "daily_test", "sentences"]);
    expect(p).toEqual({ done: 4, total: 4, complete: true });
  });

  it("bir zorunlu görev eksikse gün tamam değil", () => {
    const tasks = updateTaskProgress(allDone, "sentences", { done: false, count: 1 });
    const p = dayProgress(buildTaskViews(tasks, ctx(0)), ["review", "new_words", "daily_test", "sentences"]);
    expect(p).toEqual({ done: 3, total: 4, complete: false });
  });

  it("zorunlu olmayan görev günü engellemez", () => {
    const tasks = { review: { done: true, count: 1 }, new_words: { done: true, count: 8 } };
    const p = dayProgress(buildTaskViews(tasks, ctx(0)), ["review", "new_words"]);
    expect(p.complete).toBe(true);
  });

  it("görünmeyen zorunlu görev (Hata tekrarı başka gün) günü engellemez", () => {
    const required = ["review", "new_words", "daily_test", "sentences", "error_review"] as const;
    expect(dayProgress(buildTaskViews(allDone, ctx(0)), required)).toEqual({ done: 4, total: 4, complete: true });
    const wednesday = { ...ctx(0), errorReviewDay: true, hasErrors: true };
    expect(dayProgress(buildTaskViews(allDone, wednesday), required)).toEqual({ done: 4, total: 5, complete: false });
  });

  it("zorunlu günlük yazı 50+ kelimelik yazı kaydedilince tamam", () => {
    const required = ["review", "journal"] as const;
    expect(dayProgress(buildTaskViews({ journal: { done: false, count: 1 } }, ctx(0)), required).complete).toBe(false);
    expect(dayProgress(buildTaskViews({ journal: { done: true, count: 1 } }, ctx(0)), required).complete).toBe(true);
  });
});

describe("hata tekrarı görevi", () => {
  const keys = (c: TaskContext, tasks = {}) => buildTaskViews(tasks, c).map((v) => v.key);

  it("yalnızca hata tekrarı gününde ve hata defteri boş değilse görünür", () => {
    expect(keys({ ...ctx(0), errorReviewDay: true, hasErrors: true })).toContain("error_review");
    expect(keys({ ...ctx(0), errorReviewDay: false, hasErrors: true })).not.toContain("error_review");
    expect(keys({ ...ctx(0), errorReviewDay: true, hasErrors: false })).not.toContain("error_review");
  });

  it("bugün yapıldıysa tamamlanmış görünür", () => {
    const views = buildTaskViews({ error_review: { done: true, count: 1 } }, ctx(0));
    expect(views.find((v) => v.key === "error_review")).toMatchObject({ status: "done", href: "/errors/practice" });
  });

  it("Çarşamba ve Cumartesi", () => {
    expect(ERROR_REVIEW_WEEKDAYS).toEqual([3, 6]);
  });
});

describe("Okuma görevi (SPEC 4, 8.1)", () => {
  const reading = (tasks: Parameters<typeof buildTaskViews>[0]) =>
    buildTaskViews(tasks, ctx(0)).find((v) => v.key === "reading");

  it("her gün görünür; sayaç dakika, hedef 15", () => {
    expect(reading({})).toMatchObject({ status: "pending", count: 0, total: READING_TASK_MINUTES, href: "/library" });
    expect(reading({ reading: { done: false, count: 7 } })).toMatchObject({ status: "in_progress", count: 7 });
  });

  it("15 dakikada tamamlanır; sayaç hedefi aşmaz", () => {
    expect(reading({ reading: { done: false, count: 15 } })?.status).toBe("done");
    expect(reading({ reading: { done: true, count: 40 } })).toMatchObject({ status: "done", count: 15 });
  });

  it("varsayılan isteğe bağlı: zorunlu değilse günü engellemez", () => {
    const views = buildTaskViews({ review: { done: true, count: 0 } }, ctx(0));
    expect(dayProgress(views, ["review"]).complete).toBe(true);
    expect(dayProgress(views, ["review", "reading"]).complete).toBe(false);
  });
});

describe("Dinleme görevi (SPEC 4, 8.2)", () => {
  const listening = (tasks: Parameters<typeof buildTaskViews>[0]) =>
    buildTaskViews(tasks, ctx(0)).find((v) => v.key === "listening");

  it("her gün görünür, /videos'a gider", () => {
    expect(listening({})).toMatchObject({ status: "pending", count: 0, total: null, href: "/videos" });
    expect(listening({ listening: { done: false, count: 1 } })?.status).toBe("in_progress");
    expect(listening({ listening: { done: true, count: 1 } })?.status).toBe("done");
  });

  it("varsayılan isteğe bağlı: zorunlu değilse günü engellemez", () => {
    const views = buildTaskViews({ review: { done: true, count: 0 } }, ctx(0));
    expect(DEFAULT_REQUIRED_TASKS).not.toContain("listening");
    expect(dayProgress(views, ["review"]).complete).toBe(true);
    expect(dayProgress(views, ["review", "listening"]).complete).toBe(false);
  });
});

describe("Konuşma görevi (SPEC 4, 9.2)", () => {
  const speaking = (tasks: Parameters<typeof buildTaskViews>[0]) =>
    buildTaskViews(tasks, ctx(0)).find((v) => v.key === "speaking");

  it("her gün görünür, /ielts/speaking'e gider; sayaç dakika (count saniye saklanır)", () => {
    expect(speaking({})).toMatchObject({ status: "pending", count: 0, total: 2, href: "/ielts/speaking" });
    expect(speaking({ speaking: { done: false, count: 90 } })).toMatchObject({ status: "in_progress", count: 1 });
    expect(speaking({ speaking: { done: false, count: 120 } })?.status).toBe("done");
    expect(speaking({ speaking: { done: false, count: 119 } })?.status).toBe("in_progress");
  });

  it("varsayılan isteğe bağlı", () => {
    expect(DEFAULT_REQUIRED_TASKS).not.toContain("speaking");
    const views = buildTaskViews({ review: { done: true, count: 0 } }, ctx(0));
    expect(dayProgress(views, ["review", "speaking"]).complete).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import {
  errorReviewXp,
  journalXp,
  BADGES,
  buildActivityCalendar,
  CALENDAR_WEEKS,
  type DayRecord,
  dailyTestXp,
  daysUntil,
  decideDailyNew,
  earnedBadges,
  estimateFinishDate,
  estimateMinutes,
  groupQuizXp,
  isSunday,
  levelFromXp,
  percentOf,
  previousWeekStart,
  readingMinuteXp,
  videoXp,
  replayStreak,
  reviewXp,
  sentenceAiBonusXp,
  sentenceXp,
  shouldShowSuggestion,
  type WeekStats,
  XP,
  xpForLevel,
  xpLevel,
} from "./gamification";
import { addDays } from "./time";

// --- yardımcılar -------------------------------------------------------------

const done = (date: string): DayRecord => ({ date, completed: true });
const open = (date: string): DayRecord => ({ date, completed: false });
/** start'tan itibaren n gün arka arkaya tamamlanmış. */
const run = (start: string, n: number): DayRecord[] =>
  Array.from({ length: n }, (_, i) => done(addDays(start, i)));

// --- XP ------------------------------------------------------------------------

describe("XP tablosu", () => {
  it("grup sınavı: kelime başına 10 + doğru başına 3", () => {
    expect(groupQuizXp(8, 6)).toBe(8 * 10 + 6 * 3);
  });
  it("tekrar kartı 2, yazılı doğruysa +3", () => {
    expect(reviewXp(false)).toBe(2);
    expect(reviewXp(true)).toBe(5);
  });
  it("cümle 15", () => {
    expect(sentenceXp()).toBe(15);
    expect(sentenceAiBonusXp(0)).toBe(0);
    expect(sentenceAiBonusXp(3)).toBe(15);
  });
  it("günlük test: doğru başına 3, tam puana +50", () => {
    expect(dailyTestXp(7, 8)).toBe(21);
    expect(dailyTestXp(8, 8)).toBe(8 * 3 + 50);
    expect(dailyTestXp(0, 0)).toBe(0);
  });
});

describe("xpForLevel / levelFromXp", () => {
  it("100 · (n-1)^1.5 eşiklerini verir", () => {
    expect(xpForLevel(1)).toBe(0);
    expect(xpForLevel(2)).toBe(100);
    expect(xpForLevel(3)).toBe(283);
    expect(xpForLevel(4)).toBe(520);
    expect(xpForLevel(5)).toBe(800);
  });

  it("0 XP seviye 1", () => {
    expect(levelFromXp(0)).toMatchObject({ level: 1, levelStartXp: 0, nextLevelXp: 100, progress: 0 });
  });

  it("eşikte bir üst seviyeye geçer", () => {
    expect(levelFromXp(99).level).toBe(1);
    expect(levelFromXp(100).level).toBe(2);
    expect(levelFromXp(282).level).toBe(2);
    expect(levelFromXp(283).level).toBe(3);
  });

  it("ilerlemeyi 0–1 arasında hesaplar", () => {
    const info = levelFromXp(150);
    expect(info.level).toBe(2);
    expect(info.progress).toBeCloseTo((150 - 100) / (283 - 100));
  });

  it("negatif XP'yi 0 sayar", () => {
    expect(levelFromXp(-5).level).toBe(1);
  });
});

// --- Seri ve dondurma ----------------------------------------------------------

describe("replayStreak", () => {
  it("hiç gün yoksa 0", () => {
    expect(replayStreak([], "2026-11-25")).toEqual({
      current: 0,
      longest: 0,
      todayDone: false,
      freezesAvailable: 0,
      frozenDates: [],
      broken: false,
    });
  });

  it("bugün tamamlandıysa bugünden geriye sayar", () => {
    const s = replayStreak(run("2026-11-23", 3), "2026-11-25");
    expect(s).toMatchObject({ current: 3, todayDone: true, longest: 3 });
  });

  it("bugün henüz bitmediyse dünden sayar, seri bozulmaz", () => {
    const s = replayStreak([...run("2026-11-23", 2), open("2026-11-25")], "2026-11-25");
    expect(s).toMatchObject({ current: 2, todayDone: false, broken: false });
  });

  it("hak yokken kaçırılan gün seriyi bitirir", () => {
    const days = [done("2026-11-21"), done("2026-11-22"), done("2026-11-24")];
    const s = replayStreak(days, "2026-11-25");
    expect(s).toMatchObject({ current: 1, longest: 2, frozenDates: [], broken: false });
  });

  it("seri bozulup yeniden başlanmadıysa broken", () => {
    const s = replayStreak(run("2026-11-20", 3), "2026-11-25");
    expect(s).toMatchObject({ current: 0, longest: 3, broken: true });
  });

  it("bozulduktan sonra bugün tamamlanınca seri 1; mesaj dönüş günü görünür, ertesi gün kalkar", () => {
    const back = [...run("2026-11-20", 3), done("2026-11-25")];
    expect(replayStreak(back, "2026-11-25")).toMatchObject({ current: 1, broken: true });
    expect(replayStreak(back, "2026-11-26")).toMatchObject({ current: 1, broken: false });
    expect(replayStreak([...back, done("2026-11-26")], "2026-11-26")).toMatchObject({ current: 2, broken: false });
  });

  it("7. günde 1 hak kazanılır", () => {
    expect(replayStreak(run("2026-11-01", 6), "2026-11-06").freezesAvailable).toBe(0);
    expect(replayStreak(run("2026-11-01", 7), "2026-11-07").freezesAvailable).toBe(1);
  });

  it("8 gün çalış, 1 gün kaçır: hak kullanılır, gün donar, seri 8 kalır", () => {
    // 1–8 Kasım tamam, 9 Kasım kaçırıldı, bugün 10 Kasım (henüz bitmedi).
    const s = replayStreak(run("2026-11-01", 8), "2026-11-10");
    expect(s).toMatchObject({
      current: 8,
      longest: 8,
      freezesAvailable: 0,
      frozenDates: ["2026-11-09"],
      broken: false,
    });
    // Bugün de tamamlanınca seri 9 olur; donmuş gün artırmaz.
    expect(replayStreak([...run("2026-11-01", 8), done("2026-11-10")], "2026-11-10").current).toBe(9);
  });

  it("hak bittikten sonra ikinci kaçırılan gün seriyi bozar", () => {
    // 1–8 tamam, 9 donar, 10 kaçırılır (hak yok) → seri 0.
    const s = replayStreak(run("2026-11-01", 8), "2026-11-11");
    expect(s).toMatchObject({ current: 0, longest: 8, frozenDates: ["2026-11-09"], broken: true });
  });

  it("en fazla 2 hak birikir; iki gün art arda donabilir", () => {
    const days = run("2026-11-01", 21); // 7, 14, 21 → 3 kez kazanılır ama sınır 2
    expect(replayStreak(days, "2026-11-21").freezesAvailable).toBe(2);
    const s = replayStreak(days, "2026-11-24"); // 22 ve 23 kaçırıldı, bugün 24
    expect(s).toMatchObject({ current: 21, freezesAvailable: 0, frozenDates: ["2026-11-22", "2026-11-23"] });
  });

  it("donmuş günden sonra hak kalmadıysa sonraki kaçırma seriyi bozar", () => {
    const days = [...run("2026-11-01", 7), done("2026-11-10")];
    // 8 donar (hak 1→0), 9 bozar; 10 yeni seri.
    const s = replayStreak(days, "2026-11-12");
    expect(s.frozenDates).toEqual(["2026-11-08"]);
    expect(s.current).toBe(0);
  });

  it("ay ve yıl geçişinde kesintisiz sayar", () => {
    expect(replayStreak(run("2026-12-30", 3), "2027-01-01").current).toBe(3);
  });
});

// --- Süre ve hedefler ----------------------------------------------------------

describe("estimateMinutes", () => {
  it("boşlukları toplar, 5 dakikadan uzun araları saymaz", () => {
    const t0 = Date.parse("2026-11-25T10:00:00Z");
    const ts = [t0, t0 + 60_000, t0 + 120_000, t0 + 120_000 + 30 * 60_000, t0 + 120_000 + 31 * 60_000];
    expect(estimateMinutes(ts)).toBe(3);
  });
  it("tek cevap ya da boş liste 0", () => {
    expect(estimateMinutes([])).toBe(0);
    expect(estimateMinutes(["2026-11-25T10:00:00Z"])).toBe(0);
  });
  it("sırasız zamanları sıralar", () => {
    expect(estimateMinutes(["2026-11-25T10:02:00Z", "2026-11-25T10:00:00Z"])).toBe(2);
  });
});

describe("hedef göstergeleri", () => {
  it("percentOf aşağı yuvarlar ve 100'ü geçmez", () => {
    expect(percentOf(702, 2809)).toBe(24);
    expect(percentOf(2809, 2809)).toBe(100);
    expect(percentOf(5, 0)).toBe(0);
  });

  it("son 14 günün hızıyla bitiş tarihi", () => {
    // 14 günde 112 kelime = günde 8; 80 kelime → 10 gün.
    expect(estimateFinishDate(80, 112, 8, "2026-11-25")).toBe("2026-12-05");
  });

  it("son 14 günde kelime yoksa günlük ayarı kullanır", () => {
    expect(estimateFinishDate(17, 0, 4, "2026-11-25")).toBe("2026-11-30");
  });

  it("kelime kalmadıysa null", () => {
    expect(estimateFinishDate(0, 50, 8, "2026-11-25")).toBeNull();
  });

  it("IELTS'e kalan gün, geçmişse 0", () => {
    expect(daysUntil("2026-11-25", "2026-12-25")).toBe(30);
    expect(daysUntil("2026-11-25", "2026-11-01")).toBe(0);
  });
});

// --- Takvim --------------------------------------------------------------------

describe("buildActivityCalendar", () => {
  it("53 hafta × 7 gün; son sütun bugünün haftası, gelecek günler boş", () => {
    // 2026-11-25 Çarşamba.
    const weeks = buildActivityCalendar([], "2026-11-25");
    expect(weeks).toHaveLength(CALENDAR_WEEKS);
    expect(weeks.every((w) => w.length === 7)).toBe(true);
    const last = weeks[CALENDAR_WEEKS - 1];
    expect(last[0]?.date).toBe("2026-11-23");
    expect(last[2]?.date).toBe("2026-11-25");
    expect(last.slice(3)).toEqual([null, null, null, null]);
    expect(weeks[0][0]?.date).toBe(addDays("2026-11-23", -7 * 52));
  });

  it("XP'ye göre renk seviyesi, donmuş gün işaretli", () => {
    const weeks = buildActivityCalendar(
      [
        { date: "2026-11-23", xp: 120, frozen: false },
        { date: "2026-11-24", xp: 0, frozen: true },
      ],
      "2026-11-25",
    );
    const last = weeks[CALENDAR_WEEKS - 1];
    expect(last[0]).toMatchObject({ xp: 120, level: 3, frozen: false });
    expect(last[1]).toMatchObject({ xp: 0, level: 0, frozen: true });
    expect(last[2]).toMatchObject({ xp: 0, level: 0, frozen: false });
  });

  it("xpLevel eşikleri", () => {
    expect([0, 1, 49, 50, 99, 100, 199, 200].map(xpLevel)).toEqual([0, 1, 1, 2, 2, 3, 3, 4]);
  });
});

// --- Rozetler ------------------------------------------------------------------

describe("earnedBadges", () => {
  const none = { longestStreak: 0, learnedWords: 0, ngslPercent: 0, perfectDailyTest: false, sentences: 0, finishedBook: false, ieltsAttempts: 0 };

  it("başlangıçta rozet yok", () => {
    expect(earnedBadges(none)).toEqual([]);
  });

  it("eşiklerde kazanılır", () => {
    expect(
      earnedBadges({ ...none, longestStreak: 7, learnedWords: 500, ngslPercent: 25, perfectDailyTest: true, sentences: 50, finishedBook: true, ieltsAttempts: 1 }),
    ).toEqual([
      "streak_1",
      "streak_7",
      "words_100",
      "words_500",
      "ngsl_25",
      "perfect_daily_test",
      "sentences_50",
      "first_book",
      "first_ielts",
    ]);
  });

  it("İlk IELTS denemesi: Writing ya da Speaking denemesi kaydı (geriye dönük sayım)", () => {
    expect(earnedBadges({ ...none, ieltsAttempts: 0 })).not.toContain("first_ielts");
    expect(earnedBadges({ ...none, ieltsAttempts: 3 })).toContain("first_ielts");
  });

  it("eşiğin bir altında kazanılmaz", () => {
    expect(earnedBadges({ ...none, longestStreak: 6, learnedWords: 99, ngslPercent: 24, sentences: 49 })).toEqual([
      "streak_1",
    ]);
  });

  it("SPEC 6'daki bütün rozetler tanımlı ve anahtarlar tekil", () => {
    const keys = BADGES.map((b) => b.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toHaveLength(17);
  });
});

describe("readingMinuteXp (SPEC 6, 8.1)", () => {
  it("günün ilk 60 dakikası 1'er XP, sonrası 0", () => {
    expect(readingMinuteXp(1)).toBe(1);
    expect(readingMinuteXp(60)).toBe(1);
    expect(readingMinuteXp(61)).toBe(0);
    expect(readingMinuteXp(0)).toBe(0);
  });

  it("bir günde en fazla 60 XP", () => {
    let total = 0;
    for (let m = 1; m <= 120; m++) total += readingMinuteXp(m);
    expect(total).toBe(XP.readingDailyCap);
  });
});

// --- Uyarlamalı günlük kelime sayısı -------------------------------------------

describe("decideDailyNew", () => {
  const good: WeekStats = { completedDays: 7, dailyTestAvg: 90, reviewAccuracy: 90, reviews: 7 * 50 };

  it("bütün artırma koşulları sağlanınca +4", () => {
    const d = decideDailyNew(good, 8);
    expect(d).toMatchObject({ action: "increase", current: 8, next: 12 });
    expect(d.reasons.map((r) => r.kind)).toEqual(["completedDays", "testHigh", "accuracyHigh", "reviewsLight"]);
  });

  it("artırma 24'ü geçmez", () => {
    expect(decideDailyNew(good, 24)).toMatchObject({ action: "keep", next: 24 });
    expect(decideDailyNew(good, 22).next).toBe(24);
  });

  it("artırma sınırları: 6 gün yeter, 5 yetmez; %85 yeter; ort. 80 tekrar yetmez", () => {
    expect(decideDailyNew({ ...good, completedDays: 6 }, 8).action).toBe("increase");
    expect(decideDailyNew({ ...good, completedDays: 5 }, 8).action).toBe("keep");
    expect(decideDailyNew({ ...good, dailyTestAvg: 85, reviewAccuracy: 85 }, 8).action).toBe("increase");
    expect(decideDailyNew({ ...good, dailyTestAvg: 84.9 }, 8).action).toBe("keep");
    expect(decideDailyNew({ ...good, reviews: 7 * 80 }, 8).action).toBe("keep");
  });

  it("verisi olmayan koşul artırmaz", () => {
    expect(decideDailyNew({ ...good, dailyTestAvg: null }, 8).action).toBe("keep");
    expect(decideDailyNew({ ...good, reviewAccuracy: null }, 8).action).toBe("keep");
  });

  it("test ortalaması %70'in altında → −4", () => {
    const d = decideDailyNew({ ...good, dailyTestAvg: 69 }, 12);
    expect(d).toMatchObject({ action: "decrease", next: 8, reasons: [{ kind: "testLow", value: 69 }] });
    expect(decideDailyNew({ ...good, dailyTestAvg: 70 }, 12).action).not.toBe("decrease");
  });

  it("tekrar doğruluğu %75'in altında → −4", () => {
    expect(decideDailyNew({ ...good, reviewAccuracy: 74 }, 12)).toMatchObject({
      action: "decrease",
      reasons: [{ kind: "accuracyLow", value: 74 }],
    });
  });

  it("günlük ortalama tekrar 120'nin üstünde → −4", () => {
    expect(decideDailyNew({ ...good, reviews: 7 * 121 }, 12)).toMatchObject({
      action: "decrease",
      reasons: [{ kind: "reviewsHeavy", value: 121 }],
    });
    expect(decideDailyNew({ ...good, reviews: 7 * 120 }, 12).action).not.toBe("decrease");
  });

  it("3 gün kaçırılırsa → −4 (veri olmasa da)", () => {
    const d = decideDailyNew({ completedDays: 4, dailyTestAvg: null, reviewAccuracy: null, reviews: 0 }, 8);
    expect(d).toMatchObject({ action: "decrease", next: 4, reasons: [{ kind: "missedDays", value: 3 }] });
    expect(decideDailyNew({ completedDays: 5, dailyTestAvg: null, reviewAccuracy: null, reviews: 0 }, 8).action).toBe(
      "keep",
    );
  });

  it("azaltma 4'ün altına inmez", () => {
    expect(decideDailyNew({ ...good, dailyTestAvg: 10 }, 4)).toMatchObject({ action: "keep", next: 4 });
  });

  it("birden çok azaltma gerekçesi birlikte listelenir", () => {
    const d = decideDailyNew({ completedDays: 2, dailyTestAvg: 50, reviewAccuracy: 60, reviews: 7 * 130 }, 16);
    expect(d.reasons.map((r) => r.kind)).toEqual(["testLow", "accuracyLow", "reviewsHeavy", "missedDays"]);
    expect(d.next).toBe(12);
  });

  it("ara değerlerde değişmez", () => {
    expect(decideDailyNew({ completedDays: 6, dailyTestAvg: 80, reviewAccuracy: 80, reviews: 400 }, 8)).toEqual({
      action: "keep",
      current: 8,
      next: 8,
      reasons: [],
    });
  });
});

describe("haftalık tarihler ve öneri kartı", () => {
  it("Pazar ve önceki haftanın Pazartesi'si", () => {
    expect(isSunday("2026-11-29")).toBe(true);
    expect(isSunday("2026-11-30")).toBe(false);
    expect(previousWeekStart("2026-11-30")).toBe("2026-11-23");
    expect(previousWeekStart("2026-12-03")).toBe("2026-11-23");
  });

  const decrease = decideDailyNew({ completedDays: 3, dailyTestAvg: null, reviewAccuracy: null, reviews: 0 }, 8);
  const keep = decideDailyNew({ completedDays: 7, dailyTestAvg: null, reviewAccuracy: null, reviews: 0 }, 8);

  it("değişiklik varsa ve bu hafta karar verilmediyse gösterilir (Pazartesi ve hafta içi)", () => {
    expect(shouldShowSuggestion(decrease, "2026-11-30", null, "2026-11-01")).toBe(true);
    expect(shouldShowSuggestion(decrease, "2026-12-03", "2026-11-23", "2026-11-01")).toBe(true);
  });

  it("bu hafta karar verildiyse gösterilmez", () => {
    expect(shouldShowSuggestion(decrease, "2026-12-02", "2026-11-30", "2026-11-01")).toBe(false);
  });

  it("değişiklik yoksa gösterilmez", () => {
    expect(shouldShowSuggestion(keep, "2026-11-30", null, "2026-11-01")).toBe(false);
  });

  it("uygulama biten haftanın ortasında başladıysa gösterilmez", () => {
    expect(shouldShowSuggestion(decrease, "2026-11-30", null, "2026-11-25")).toBe(false);
    expect(shouldShowSuggestion(decrease, "2026-11-30", null, "2026-11-23")).toBe(true);
    expect(shouldShowSuggestion(decrease, "2026-11-30", null, null)).toBe(false);
  });
});

describe("Aşama 2 XP (SPEC 6, 7.3, 7.4)", () => {
  it("günlük yazı 30 XP, günde bir kez", () => {
    expect(journalXp(true)).toBe(30);
    expect(journalXp(false)).toBe(0);
  });

  it("hata tekrarı: doğru başına 3, ilk bitirişte +20 (en çok 44)", () => {
    expect(errorReviewXp(8, true)).toBe(44);
    expect(errorReviewXp(5, true)).toBe(35);
    expect(errorReviewXp(5, false)).toBe(15);
    expect(errorReviewXp(-1, false)).toBe(0);
  });
});

describe("videoXp (SPEC 6, 8.2)", () => {
  it("Dinleme görevi ilk kez tamamlanınca 20, sonra 0", () => {
    expect(XP.video).toBe(20);
    expect(videoXp(true)).toBe(20);
    expect(videoXp(false)).toBe(0);
  });
});

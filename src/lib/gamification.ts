import { addDays, diffDays, type IsoDate, isoWeekday, weekStart } from "@/lib/time";

// Motivasyon sistemi (SPEC 5.9, 6): XP, seviye, seri ve dondurma, aktivite takvimi, rozetler,
// hedef göstergeleri ve uyarlamalı günlük kelime sayısı kararı. Saf fonksiyonlar; veritabanına dokunmaz.

// ---------------------------------------------------------------------------
// XP
// ---------------------------------------------------------------------------

export const XP = {
  newWord: 10,
  reviewCard: 2,
  correctAnswer: 3,
  sentence: 15,
  /** Yapay zekâ cümleyi doğru bulursa (SPEC 6, 7.2) */
  sentenceAiBonus: 5,
  perfectDailyTest: 50,
  dayComplete: 50,
  /** Günlük yazı: 50+ kelime, günde bir kez (SPEC 6, 7.3) */
  journal: 30,
  /** Hata tekrarı: doğru cevap başına (SPEC 7.4) */
  errorReviewCorrect: 3,
  /** Hata tekrarı: alıştırmayı bitirme, günde bir kez (SPEC 7.4) */
  errorReviewFinish: 20,
  /** Okuma: okunan dakika başına (SPEC 6, 8.1) */
  readingMinute: 1,
  /** Okuma XP'sinin günlük üst sınırı (SPEC 6) */
  readingDailyCap: 60,
  /** Video: "Ne öğrendin?" kaydı, günde bir kez (SPEC 6, 8.2) */
  video: 20,
  /** Konuşma: günde toplam 2 dk, günde bir kez (SPEC 6, 9.2) */
  speaking: 30,
  /** AP (docs/AP_SPEC.md 8): ilk cevabı doğru soru, cevaplanan kart (günde ilk kez), görev bitişi (bir kez) */
  apCorrect: 3,
  apCard: 2,
  apTaskFinish: 20,
} as const;

/** Bugünün n'inci okuma dakikası XP verir mi: ilk 60 dakika 1'er XP, sonrası 0. */
export function readingMinuteXp(minutesTodayAfter: number): number {
  return minutesTodayAfter >= 1 && minutesTodayAfter <= XP.readingDailyCap ? XP.readingMinute : 0;
}

/** "İlk kitap" rozeti için kitabın bitmiş sayıldığı oran (SPEC 6, 8.1). */
export const BOOK_FINISHED_FRACTION = 0.98;

/** Video XP'si: yalnızca Dinleme görevi bugün ilk kez tamamlandığında (SPEC 6, 8.2). */
export function videoXp(firstToday: boolean): number {
  return firstToday ? XP.video : 0;
}

/** Konuşma XP'si: yalnızca Konuşma görevi bugün ilk kez tamamlandığında (SPEC 6, 9.2). */
export function speakingXp(firstToday: boolean): number {
  return firstToday ? XP.speaking : 0;
}

/** Günlük yazı XP'si: yalnızca görev bugün ilk kez tamamlandığında. */
export function journalXp(firstToday: boolean): number {
  return firstToday ? XP.journal : 0;
}

/** Hata tekrarı: doğru başına 3; bitirme +20 yalnızca bugünün ilk alıştırmasında. */
export function errorReviewXp(correct: number, firstToday: boolean): number {
  return Math.max(0, Math.floor(correct)) * XP.errorReviewCorrect + (firstToday ? XP.errorReviewFinish : 0);
}

/** Grup sınavı: gruptaki her kelime için 10 (öğrenme) + her doğru cevap için 3. */
export function groupQuizXp(groupSize: number, correct: number): number {
  return groupSize * XP.newWord + correct * XP.correctAnswer;
}

/** Tekrar kartı 2 XP; yazılı tekrar doğru (ya da neredeyse) cevaplandıysa +3. */
export function reviewXp(typedCorrect: boolean): number {
  return XP.reviewCard + (typedCorrect ? XP.correctAnswer : 0);
}

/** Her kaydedilen cümle XP verir; zorunlu sayıdan fazlası da (ek XP). */
export function sentenceXp(): number {
  return XP.sentence;
}

/** Yapay zekânın doğru bulduğu her cümle için +5 (Aşama 2). */
export function sentenceAiBonusXp(okCount: number): number {
  return Math.max(0, Math.floor(okCount)) * XP.sentenceAiBonus;
}

/** Günlük test: doğru cevap başına 3, tam puana +50. */
export function dailyTestXp(correct: number, total: number): number {
  const perfect = total > 0 && correct === total ? XP.perfectDailyTest : 0;
  return correct * XP.correctAnswer + perfect;
}

// ---------------------------------------------------------------------------
// Seviye: seviye n'ye ulaşmak için toplam XP ≥ 100 · (n−1)^1.5
// (seviye 2 → 100, seviye 3 → 283, seviye 4 → 520, seviye 5 → 800 XP)
// ---------------------------------------------------------------------------

/** Seviye n'ye ulaşmak için gereken toplam XP (seviye 1 = 0). */
export function xpForLevel(level: number): number {
  if (level <= 1) return 0;
  return Math.round(100 * (level - 1) ** 1.5);
}

export type LevelInfo = {
  level: number;
  /** Bu seviyenin başladığı toplam XP */
  levelStartXp: number;
  /** Sonraki seviyenin başladığı toplam XP */
  nextLevelXp: number;
  /** 0–1 arası, sonraki seviyeye ilerleme */
  progress: number;
};

export function levelFromXp(totalXp: number): LevelInfo {
  const xp = Math.max(0, Math.floor(totalXp));
  let level = 1;
  while (xpForLevel(level + 1) <= xp) level++;
  const levelStartXp = xpForLevel(level);
  const nextLevelXp = xpForLevel(level + 1);
  return {
    level,
    levelStartXp,
    nextLevelXp,
    progress: (xp - levelStartXp) / (nextLevelXp - levelStartXp),
  };
}

// ---------------------------------------------------------------------------
// Seri ve dondurma hakları
// ---------------------------------------------------------------------------

export const FREEZE_EVERY_DAYS = 7;
export const MAX_FREEZES = 2;

export type DayRecord = { date: IsoDate; completed: boolean };

export type StreakState = {
  /** Mevcut seri. Bugün henüz bitmediyse dünden sayılır, böylece gün içinde "seri 0" görünmez. */
  current: number;
  /** Bugüne kadarki en uzun seri */
  longest: number;
  todayDone: boolean;
  /** Kullanılabilir dondurma hakkı (0–2) */
  freezesAvailable: number;
  /** Hak kullanılarak donmuş günler (artan sırada) */
  frozenDates: IsoDate[];
  /**
   * Seri bir kaçırılan günle bozuldu ve dönüş günündeyiz: o günden beri hiç gün tamamlanmadı
   * ya da yalnızca bugün tamamlandı (cesaretlendirici mesaj için).
   */
  broken: boolean;
};

/**
 * Seri ve hakları gün geçmişinden baştan hesaplar (SPEC 6). İlk kayıttan düne kadar her gün:
 * tamamlandıysa seri +1 ve seri 7'nin katına ulaştıysa +1 hak (en fazla 2);
 * kaçırıldıysa seri > 0 ve hak varsa gün donar (seri aynı kalır, hak −1), yoksa seri 0 olur.
 * Bugün tamamlandıysa seriye eklenir; henüz bitmediyse kaçırılmış sayılmaz.
 */
export function replayStreak(days: readonly DayRecord[], today: IsoDate): StreakState {
  const completed = new Set(days.filter((d) => d.completed).map((d) => d.date));
  const todayDone = completed.has(today);
  const first = days.reduce<IsoDate | null>((min, d) => (min === null || d.date < min ? d.date : min), null);

  let streak = 0;
  let longest = 0;
  let freezes = 0;
  let broken = false;
  const frozenDates: IsoDate[] = [];

  const complete = (isToday: boolean) => {
    streak++;
    longest = Math.max(longest, streak);
    // Bugün yeniden başlandıysa mesaj bugün görünmeye devam eder ("yeniden başladın").
    if (!isToday) broken = false;
    if (streak % FREEZE_EVERY_DAYS === 0) freezes = Math.min(MAX_FREEZES, freezes + 1);
  };

  if (first !== null && first < today) {
    for (let d = first; d < today; d = addDays(d, 1)) {
      if (completed.has(d)) complete(false);
      else if (streak > 0 && freezes > 0) {
        frozenDates.push(d);
        freezes--;
      } else if (streak > 0) {
        streak = 0;
        broken = true;
      }
    }
  }
  if (todayDone) complete(true);

  return { current: streak, longest, todayDone, freezesAvailable: freezes, frozenDates, broken };
}

// ---------------------------------------------------------------------------
// Süre tahmini
// ---------------------------------------------------------------------------

/** Bu süreden uzun aralar çalışma süresine sayılmaz. */
export const MAX_ANSWER_GAP_MS = 5 * 60 * 1000;

/** Cevap zaman damgaları arasındaki boşlukların toplamı (5 dk'dan uzun aralar hariç), dakika. */
export function estimateMinutes(timestamps: readonly (string | number | Date)[]): number {
  const ms = timestamps.map((t) => new Date(t).getTime()).filter(Number.isFinite).sort((a, b) => a - b);
  let total = 0;
  for (let i = 1; i < ms.length; i++) {
    const gap = ms[i] - ms[i - 1];
    if (gap <= MAX_ANSWER_GAP_MS) total += gap;
  }
  return Math.round(total / 60_000);
}

// ---------------------------------------------------------------------------
// Hedef göstergeleri
// ---------------------------------------------------------------------------

export const NGSL_PACE_WINDOW_DAYS = 14;

/** Yüzde (aşağı yuvarlanmış, 0–100). */
export function percentOf(done: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(100, Math.floor((done * 100) / total));
}

/**
 * Mevcut hızla tahmini NGSL bitiş tarihi. Hız: son 14 günde tanıtılan kelimelerin günlük ortalaması;
 * o dönemde hiç kelime yoksa günlük yeni kelime ayarı. Hiç kelime kalmadıysa null.
 */
export function estimateFinishDate(
  remaining: number,
  introducedLastWindow: number,
  dailyNew: number,
  today: IsoDate,
): IsoDate | null {
  if (remaining <= 0) return null;
  const pace = introducedLastWindow > 0 ? introducedLastWindow / NGSL_PACE_WINDOW_DAYS : dailyNew;
  if (pace <= 0) return null;
  return addDays(today, Math.ceil(remaining / pace));
}

/** Hedef tarihe kalan gün (geçtiyse 0). */
export function daysUntil(today: IsoDate, target: IsoDate): number {
  return Math.max(0, diffDays(today, target));
}

// ---------------------------------------------------------------------------
// Aktivite takvimi (GitHub tarzı, son 12 ay)
// ---------------------------------------------------------------------------

export const CALENDAR_WEEKS = 53;

export type CalendarCell = {
  date: IsoDate;
  xp: number;
  frozen: boolean;
  /** Renk koyuluğu: 0 = çalışma yok, 1–4 = XP arttıkça koyu */
  level: 0 | 1 | 2 | 3 | 4;
};

export function xpLevel(xp: number): CalendarCell["level"] {
  if (xp >= 200) return 4;
  if (xp >= 100) return 3;
  if (xp >= 50) return 2;
  if (xp > 0) return 1;
  return 0;
}

/**
 * 53 haftalık ızgara: her sütun Pazartesi–Pazar bir hafta, son sütun bugünün haftası.
 * Bugünden sonraki günler null.
 */
export function buildActivityCalendar(
  days: readonly { date: IsoDate; xp: number; frozen: boolean }[],
  today: IsoDate,
): (CalendarCell | null)[][] {
  const byDate = new Map(days.map((d) => [d.date, d]));
  const start = addDays(weekStart(today), -7 * (CALENDAR_WEEKS - 1));
  const weeks: (CalendarCell | null)[][] = [];
  for (let w = 0; w < CALENDAR_WEEKS; w++) {
    const week: (CalendarCell | null)[] = [];
    for (let i = 0; i < 7; i++) {
      const date = addDays(start, w * 7 + i);
      if (date > today) {
        week.push(null);
        continue;
      }
      const day = byDate.get(date);
      const xp = day?.xp ?? 0;
      week.push({ date, xp, frozen: day?.frozen ?? false, level: xpLevel(xp) });
    }
    weeks.push(week);
  }
  return weeks;
}

// ---------------------------------------------------------------------------
// Rozetler
// ---------------------------------------------------------------------------

export type BadgeStats = {
  longestStreak: number;
  /** Çalışılıp öğrenilen kelimeler (learning/review) */
  learnedWords: number;
  /** NGSL ilerleme yüzdesi (çalışılan + seviye tespitinde bilinen) */
  ngslPercent: number;
  perfectDailyTest: boolean;
  sentences: number;
  /** Bir kitabın %98'ine ulaşıldı mı (SPEC 8.1) */
  finishedBook: boolean;
  /** Kaydedilmiş Writing ya da Speaking (Part 1/2/3) denemesi sayısı (SPEC 6, 9.2) */
  ieltsAttempts: number;
};

export type BadgeGroup = "streak" | "words" | "ngsl" | "other";

export type BadgeDef = {
  key: string;
  group: BadgeGroup;
  /** Rozetin eşiği (gün, kelime, yüzde ya da adet) */
  target: number;
  earned: (s: BadgeStats) => boolean;
};

const streakBadge = (n: number): BadgeDef => ({
  key: `streak_${n}`,
  group: "streak",
  target: n,
  earned: (s) => s.longestStreak >= n,
});
const wordsBadge = (n: number): BadgeDef => ({
  key: `words_${n}`,
  group: "words",
  target: n,
  earned: (s) => s.learnedWords >= n,
});
const ngslBadge = (n: number): BadgeDef => ({
  key: `ngsl_${n}`,
  group: "ngsl",
  target: n,
  earned: (s) => s.ngslPercent >= n,
});

export const BADGES: readonly BadgeDef[] = [
  streakBadge(1),
  streakBadge(7),
  streakBadge(30),
  streakBadge(100),
  streakBadge(365),
  wordsBadge(100),
  wordsBadge(500),
  wordsBadge(1000),
  wordsBadge(2809),
  ngslBadge(25),
  ngslBadge(50),
  ngslBadge(75),
  ngslBadge(100),
  { key: "perfect_daily_test", group: "other", target: 1, earned: (s) => s.perfectDailyTest },
  { key: "sentences_50", group: "other", target: 50, earned: (s) => s.sentences >= 50 },
  { key: "first_book", group: "other", target: 1, earned: (s) => s.finishedBook },
  { key: "first_ielts", group: "other", target: 1, earned: (s) => s.ieltsAttempts >= 1 },
];

/** İstatistiklere göre kazanılmış rozet anahtarları (BADGES sırasıyla). */
export function earnedBadges(stats: BadgeStats): string[] {
  return BADGES.filter((b) => b.earned(stats)).map((b) => b.key);
}

// ---------------------------------------------------------------------------
// Haftalık rapor ve uyarlamalı günlük kelime sayısı (SPEC 5.9)
// ---------------------------------------------------------------------------

export const DAILY_NEW_STEP = 4;
export const DAILY_NEW_MIN = 4;
export const DAILY_NEW_MAX = 24;

export function isSunday(date: IsoDate): boolean {
  return isoWeekday(date) === 7;
}

/** Biten haftanın (bir önceki Pazartesi–Pazar) Pazartesi'si. */
export function previousWeekStart(date: IsoDate): IsoDate {
  return addDays(weekStart(date), -7);
}

export type WeekStats = {
  /** Tamamlanan gün sayısı (0–7) */
  completedDays: number;
  /** Günlük test ortalaması (0–100); test yoksa null */
  dailyTestAvg: number | null;
  /** Tekrar doğruluğu (0–100); tekrar yoksa null */
  reviewAccuracy: number | null;
  /** Haftadaki toplam tekrar cevabı */
  reviews: number;
};

export type DecisionReason =
  | { kind: "completedDays"; value: number }
  | { kind: "missedDays"; value: number }
  | { kind: "testHigh" | "testLow"; value: number }
  | { kind: "accuracyHigh" | "accuracyLow"; value: number }
  | { kind: "reviewsLight" | "reviewsHeavy"; value: number };

export type DailyNewDecision = {
  action: "increase" | "decrease" | "keep";
  current: number;
  next: number;
  reasons: DecisionReason[];
};

/**
 * SPEC 5.9: Azalt (−4, en az 4) → test ort. < %70, tekrar doğruluğu < %75, günlük ort. tekrar > 120
 * ya da 3+ gün kaçırıldı. Artır (+4, en fazla 24) → en az 6 gün tamam, test ort. ≥ %85,
 * doğruluk ≥ %85 ve günlük ort. tekrar < 80. Verisi olmayan koşul tetiklenmez. Aksi halde değişmez.
 */
export function decideDailyNew(stats: WeekStats, current: number): DailyNewDecision {
  const avgReviews = Math.round(stats.reviews / 7);
  const missed = 7 - stats.completedDays;

  const down: DecisionReason[] = [];
  if (stats.dailyTestAvg !== null && stats.dailyTestAvg < 70)
    down.push({ kind: "testLow", value: Math.round(stats.dailyTestAvg) });
  if (stats.reviewAccuracy !== null && stats.reviewAccuracy < 75)
    down.push({ kind: "accuracyLow", value: Math.round(stats.reviewAccuracy) });
  if (stats.reviews / 7 > 120) down.push({ kind: "reviewsHeavy", value: avgReviews });
  if (missed >= 3) down.push({ kind: "missedDays", value: missed });

  if (down.length > 0) {
    const next = Math.max(DAILY_NEW_MIN, current - DAILY_NEW_STEP);
    return { action: next < current ? "decrease" : "keep", current, next, reasons: down };
  }

  const up =
    stats.completedDays >= 6 &&
    stats.dailyTestAvg !== null &&
    stats.dailyTestAvg >= 85 &&
    stats.reviewAccuracy !== null &&
    stats.reviewAccuracy >= 85 &&
    stats.reviews / 7 < 80;
  if (up && stats.dailyTestAvg !== null && stats.reviewAccuracy !== null) {
    const next = Math.min(DAILY_NEW_MAX, current + DAILY_NEW_STEP);
    return {
      action: next > current ? "increase" : "keep",
      current,
      next,
      reasons: [
        { kind: "completedDays", value: stats.completedDays },
        { kind: "testHigh", value: Math.round(stats.dailyTestAvg) },
        { kind: "accuracyHigh", value: Math.round(stats.reviewAccuracy) },
        { kind: "reviewsLight", value: avgReviews },
      ],
    };
  }
  return { action: "keep", current, next: current, reasons: [] };
}

/**
 * Öneri kartı gösterilsin mi? Biten haftanın kararı sayıyı değiştiriyorsa ve bu hafta için
 * henüz karar verilmediyse (Pazartesi açılmadıysa hafta içindeki ilk açılışta da çıkar).
 * Uygulama biten haftadan önce kullanılmaya başlanmadıysa (ilk kayıt hafta başından sonra) öneri olmaz:
 * henüz hiç çalışılmamış günler "kaçırılmış" sayılmasın.
 */
export function shouldShowSuggestion(
  decision: DailyNewDecision,
  today: IsoDate,
  decidedWeek: IsoDate | null,
  firstStudyDate: IsoDate | null,
): boolean {
  if (firstStudyDate === null || firstStudyDate > previousWeekStart(today)) return false;
  return decision.next !== decision.current && decidedWeek !== weekStart(today);
}

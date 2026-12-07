import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  type BadgeStats,
  type DailyNewDecision,
  decideDailyNew,
  earnedBadges,
  estimateMinutes,
  NGSL_PACE_WINDOW_DAYS,
  percentOf,
  previousWeekStart,
  shouldShowSuggestion,
  type WeekStats,
} from "@/lib/gamification";
import { BADGE_IELTS_KINDS } from "@/lib/ielts/tasks";
import type { StudyLang } from "@/lib/lang";
import type { Database } from "@/lib/supabase/database.types";
import { addDays, endOfStudyDay, type IsoDate, startOfStudyDay } from "@/lib/time";

// Motivasyon sisteminin veritabanı tarafı (SPEC 5.9, 6): istatistikler, rozetler, gün özeti, haftalık rapor.
// Hesaplar src/lib/gamification.ts'deki saf fonksiyonlarla yapılır.

type Db = SupabaseClient<Database>;

function fail(what: string, message: string): never {
  throw new Error(`${what}: ${message}`);
}

/** Bir çalışma gününün (ya da gün aralığının) cevap kayıtları için zaman aralığı. */
function range(from: IsoDate, toInclusive: IsoDate): { gte: string; lt: string } {
  return { gte: startOfStudyDay(from).toISOString(), lt: endOfStudyDay(toInclusive).toISOString() };
}

// ---------------------------------------------------------------------------
// Kelime ve rozet istatistikleri
// ---------------------------------------------------------------------------

export type WordStats = {
  /** Çalışılıp öğrenilen kelimeler (learning/review), bütün kaynaklar */
  learnedWords: number;
  /** NGSL kelimelerinden çalışılan + seviye tespitinde bilinen */
  ngslDone: number;
  /** NGSL'deki kelime sayısı (işlev kelimeleri hariç) */
  ngslTotal: number;
  ngslPercent: number;
  sentences: number;
  perfectDailyTest: boolean;
  /** Bir kitabın %98'ine ulaşıldı mı (SPEC 8.1) */
  finishedBook: boolean;
  /** Writing ya da Speaking (Part 1/2/3) denemesi sayısı ("İlk IELTS denemesi", SPEC 6) */
  ieltsAttempts: number;
  /** Son 14 günde tanıtılan kelime sayısı (NGSL bitiş tahmini için) */
  introducedRecently: number;
};

export async function loadWordStats(supabase: Db, userId: string, today: IsoDate): Promise<WordStats> {
  const [learned, ngslDone, ngslTotal, sentences, perfect, recent, finished, ielts] = await Promise.all([
    supabase
      .from("user_words")
      .select("id", { count: "exact", head: true })
      .eq("lang", "en")
      .eq("user_id", userId)
      .in("status", ["learning", "review"]),
    supabase
      .from("user_words")
      .select("id, words!inner(source, is_function_word)", { count: "exact", head: true })
      .eq("lang", "en")
      .eq("user_id", userId)
      .in("status", ["learning", "review", "known"])
      .eq("words.source", "ngsl")
      .eq("words.is_function_word", false),
    supabase
      .from("words")
      .select("id", { count: "exact", head: true })
      .eq("lang", "en")
      .eq("source", "ngsl")
      .eq("is_function_word", false),
    supabase.from("sentences").select("id", { count: "exact", head: true }).eq("user_id", userId),
    supabase
      .from("study_days")
      .select("study_date", { count: "exact", head: true })
      .eq("user_id", userId)
      .gte("daily_test_score", 100),
    supabase
      .from("user_words")
      .select("id", { count: "exact", head: true })
      .eq("lang", "en")
      .eq("user_id", userId)
      .in("status", ["learning", "review"])
      .gt("introduced_on", addDays(today, -NGSL_PACE_WINDOW_DAYS))
      .lte("introduced_on", today),
    supabase
      .from("books")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .not("finished_at", "is", null),
    supabase
      .from("ielts_attempts")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .in("kind", [...BADGE_IELTS_KINDS]),
  ]);
  for (const r of [learned, ngslDone, ngslTotal, sentences, perfect, recent, finished, ielts]) {
    if (r.error) fail("İstatistikler okunamadı", r.error.message);
  }
  const done = ngslDone.count ?? 0;
  const total = ngslTotal.count ?? 0;
  return {
    learnedWords: learned.count ?? 0,
    ngslDone: done,
    ngslTotal: total,
    ngslPercent: percentOf(done, total),
    sentences: sentences.count ?? 0,
    perfectDailyTest: (perfect.count ?? 0) > 0,
    introducedRecently: recent.count ?? 0,
    finishedBook: (finished.count ?? 0) > 0,
    ieltsAttempts: ielts.count ?? 0,
  };
}

export type EarnedBadge = { key: string; earnedAt: string };

export async function loadBadges(supabase: Db, userId: string): Promise<EarnedBadge[]> {
  const { data, error } = await supabase
    .from("badges")
    .select("badge_key, earned_at")
    .eq("user_id", userId)
    .order("earned_at", { ascending: true });
  if (error) fail("Rozetler okunamadı", error.message);
  return data.map((b) => ({ key: b.badge_key, earnedAt: b.earned_at }));
}

/**
 * Kazanılmış ama henüz kaydedilmemiş rozetleri ekler; yeni eklenen anahtarları döner.
 * Kazanma zamanı uygulamanın saatidir (geliştirici aracıyla simüle edilen günde de doğru gün görünsün).
 */
export async function syncBadges(
  supabase: Db,
  userId: string,
  longestStreak: number,
  today: IsoDate,
  now: Date,
): Promise<string[]> {
  const [stats, existing] = await Promise.all([loadWordStats(supabase, userId, today), loadBadges(supabase, userId)]);
  const badgeStats: BadgeStats = {
    longestStreak,
    learnedWords: stats.learnedWords,
    ngslPercent: stats.ngslPercent,
    perfectDailyTest: stats.perfectDailyTest,
    sentences: stats.sentences,
    finishedBook: stats.finishedBook,
    ieltsAttempts: stats.ieltsAttempts,
  };
  const have = new Set(existing.map((b) => b.key));
  const fresh = earnedBadges(badgeStats).filter((k) => !have.has(k));
  if (fresh.length === 0) return [];
  const { error } = await supabase.from("badges").upsert(
    fresh.map((badge_key) => ({ user_id: userId, badge_key, earned_at: now.toISOString() })),
    { onConflict: "user_id,badge_key", ignoreDuplicates: true },
  );
  if (error) fail("Rozet kaydedilemedi", error.message);
  return fresh;
}

/** Son `days` günde kazanılan rozetler (bildirim için). */
export async function loadRecentBadges(supabase: Db, userId: string, now: Date, days = 30): Promise<EarnedBadge[]> {
  const since = new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await supabase
    .from("badges")
    .select("badge_key, earned_at")
    .eq("user_id", userId)
    .gte("earned_at", since)
    .order("earned_at", { ascending: true });
  if (error) fail("Rozetler okunamadı", error.message);
  return data.map((b) => ({ key: b.badge_key, earnedAt: b.earned_at }));
}

// ---------------------------------------------------------------------------
// Cevap kayıtları: süre, doğruluk, en zor kelimeler
// ---------------------------------------------------------------------------

type LogRow = {
  user_word_id: number;
  kind: string;
  rating: number | null;
  result: string | null;
  created_at: string;
};

async function loadLogs(
  supabase: Db,
  userId: string,
  from: IsoDate,
  toInclusive: IsoDate,
  lang: StudyLang = "en",
): Promise<LogRow[]> {
  const r = range(from, toInclusive);
  const { data, error } = await supabase
    .from("review_logs")
    .select("user_word_id, kind, rating, result, created_at, user_words!inner(lang)")
    .eq("user_id", userId)
    .eq("user_words.lang", lang)
    .gte("created_at", r.gte)
    .lt("created_at", r.lt)
    .order("created_at", { ascending: true })
    .limit(5000);
  if (error) fail("Cevap kayıtları okunamadı", error.message);
  return data;
}

/** Doğru sayılan cevap: yazılı cevapta doğru/neredeyse, kart cevabında Good ve üstü. */
function isCorrect(log: LogRow): boolean {
  if (log.result !== null) return log.result === "correct" || log.result === "almost";
  return (log.rating ?? 0) >= 3;
}

function isWrong(log: LogRow): boolean {
  if (log.result !== null) return log.result === "wrong";
  return log.rating === 1;
}

const isReview = (log: LogRow) => log.kind === "review" || log.kind === "typed_review";

/** Günün tahmini çalışma süresi (dakika), cevap zaman damgalarından. */
export async function estimateDayMinutes(supabase: Db, userId: string, date: IsoDate): Promise<number> {
  const logs = await loadLogs(supabase, userId, date, date);
  return estimateMinutes(logs.map((l) => l.created_at));
}

// ---------------------------------------------------------------------------
// Gün özeti (kutlama ekranı)
// ---------------------------------------------------------------------------

export type DaySummary = {
  /** Bugün öğrenilen yeni kelime */
  newWords: number;
  /** Bugünkü cevap sayısı ve doğruluk (0–100); cevap yoksa null */
  answers: number;
  accuracy: number | null;
  minutes: number;
};

export async function loadDaySummary(
  supabase: Db,
  userId: string,
  date: IsoDate,
  newWords: number,
): Promise<DaySummary> {
  const logs = await loadLogs(supabase, userId, date, date);
  const answers = logs.length;
  return {
    newWords,
    answers,
    accuracy: answers > 0 ? percentOf(logs.filter(isCorrect).length, answers) : null,
    minutes: estimateMinutes(logs.map((l) => l.created_at)),
  };
}

// ---------------------------------------------------------------------------
// Haftalık rapor
// ---------------------------------------------------------------------------

export type HardWord = { userWordId: number; lemma: string; meaning: string; mistakes: number };

export type WeekReport = WeekStats & {
  from: IsoDate;
  to: IsoDate;
  learnedWords: number;
  minutes: number;
  hardest: HardWord[];
};

export async function loadWeekReport(
  supabase: Db,
  userId: string,
  from: IsoDate,
  toInclusive: IsoDate,
): Promise<WeekReport> {
  const [daysRes, logs, learnedRes] = await Promise.all([
    supabase
      .from("study_days")
      .select("study_date, completed_at, daily_test_score")
      .eq("user_id", userId)
      .gte("study_date", from)
      .lte("study_date", toInclusive),
    loadLogs(supabase, userId, from, toInclusive),
    supabase
      .from("user_words")
      .select("id", { count: "exact", head: true })
      .eq("lang", "en")
      .eq("user_id", userId)
      .in("status", ["learning", "review"])
      .gte("introduced_on", from)
      .lte("introduced_on", toInclusive),
  ]);
  if (daysRes.error) fail("Haftalık rapor okunamadı", daysRes.error.message);
  if (learnedRes.error) fail("Haftalık rapor okunamadı", learnedRes.error.message);

  const days = daysRes.data;
  const scores = days.map((d) => d.daily_test_score).filter((s): s is number => s !== null);
  const reviews = logs.filter(isReview);

  // En zor 5 kelime: haftada en çok yanlış yapılanlar.
  const mistakes = new Map<number, number>();
  for (const l of logs) if (isWrong(l)) mistakes.set(l.user_word_id, (mistakes.get(l.user_word_id) ?? 0) + 1);
  const top = [...mistakes.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);

  let hardest: HardWord[] = [];
  if (top.length > 0) {
    const { data, error } = await supabase
      .from("user_words")
      .select("id, custom_tr, words(lemma, tr_meanings)")
      .eq("lang", "en")
      .eq("user_id", userId)
      .in(
        "id",
        top.map(([id]) => id),
      );
    if (error) fail("Haftalık rapor okunamadı", error.message);
    const byId = new Map(data.map((r) => [r.id, r]));
    hardest = top.flatMap(([id, count]) => {
      const row = byId.get(id);
      if (!row?.words) return [];
      const meaning = (row.custom_tr && row.custom_tr.length > 0 ? row.custom_tr : row.words.tr_meanings)[0] ?? "";
      return [{ userWordId: id, lemma: row.words.lemma, meaning, mistakes: count }];
    });
  }

  return {
    from,
    to: toInclusive,
    completedDays: days.filter((d) => d.completed_at !== null).length,
    dailyTestAvg: scores.length > 0 ? scores.reduce((a, b) => a + Number(b), 0) / scores.length : null,
    reviewAccuracy: reviews.length > 0 ? (reviews.filter(isCorrect).length * 100) / reviews.length : null,
    reviews: reviews.length,
    learnedWords: learnedRes.count ?? 0,
    minutes: estimateMinutes(logs.map((l) => l.created_at)),
    hardest,
  };
}

// ---------------------------------------------------------------------------
// Uyarlamalı günlük kelime sayısı önerisi (SPEC 5.9)
// ---------------------------------------------------------------------------

export type WeeklySuggestion = {
  decision: DailyNewDecision;
  /** Öneri kartı gösterilsin mi (sayı değişiyor ve bu hafta karar verilmedi) */
  show: boolean;
};

/** Biten haftanın (önceki Pazartesi–Pazar) kararı. */
export async function loadWeeklySuggestion(
  supabase: Db,
  userId: string,
  today: IsoDate,
  ctx: { dailyNew: number; decidedWeek: IsoDate | null; firstStudyDate: IsoDate },
): Promise<WeeklySuggestion> {
  const from = previousWeekStart(today);
  const report = await loadWeekReport(supabase, userId, from, addDays(from, 6));
  const decision = decideDailyNew(report, ctx.dailyNew);
  return { decision, show: shouldShowSuggestion(decision, today, ctx.decidedWeek, ctx.firstStudyDate) };
}

/** Aktivite takvimi için `from` gününden itibaren günlerin XP'si ve donmuş bilgisi. */
export async function loadActivityDays(
  supabase: Db,
  userId: string,
  from: IsoDate,
): Promise<{ date: IsoDate; xp: number; frozen: boolean }[]> {
  const { data, error } = await supabase
    .from("study_days")
    .select("study_date, xp, frozen")
    .eq("user_id", userId)
    .gte("study_date", from);
  if (error) fail("Aktivite okunamadı", error.message);
  return data.map((d) => ({ date: d.study_date, xp: d.xp, frozen: d.frozen }));
}

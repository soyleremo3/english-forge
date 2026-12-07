import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { countApDue } from "@/lib/ap/due-server";
import { countDeDue } from "@/lib/de/due-server";
import { resolveSettings, type Settings, type TaskKey } from "@/lib/settings";
import { type LevelInfo, levelFromXp, replayStreak, type StreakState, XP } from "@/lib/gamification";
import { estimateDayMinutes, syncBadges } from "@/lib/gamification-server";
import type { Database } from "@/lib/supabase/database.types";
import type { JsonValue } from "@/lib/supabase/json";
import { endOfStudyDay, getStudyDate, type IsoDate, isoWeekday } from "@/lib/time";
import {
  buildTaskViews,
  type DayProgress,
  dayProgress,
  ERROR_REVIEW_WEEKDAYS,
  parseTasks,
  requiredTodayTasks,
  type StoredTasks,
  type TaskProgress,
  type TaskView,
  type TodayTaskKey,
  updateTaskProgress,
} from "@/lib/today/tasks";

// study_days kaydını oluşturan, okuyan ve güncelleyen sunucu fonksiyonları (SPEC 4, 6, 11).

type Db = SupabaseClient<Database>;
type StudyDayRow = Database["public"]["Tables"]["study_days"]["Row"];

/** Seri hesabı için geriye bakılan gün sayısı (seri bundan uzunsa bile en az bu kadar gösterilir). */
const STREAK_LOOKBACK_DAYS = 400;

function fail(what: string, message: string): never {
  throw new Error(`${what}: ${message}`);
}

export async function loadSettings(supabase: Db, userId: string): Promise<Settings> {
  return (await loadProfile(supabase, userId)).settings;
}

export type Profile = {
  settings: Settings;
  freezesAvailable: number;
  /** Uyarlamalı öneriye karar verilen son haftanın Pazartesi'si (SPEC 5.9) */
  weeklyDecisionWeek: IsoDate | null;
};

export async function loadProfile(supabase: Db, userId: string): Promise<Profile> {
  const { data, error } = await supabase
    .from("profiles")
    .select("settings, freezes_available, weekly_decision_week")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) fail("Ayarlar okunamadı", error.message);
  return {
    settings: resolveSettings(data?.settings),
    freezesAvailable: data?.freezes_available ?? 0,
    weeklyDecisionWeek: data?.weekly_decision_week ?? null,
  };
}

export async function saveSettings(supabase: Db, userId: string, settings: Settings): Promise<void> {
  const { error } = await supabase
    .from("profiles")
    .upsert({ user_id: userId, settings: settings as unknown as JsonValue }, { onConflict: "user_id" });
  if (error) fail("Ayarlar kaydedilemedi", error.message);
}

/**
 * Bugün tekrar edilecek kart sayısı: vadesi bu çalışma günü bitmeden gelen kartlar.
 * Böylece "yarın" vadeli bir kart, ertesi çalışma gününün tamamında (04:00'ten itibaren) görünür.
 */
export async function countDueReviews(supabase: Db, userId: string, now: Date): Promise<number> {
  const dayEnd = endOfStudyDay(getStudyDate(now));
  const { count, error } = await supabase
    .from("user_words")
    .select("id", { count: "exact", head: true })
    .eq("lang", "en")
    .eq("user_id", userId)
    .in("status", ["learning", "review"])
    .lt("due", dayEnd.toISOString());
  if (error) fail("Tekrar kartları sayılamadı", error.message);
  return count ?? 0;
}

/** Günün kaydını yoksa oluşturur, varsa olduğu gibi bırakır; kaydı döner. */
export async function ensureStudyDay(supabase: Db, userId: string, date: IsoDate): Promise<StudyDayRow> {
  const { error: upsertError } = await supabase
    .from("study_days")
    .upsert(
      { user_id: userId, study_date: date },
      { onConflict: "user_id,study_date", ignoreDuplicates: true },
    );
  if (upsertError) fail("Gün kaydı oluşturulamadı", upsertError.message);

  const { data, error } = await supabase
    .from("study_days")
    .select("*")
    .eq("user_id", userId)
    .eq("study_date", date)
    .single();
  if (error) fail("Gün kaydı okunamadı", error.message);
  return data;
}

export type TodayState = {
  date: IsoDate;
  settings: Settings;
  day: StudyDayRow;
  tasks: StoredTasks;
  views: TaskView[];
  /** Zorunlu görevler (ayar listesi + de_required ise Almanca) */
  required: TodayTaskKey[];
  progress: DayProgress;
  streak: StreakState;
  totalXp: number;
  level: LevelInfo;
  /** Uyarlamalı öneriye karar verilen son hafta */
  weeklyDecisionWeek: IsoDate | null;
  /** İlk çalışma günü (kayıt yoksa bugün) */
  firstStudyDate: IsoDate;
  /** Bu yüklemede kazanılan rozetler */
  newBadges: string[];
};

/** Hata defterinde en az bir kayıt var mı (SPEC 7.4: Hata tekrarı görevi). */
async function hasErrorLog(supabase: Db, userId: string): Promise<boolean> {
  const { count, error } = await supabase
    .from("error_log")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .neq("source", "german");
  if (error) fail("Hata defteri okunamadı", error.message);
  return (count ?? 0) > 0;
}

/** Bugün ekranının ihtiyaç duyduğu her şey. Gün kaydı yoksa oluşturur. */
export async function loadToday(supabase: Db, userId: string, now: Date = new Date()): Promise<TodayState> {
  const date = getStudyDate(now);
  const errorReviewDay = ERROR_REVIEW_WEEKDAYS.includes(isoWeekday(date));
  const [profile, initialDay, dueCount, history, minutes, hasErrors, apDueCount, deDueCount] = await Promise.all([
    loadProfile(supabase, userId),
    ensureStudyDay(supabase, userId, date),
    countDueReviews(supabase, userId, now),
    loadHistory(supabase, userId),
    estimateDayMinutes(supabase, userId, date),
    // Hata tekrarı yalnızca haftanın iki gününde görünür; diğer günlerde sorgu yapılmaz.
    errorReviewDay ? hasErrorLog(supabase, userId) : Promise.resolve(false),
    countApDue(supabase, userId, now),
    countDeDue(supabase, userId, now),
  ]);
  const { settings } = profile;

  const tasks = parseTasks(initialDay.tasks);
  // Almanca görevi (DE_SPEC 9): her gün görünür; zorunluluğu de_required ayarından.
  const german = { dueCount: deDueCount, reviewCap: settings.de_review_cap, dailyNew: settings.de_daily_new };
  const views = buildTaskViews(tasks, { dueCount, settings, errorReviewDay, hasErrors, apDueCount, german });
  const required = requiredTodayTasks(settings);
  const progress = dayProgress(views, required);

  // Zorunlu görevler bir görev güncellemesi olmadan da tamamlanmış olabilir
  // (ör. ayarlardan zorunlu görev çıkarıldı ya da vadesi gelen kart kalmadı). Günü kapat.
  let day =
    progress.complete && initialDay.completed_at === null
      ? await markDayComplete(supabase, userId, initialDay, now)
      : initialDay;

  // Tahmini süre (SPEC 6): cevap zamanlarından; değiştiyse yazılır.
  if (day.minutes !== minutes) {
    const { error } = await supabase
      .from("study_days")
      .update({ minutes })
      .eq("user_id", userId)
      .eq("study_date", date);
    if (error) fail("Süre kaydedilemedi", error.message);
    day = { ...day, minutes };
  }

  // Geçmiş, bugünkü kaydın en güncel hâliyle birleştirilir.
  const past = history.filter((h) => h.study_date !== date);
  const marks = past.map((h) => ({ date: h.study_date, completed: h.completed_at !== null }));
  marks.push({ date, completed: day.completed_at !== null });
  const streak = replayStreak(marks, date);
  await syncFreezes(supabase, userId, past, streak, profile.freezesAvailable);

  const totalXp = past.reduce((sum, h) => sum + h.xp, 0) + day.xp;
  const newBadges = await syncBadges(supabase, userId, streak.longest, date, now);

  return {
    date,
    settings,
    day,
    tasks,
    views,
    required,
    progress,
    streak,
    totalXp,
    level: levelFromXp(totalXp),
    weeklyDecisionWeek: profile.weeklyDecisionWeek,
    firstStudyDate: past.at(-1)?.study_date ?? date,
    newBadges,
  };
}

/**
 * Seri hesabının türettiği donmuş günleri ve kalan hakkı veritabanına yazar (SPEC 6):
 * kaçırılan gün için kayıt yoksa frozen=true ile açılır; artık donmuş olmayan günün bayrağı kaldırılır.
 */
async function syncFreezes(
  supabase: Db,
  userId: string,
  past: readonly { study_date: string; frozen: boolean }[],
  streak: StreakState,
  storedFreezes: number,
): Promise<void> {
  const frozen = new Set(streak.frozenDates);
  const alreadyFrozen = new Set(past.filter((h) => h.frozen).map((h) => h.study_date));
  const toFreeze = streak.frozenDates.filter((d) => !alreadyFrozen.has(d));
  const toUnfreeze = [...alreadyFrozen].filter((d) => !frozen.has(d));

  if (toFreeze.length > 0) {
    const { error } = await supabase
      .from("study_days")
      .upsert(
        toFreeze.map((study_date) => ({ user_id: userId, study_date, frozen: true })),
        { onConflict: "user_id,study_date" },
      );
    if (error) fail("Donmuş gün kaydedilemedi", error.message);
  }
  if (toUnfreeze.length > 0) {
    const { error } = await supabase
      .from("study_days")
      .update({ frozen: false })
      .eq("user_id", userId)
      .in("study_date", toUnfreeze);
    if (error) fail("Donmuş gün güncellenemedi", error.message);
  }
  if (storedFreezes !== streak.freezesAvailable) {
    const { error } = await supabase
      .from("profiles")
      .update({ freezes_available: streak.freezesAvailable })
      .eq("user_id", userId);
    if (error) fail("Dondurma hakkı kaydedilemedi", error.message);
  }
}

/**
 * Günün görevlerini (ve isteğe bağlı XP'sini) günceller: kaydı okur, `mutate` ile değiştirir, yazar.
 * Ek kolonlar (ör. daily_test_score) `extra` ile verilir. Günün tamamlanması çağıranın loadToday'iyle olur.
 */
export async function updateDayTasks(
  supabase: Db,
  userId: string,
  date: IsoDate,
  mutate: (tasks: StoredTasks) => StoredTasks,
  options: { xpDelta?: number | (() => number); extra?: { daily_test_score?: number } } = {},
): Promise<void> {
  const day = await ensureStudyDay(supabase, userId, date);
  const tasks = mutate(parseTasks(day.tasks));
  // İşlev verilirse mutate'ten sonra hesaplanır (ör. görev bu güncellemeyle bittiyse bitiş XP'si).
  const xpDelta = typeof options.xpDelta === "function" ? options.xpDelta() : options.xpDelta;
  const { error } = await supabase
    .from("study_days")
    .update({
      tasks: tasks as unknown as JsonValue,
      ...(xpDelta ? { xp: day.xp + xpDelta } : {}),
      ...(options.extra ?? {}),
    })
    .eq("user_id", userId)
    .eq("study_date", date);
  if (error) fail("Gün kaydı güncellenemedi", error.message);
}

/**
 * Bir günün study_days kaydını siler (görev durumu, o günün XP'si ve seriye katkısı gider).
 * FSRS kartlarına (user_words), tekrar kayıtlarına ve cümlelere dokunmaz.
 */
export async function deleteStudyDay(supabase: Db, userId: string, date: IsoDate): Promise<void> {
  const { error } = await supabase.from("study_days").delete().eq("user_id", userId).eq("study_date", date);
  if (error) fail("Gün kaydı silinemedi", error.message);
}

/** Günü tamamlar: completed_at yazılır, gün tamamlama XP'si eklenir. Yalnızca bir kez çağrılmalı. */
async function markDayComplete(
  supabase: Db,
  userId: string,
  day: StudyDayRow,
  now: Date,
): Promise<StudyDayRow> {
  const { data, error } = await supabase
    .from("study_days")
    .update({ completed_at: now.toISOString(), xp: day.xp + XP.dayComplete })
    .eq("user_id", userId)
    .eq("study_date", day.study_date)
    .is("completed_at", null)
    .select("*")
    .maybeSingle();
  if (error) fail("Gün tamamlanamadı", error.message);
  // Başka bir istek az önce tamamladıysa satır dönmez; mevcut kaydı yeniden oku.
  return data ?? ensureStudyDay(supabase, userId, day.study_date);
}

async function loadHistory(supabase: Db, userId: string) {
  const { data, error } = await supabase
    .from("study_days")
    .select("study_date, completed_at, frozen, xp")
    .eq("user_id", userId)
    .order("study_date", { ascending: false })
    .limit(STREAK_LOOKBACK_DAYS);
  if (error) fail("Gün geçmişi okunamadı", error.message);
  return data;
}

export type TaskUpdateResult = {
  /** Bu güncellemeyle gün tamamlandı mı (önceden tamamlanmamıştı)? */
  dayJustCompleted: boolean;
  state: TodayState;
};

/**
 * Bir görevin ilerlemesini günceller. Zorunlu görevlerin hepsi bittiyse günü tamamlar:
 * completed_at yazılır ve gün tamamlama XP'si (+50) eklenir. Gün bir kez tamamlanır.
 */
export async function updateTask(
  supabase: Db,
  userId: string,
  key: TaskKey,
  patch: Partial<TaskProgress>,
  now: Date = new Date(),
): Promise<TaskUpdateResult> {
  const before = await loadToday(supabase, userId, now);
  const tasks = updateTaskProgress(before.tasks, key, patch);

  const { error } = await supabase
    .from("study_days")
    .update({ tasks: tasks as unknown as JsonValue })
    .eq("user_id", userId)
    .eq("study_date", before.date);
  if (error) fail("Görev güncellenemedi", error.message);

  // loadToday, zorunlu görevler bittiyse günü tamamlar (completed_at + XP).
  const state = await loadToday(supabase, userId, now);
  const dayJustCompleted = before.day.completed_at === null && state.day.completed_at !== null;
  return { dayJustCompleted, state };
}

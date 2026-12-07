import { addDays, diffDays, type IsoDate } from "@/lib/time";

// Almanca plan ve süre tahmini (docs/DE_SPEC.md 11). Saf fonksiyonlar.
// Saatler GOETHE-FAQ: sıfırdan kümülatif kurs saati aralıkları (docs/DE_SOURCES.md). GOETHE-OGF (UE) burada kullanılmaz.

export const GOETHE_LEVEL_HOURS = {
  A1: { min: 60, max: 150 },
  A2: { min: 150, max: 260 },
  B1: { min: 260, max: 490 },
  B2: { min: 450, max: 600 },
} as const;
export type GoetheLevel = keyof typeof GOETHE_LEVEL_HOURS;
export const GOETHE_LEVELS = Object.keys(GOETHE_LEVEL_HOURS) as GoetheLevel[];

/** Ortalama penceresi (gün) ve yeterli veri eşiği (DE_SPEC 11). */
export const DE_AVG_WINDOW_DAYS = 14;
export const DE_MIN_ACTIVE_DAYS = 7;
/** Veri yetersizken varsayılan günlük dakika (kullanıcının "en az 15 dk" hedefi). */
export const DE_DEFAULT_DAILY_MINUTES = 15;
export const DE_SCENARIOS = [15, 30, 45] as const;

export type DayMinutes = { date: IsoDate; minutes: number };

export type DailyAverage = { minutes: number; assumed: boolean; activeDays: number };

/** Son 14 günün (bugün dahil) Almanca dakikalarının toplamı / 14; etkin gün 7'den azsa 15 dk varsayılır. */
export function dailyAverage(days: readonly DayMinutes[], today: IsoDate): DailyAverage {
  const recent = days.filter((d) => {
    const ago = diffDays(d.date, today);
    return ago >= 0 && ago < DE_AVG_WINDOW_DAYS;
  });
  const activeDays = recent.filter((d) => d.minutes > 0).length;
  if (activeDays < DE_MIN_ACTIVE_DAYS) return { minutes: DE_DEFAULT_DAILY_MINUTES, assumed: true, activeDays };
  const total = recent.reduce((sum, d) => sum + Math.max(0, d.minutes), 0);
  return { minutes: Math.round((total / DE_AVG_WINDOW_DAYS) * 10) / 10, assumed: false, activeDays };
}

export type LevelEta = {
  level: GoetheLevel;
  /** Seviyenin alt/üst saatine ulaşıldı mı */
  reachedMin: boolean;
  reachedMax: boolean;
  /** Tahmini tarih aralığı (ulaşıldıysa null) */
  from: IsoDate | null;
  to: IsoDate | null;
};

/** Toplam dakikadan, günlük ortalamayla her seviyenin saat aralığına yaklaşık tarih. */
export function levelEtas(totalMinutes: number, perDayMinutes: number, today: IsoDate): LevelEta[] {
  const done = Math.max(0, totalMinutes) / 60;
  const perDay = Math.max(1, perDayMinutes) / 60;
  const dateFor = (hours: number) => (hours <= done ? null : addDays(today, Math.ceil((hours - done) / perDay)));
  return GOETHE_LEVELS.map((level) => {
    const { min, max } = GOETHE_LEVEL_HOURS[level];
    return { level, reachedMin: done >= min, reachedMax: done >= max, from: dateFor(min), to: dateFor(max) };
  });
}

/** 15/30/45 dk senaryoları: her senaryoda seviye tarihleri. */
export function scenarioEtas(totalMinutes: number, today: IsoDate): { minutes: number; etas: LevelEta[] }[] {
  return DE_SCENARIOS.map((minutes) => ({ minutes, etas: levelEtas(totalMinutes, minutes, today) }));
}

/** Toplam saat (bir ondalık). */
export function totalHours(totalMinutes: number): number {
  return Math.round((Math.max(0, totalMinutes) / 60) * 10) / 10;
}

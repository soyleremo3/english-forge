import { addDays, type IsoDate } from "@/lib/time";
import { RESET_CARD_FIELDS } from "@/lib/word-bank";

// "Çok kolay, bir daha sorma" (SPEC 5.2b) ve hızlı kontrol önerisi (SPEC 5.2a). Saf kurallar; veritabanına dokunmaz.

export type KnownReason = "too_easy" | "already_known" | "placement" | "quick_check";
export type RestorableStatus = "new" | "learning" | "review" | "suspended";

const RESTORABLE = new Set<string>(["new", "learning", "review", "suspended"]);

export type KnownRow = {
  status: string;
  status_before_known: string | null;
};

/**
 * Kelimeyi "known" yapan güncelleme. FSRS alanlarına dokunmaz (geri alınca kart kaldığı yerden devam eder).
 * Zaten known ise null (değişiklik yok).
 */
export function tooEasyPatch(row: KnownRow, now: Date, reason: KnownReason = "too_easy") {
  if (row.status === "known") return null;
  return {
    status: "known" as const,
    known_reason: reason,
    known_at: now.toISOString(),
    status_before_known: RESTORABLE.has(row.status) ? (row.status as RestorableStatus) : null,
  };
}

const CLEAR_KNOWN = { known_reason: null, known_at: null, status_before_known: null } as const;

/**
 * "Geri al": önceki durum biliniyorsa aynen ona döner (FSRS ve introduced_on korunur).
 * Bilinmiyorsa (eski kayıt, seviye tespiti) sıfırlama gibi davranır (SPEC 5.8). Known değilse null.
 */
export function undoTooEasyPatch(row: KnownRow) {
  if (row.status !== "known") return null;
  const prev = row.status_before_known;
  if (prev && RESTORABLE.has(prev)) return { status: prev as RestorableStatus, ...CLEAR_KNOWN };
  return { ...RESET_CARD_FIELDS, ...CLEAR_KNOWN };
}

// ---------------------------------------------------------------------------
// Hızlı kontrol önerisi (SPEC 5.2a)
// ---------------------------------------------------------------------------

export const QUICK_CHECK = {
  /** Son tanıtılan kaç kelimeye bakılır */
  window: 16,
  /** Pencerede en az kaç kelime olmalı */
  minWindow: 8,
  /** "Kolay" oranı eşiği */
  easyRatio: 0.6,
  /** Bir turdaki kelime sayısı */
  size: 20,
  /** Bu kadarı biliniyorsa "20 kelime daha?" */
  chainKnown: 16,
  /** Bundan azı biliniyorsa 7 gün öneri yok */
  stopBelow: 8,
  stopDays: 7,
  snoozeDays: 3,
  maxRoundsPerDay: 5,
} as const;

const EASY_REASONS = new Set<string>(["too_easy", "already_known"]);

/** Son tanıtılan kelimelerin (en yeniden eskiye) "kolay" sayısı ve pencere büyüklüğü. */
export function easyStats(recent: readonly { known_reason: string | null }[]): { easy: number; total: number } {
  const window = recent.slice(0, QUICK_CHECK.window);
  return { easy: window.filter((r) => r.known_reason !== null && EASY_REASONS.has(r.known_reason)).length, total: window.length };
}

export type QuickCheckOffer = "offer" | "placement_first" | "none";

/**
 * Bugün ekranında hızlı kontrol önerilsin mi?
 * - Tetik yoksa (pencere küçük ya da kolay oranı düşük) none.
 * - Tetik varsa ama seviye tespiti bitmemişse placement_first (mevcut seviye tespiti kartı durur).
 * - Ertelendiyse (bugün ≤ snoozeUntil) ya da günün tur sınırı dolduysa none.
 */
export function quickCheckOffer(input: {
  recent: readonly { known_reason: string | null }[];
  placementCompleted: boolean;
  snoozeUntil: IsoDate | null;
  today: IsoDate;
  roundsToday: number;
}): QuickCheckOffer {
  const { easy, total } = easyStats(input.recent);
  if (total < QUICK_CHECK.minWindow || easy / total < QUICK_CHECK.easyRatio) return "none";
  if (!input.placementCompleted) return "placement_first";
  if (input.snoozeUntil !== null && input.today <= input.snoozeUntil) return "none";
  if (input.roundsToday >= QUICK_CHECK.maxRoundsPerDay) return "none";
  return "offer";
}

export type QuickCheckOutcome =
  /** "20 kelime daha?" sorulur */
  | { next: "more" }
  /** Bitti; öneri tetik kuralına bırakılır */
  | { next: "done" }
  /** Az biliniyor: snoozeUntil'e kadar öneri yok */
  | { next: "stop"; snoozeUntil: IsoDate };

/** Bir tur kaydedildikten sonra ne olacağı. `roundsToday` bu tur dahil. */
export function quickCheckOutcome(known: number, total: number, roundsToday: number, today: IsoDate): QuickCheckOutcome {
  if (known < QUICK_CHECK.stopBelow) return { next: "stop", snoozeUntil: addDays(today, QUICK_CHECK.stopDays - 1) };
  if (total >= QUICK_CHECK.size && known >= QUICK_CHECK.chainKnown && roundsToday < QUICK_CHECK.maxRoundsPerDay) {
    return { next: "more" };
  }
  return { next: "done" };
}

/** "Şimdi değil": bugün dahil 3 gün öneri yok. */
export function snoozeUntil(today: IsoDate): IsoDate {
  return addDays(today, QUICK_CHECK.snoozeDays - 1);
}

// Okuma süresi (SPEC 8.1): sekme görünürken ve son 60 saniyede etkileşim (dokunma, kaydırma, tuş,
// sayfa çevirme) varken sayılır. Saf durum makinesi; zamanı çağıran verir (testte sahte saat).

/** Etkileşimden sonra bu süre boyunca okuma sayılır. */
export const IDLE_LIMIT_MS = 60_000;
/** İki ölçüm arasındaki en büyük aralık (uyku, askıya alınmış sekme süreyi şişirmesin). */
export const MAX_TICK_MS = 5_000;
export const MINUTE_MS = 60_000;

export type ReadingTimer = {
  /** Sayılmış okuma süresi (ms) */
  activeMs: number;
  /** Son ölçüm anı */
  lastTick: number;
  /** Son etkileşim anı (null = henüz yok) */
  lastInteraction: number | null;
  visible: boolean;
  /** Sunucuya bildirilmiş tam dakika sayısı */
  reportedMinutes: number;
};

export function startTimer(now: number, visible = true): ReadingTimer {
  return { activeMs: 0, lastTick: now, lastInteraction: now, visible, reportedMinutes: 0 };
}

/** Son ölçümden bu yana geçen süreyi (koşullar uygunsa) ekler. */
export function tick(t: ReadingTimer, now: number): ReadingTimer {
  const from = t.lastTick;
  if (now <= from) return { ...t, lastTick: Math.max(from, now) };
  let credited = 0;
  if (t.visible && t.lastInteraction !== null) {
    const until = Math.min(now, t.lastInteraction + IDLE_LIMIT_MS);
    credited = Math.max(0, Math.min(until - from, MAX_TICK_MS));
  }
  return { ...t, activeMs: t.activeMs + credited, lastTick: now };
}

export function interact(t: ReadingTimer, now: number): ReadingTimer {
  return { ...tick(t, now), lastInteraction: now };
}

export function setVisible(t: ReadingTimer, visible: boolean, now: number): ReadingTimer {
  const next = tick(t, now);
  // Sekmeye dönmek de bir etkileşimdir.
  return { ...next, visible, lastInteraction: visible ? now : next.lastInteraction };
}

/** Sunucuya henüz bildirilmemiş tam dakika var mı? */
export function hasPendingMinute(t: ReadingTimer): boolean {
  return Math.floor(t.activeMs / MINUTE_MS) > t.reportedMinutes;
}

export function markReported(t: ReadingTimer): ReadingTimer {
  return { ...t, reportedMinutes: t.reportedMinutes + 1 };
}

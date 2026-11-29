// Rozet bildirimlerinin "görüldü" bilgisi tarayıcıda (localStorage) tutulur.
// İlk kez çalışınca mevcut rozetler sessizce görüldü sayılır; böylece eski rozetler için bildirim çıkmaz.

const SEEN_KEY = "ef-badges-seen";
const INIT_KEY = "ef-badges-init";

function read(): Set<string> {
  try {
    const raw = window.localStorage.getItem(SEEN_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

export function markBadgesSeen(keys: readonly string[]): void {
  try {
    const seen = read();
    for (const k of keys) seen.add(k);
    window.localStorage.setItem(SEEN_KEY, JSON.stringify([...seen]));
    window.localStorage.setItem(INIT_KEY, "1");
  } catch {
    // localStorage kapalıysa bildirimler her açılışta yeniden çıkmasın diye sessizce geç.
  }
}

/** Henüz görülmemiş rozetler. İlk çalıştırmada hepsini görüldü sayar ve boş döner. */
export function takeUnseenBadges(keys: readonly string[]): string[] {
  try {
    if (window.localStorage.getItem(INIT_KEY) !== "1") {
      markBadgesSeen(keys);
      return [];
    }
  } catch {
    return [];
  }
  const seen = read();
  return keys.filter((k) => !seen.has(k));
}

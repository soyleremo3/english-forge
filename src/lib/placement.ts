// Seviye tespiti (SPEC 5.2): NGSL'nin ilk 1.000 kelimesi, 50'li sayfalar, "Biliyorum / Bilmiyorum".
// Saf fonksiyonlar; veritabanına dokunmaz.

export const PLACEMENT_PAGE_SIZE = 50;
export const PLACEMENT_MAX_RANK = 1000;

export type PlacementChoice = "known" | "unknown";

/**
 * Kelimenin seviye tespitindeki durumu:
 * - known: daha önce "biliyorum" denmiş
 * - unknown: kaydı yok ya da dokunulmamış (status='new', introduced_on boş)
 * - locked: çalışılıyor (bugünün planında, öğreniliyor, tekrarda, askıda); burada değiştirilemez
 */
export type PlacementState = PlacementChoice | "locked";

export type UserWordStatus = { status: string; introduced_on: string | null };

export function placementState(row: UserWordStatus | null | undefined): PlacementState {
  if (!row) return "unknown";
  if (row.status === "known") return "known";
  if (row.status === "new" && row.introduced_on === null) return "unknown";
  return "locked";
}

export function pageCount(total: number, pageSize: number = PLACEMENT_PAGE_SIZE): number {
  return Math.max(1, Math.ceil(total / pageSize));
}

/** URL'den gelen sayfa numarasını 1..pageCount aralığına çeker. */
export function clampPage(raw: unknown, total: number, pageSize: number = PLACEMENT_PAGE_SIZE): number {
  const n = typeof raw === "string" ? Number.parseInt(raw, 10) : typeof raw === "number" ? raw : 1;
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(Math.floor(n), pageCount(total, pageSize));
}

export type PlacementItem = { id: number; state: PlacementState };

/** Sayfanın ilk seçimleri: daha önce biliyorum denenler "known", diğerleri "unknown". Kilitliler seçilemez. */
export function initialChoices(items: readonly PlacementItem[]): Record<number, PlacementChoice> {
  const out: Record<number, PlacementChoice> = {};
  for (const item of items) if (item.state !== "locked") out[item.id] = item.state;
  return out;
}

/** "Hepsini biliyorum / Hepsini bilmiyorum": kilitli olmayan bütün kelimelere aynı seçim. */
export function setAll(items: readonly PlacementItem[], choice: PlacementChoice): Record<number, PlacementChoice> {
  const out: Record<number, PlacementChoice> = {};
  for (const item of items) if (item.state !== "locked") out[item.id] = choice;
  return out;
}

/** Kaydedilecek değişiklikler: yeni "biliyorum"lar ve geri alınan "biliyorum"lar. */
export function diffChoices(
  items: readonly PlacementItem[],
  choices: Readonly<Record<number, PlacementChoice>>,
): { known: number[]; unknown: number[] } {
  const known: number[] = [];
  const unknown: number[] = [];
  for (const item of items) {
    if (item.state === "locked") continue;
    const choice = choices[item.id] ?? item.state;
    if (choice === "known" && item.state !== "known") known.push(item.id);
    if (choice === "unknown" && item.state === "known") unknown.push(item.id);
  }
  return { known, unknown };
}

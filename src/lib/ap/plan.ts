import { addDays, diffDays, type IsoDate, weekStart } from "@/lib/time";

// AP çalışma planı ve geri sayım (docs/AP_SPEC.md 6, 8). Saf fonksiyonlar; tarihler çalışma günüdür (time.ts).

/** Son haftalar deneme haftasıdır (AP-2 gelene kadar karışık pratik önerilir). */
export const MOCK_WEEKS = 4;

export type PlanWeek = {
  /** 0'dan başlayan hafta sırası */
  index: number;
  /** Haftanın Pazartesi'si (ilk hafta bugünün haftası) */
  start: IsoDate;
  kind: "unit" | "mock";
  /** kind "unit" ise ünite numarası */
  unit: number | null;
};

/** Sınava kalan gün (bugün = 0 değil; sınav günü 0). Sınav geçtiyse negatif. */
export function daysUntil(today: IsoDate, examDate: IsoDate): number {
  return diffDays(today, examDate);
}

/**
 * Bugünün haftasından sınavın haftasına kadar haftaları ünitelere böler.
 * Son MOCK_WEEKS hafta (sınav haftası dahil) deneme haftasıdır; hafta azsa önce deneme haftaları kısalır,
 * her ünite en az bir hafta alır. Kalan haftalar ağırlıkla orantılı (en büyük kalan yöntemi), sıra 1 → 4.
 */
export function buildPlan(today: IsoDate, examDate: IsoDate, weights: Readonly<Record<string, number>>): PlanWeek[] {
  const first = weekStart(today);
  const last = weekStart(examDate);
  const count = Math.floor(diffDays(first, last) / 7) + 1;
  if (count <= 0) return [];
  const units = Object.keys(weights)
    .map(Number)
    .filter((u) => Number.isInteger(u))
    .sort((a, b) => a - b);

  const mock = Math.max(0, Math.min(MOCK_WEEKS, count - units.length));
  const unitWeeks = count - mock;

  // Her ünite en az 1 hafta (hafta yetmezse ilk üniteler alır), gerisi ağırlıkla orantılı.
  const alloc = new Map<number, number>(units.map((u) => [u, 0]));
  const base = Math.min(unitWeeks, units.length);
  units.slice(0, base).forEach((u) => alloc.set(u, 1));
  const rest = unitWeeks - base;
  if (rest > 0) {
    const total = units.reduce((s, u) => s + (weights[String(u)] ?? 0), 0) || 1;
    const shares = units.map((u) => ({ u, exact: (rest * (weights[String(u)] ?? 0)) / total }));
    let given = 0;
    for (const s of shares) {
      const n = Math.floor(s.exact);
      alloc.set(s.u, (alloc.get(s.u) ?? 0) + n);
      given += n;
    }
    shares
      .sort((a, b) => b.exact - Math.floor(b.exact) - (a.exact - Math.floor(a.exact)) || a.u - b.u)
      .slice(0, rest - given)
      .forEach((s) => alloc.set(s.u, (alloc.get(s.u) ?? 0) + 1));
  }

  const weeks: PlanWeek[] = [];
  for (const u of units) {
    for (let i = 0; i < (alloc.get(u) ?? 0); i++) {
      weeks.push({ index: weeks.length, start: addDays(first, weeks.length * 7), kind: "unit", unit: u });
    }
  }
  while (weeks.length < count) {
    weeks.push({ index: weeks.length, start: addDays(first, weeks.length * 7), kind: "mock", unit: null });
  }
  return weeks;
}

/** Bugünün haftası (planın ilk haftası; sınav geçtiyse null). */
export function currentWeek(plan: readonly PlanWeek[], today: IsoDate): PlanWeek | null {
  const ws = weekStart(today);
  return plan.find((w) => w.start === ws) ?? null;
}

/** Günlük süreyi kabaca soru ve kart hedefine çevirir (AP_SPEC 6): dakika başına ~1 soru ya da ~4 kart. */
export function dailyTargets(minutes: number): { questions: number; cards: number } {
  const m = Math.max(0, Math.round(minutes));
  return { questions: Math.round(m * 0.6), cards: Math.round(m * 0.4 * 4) };
}

/**
 * Kayıt hatırlatma kartı (AP_SPEC 8): "Kaydoldum" denmediyse ve gösterilen son gün geçmediyse görünür.
 * displayLastDay dahildir.
 */
export function showRegistration(today: IsoDate, displayLastDay: IsoDate, registeredAt: string | null): boolean {
  return registeredAt === null && diffDays(today, displayLastDay) >= 0;
}

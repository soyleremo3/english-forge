import { z } from "zod";

// IELTS Writing Task 1 grafik verisi (SPEC 9.1). Yapay zekâ YALNIZCA bu veriyi üretir; grafiği uygulama SVG olarak çizer.
// İki aşama: `task1DataShape` modele verilen yapı (fazla alan yok), `task1DataSchema` ise anlam kuralları
// (eşit uzunlukta seriler, mantıklı sayılar, pie toplamı ~100). Kurallar geçmezse veri bir kez yeniden üretilir,
// yine olmazsa yerel bankadan (data/ielts-task1.json) hazır veri kullanılır.

export const CHART_TYPES = ["bar", "line", "pie", "table"] as const;
export type ChartType = (typeof CHART_TYPES)[number];

export const TASK1_LIMITS = {
  categories: { min: 2, max: 8 },
  series: { min: 1, max: 4 },
  lineMinCategories: 4,
  maxValue: 1_000_000_000,
  pieTotal: { min: 98, max: 102 },
} as const;

const label = (max: number) => z.string().trim().min(1).max(max);

export const task1SeriesShape = z
  .object({
    name: label(40),
    values: z.array(z.number()).min(TASK1_LIMITS.categories.min).max(TASK1_LIMITS.categories.max),
  })
  .strict();

/** Modelden istenen yapı (yalnızca biçim). */
export const task1DataShape = z
  .object({
    chart_type: z.enum(CHART_TYPES),
    title: label(160),
    x_label: z.string().trim().max(60).nullable(),
    y_label: z.string().trim().max(60).nullable(),
    unit: z.string().trim().max(30),
    categories: z.array(label(40)).min(TASK1_LIMITS.categories.min).max(TASK1_LIMITS.categories.max),
    series: z.array(task1SeriesShape).min(TASK1_LIMITS.series.min).max(TASK1_LIMITS.series.max),
  })
  .strict();

export type Task1Data = z.infer<typeof task1DataShape>;

const isPercentUnit = (unit: string) => /%|percent/i.test(unit);

/** Anlam kuralları; ihlal edilen her kural için bir sorun (Türkçe değil, test ve günlük için kısa İngilizce). */
export function task1DataIssues(d: Task1Data): string[] {
  const issues: string[] = [];
  const n = d.categories.length;
  const lower = d.categories.map((c) => c.toLowerCase());
  if (new Set(lower).size !== n) issues.push("duplicate categories");
  const names = d.series.map((s) => s.name.toLowerCase());
  if (new Set(names).size !== names.length) issues.push("duplicate series names");
  for (const s of d.series) {
    if (s.values.length !== n) issues.push(`series "${s.name}" length ${s.values.length} != ${n}`);
    for (const v of s.values) {
      if (!Number.isFinite(v)) issues.push(`series "${s.name}" has a non-finite value`);
      else if (v < 0 || v > TASK1_LIMITS.maxValue) issues.push(`series "${s.name}" value ${v} out of range`);
      else if (isPercentUnit(d.unit) && v > 100) issues.push(`series "${s.name}" percent value ${v} > 100`);
    }
  }
  if (d.series.every((s) => s.values.every((v) => v === 0))) issues.push("all values are zero");
  if (d.chart_type === "line" && n < TASK1_LIMITS.lineMinCategories) issues.push("line chart needs at least 4 points");
  if (d.chart_type === "pie") {
    if (d.series.length !== 1) issues.push("pie chart needs exactly one series");
    const total = (d.series[0]?.values ?? []).reduce((a, b) => a + b, 0);
    if (total < TASK1_LIMITS.pieTotal.min || total > TASK1_LIMITS.pieTotal.max) issues.push(`pie total ${total} is not ~100`);
  }
  return issues;
}

/** Biçim + anlam kuralları birlikte. */
export const task1DataSchema = task1DataShape.superRefine((d, ctx) => {
  for (const message of task1DataIssues(d)) ctx.addIssue({ code: "custom", message });
});

/** Ham veri geçerliyse veriyi, değilse null döner. */
export function validTask1Data(raw: unknown): Task1Data | null {
  const parsed = task1DataSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

/**
 * Task 1 verisini elde etme sırası (SPEC 9.1): üret → geçersizse BİR KEZ daha üret → yine olmazsa yedek (banka).
 * `generate` null dönerse (yapay zekâ kapalı, kota yok, hata) yeniden denenmez: doğrudan yedek.
 */
export async function obtainTask1Data(
  generate: () => Promise<{ ok: true; data: unknown } | { ok: false }>,
  fallback: () => Task1Data,
): Promise<{ data: Task1Data; origin: "ai" | "bank" }> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await generate();
    if (!res.ok) break;
    const data = validTask1Data(res.data);
    if (data) return { data, origin: "ai" };
  }
  return { data: fallback(), origin: "bank" };
}

const CHART_WORDS: Record<ChartType, string> = {
  bar: "bar chart",
  line: "line graph",
  pie: "pie chart",
  table: "table",
};

/** Görev metni koddan üretilir (yapay zekâ yalnızca veri verir). */
export function task1PromptText(d: Task1Data): string {
  return `The ${CHART_WORDS[d.chart_type]} below gives information about ${lowerFirst(d.title)}. Describe the most important features and compare the figures where it is useful. Write at least 150 words.`;
}

function lowerFirst(s: string): string {
  const t = s.trim().replace(/\.$/, "");
  return /^[A-Z][a-z]/.test(t) ? t[0]!.toLowerCase() + t.slice(1) : t;
}

/** Sayıyı grafikte kısa gösterir: 1 250 000 → 1.25M, 2 500 → 2,500, 12.5 → 12.5. */
export function formatValue(v: number): string {
  if (Math.abs(v) >= 1_000_000) return `${trimZeros((v / 1_000_000).toFixed(2))}M`;
  if (Number.isInteger(v)) return v.toLocaleString("en-US");
  return trimZeros(v.toFixed(2));
}

function trimZeros(s: string): string {
  return s.includes(".") ? s.replace(/\.?0+$/, "") : s;
}

/** Eksen için "güzel" üst sınır ve adım (0'dan başlar). */
export function niceScale(max: number, ticks = 4): { max: number; step: number } {
  if (!(max > 0)) return { max: 1, step: 0.25 };
  const raw = max / ticks;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? 10 * pow;
  return { max: step * Math.ceil(max / step), step };
}

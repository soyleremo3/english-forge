import { describe, expect, it } from "vitest";
import { mockTask1Data } from "@/lib/prompts/ielts-task1-data";
import { bankTask1Data, bankTask2, TASK1_BANK, TASK2_BANK } from "./banks";
import {
  formatValue,
  niceScale,
  obtainTask1Data,
  type Task1Data,
  task1DataIssues,
  task1DataSchema,
  task1PromptText,
  validTask1Data,
} from "./chart-data";
import { TASK2_TYPES } from "./prompt";

const base: Task1Data = mockTask1Data();
const pie: Task1Data = {
  chart_type: "pie",
  title: "Energy use",
  x_label: null,
  y_label: null,
  unit: "%",
  categories: ["A", "B", "C"],
  series: [{ name: "Share", values: [50, 30, 20] }],
};

describe("Task 1 verisi doğrulaması (SPEC 9.1)", () => {
  it("geçerli veri", () => {
    expect(task1DataIssues(base)).toEqual([]);
    expect(validTask1Data(base)).toEqual(base);
    expect(validTask1Data(pie)).toEqual(pie);
  });

  it.each<[string, Task1Data]>([
    ["eşit olmayan seri", { ...base, series: [{ name: "x", values: [1, 2, 3] }] }],
    ["negatif sayı", { ...base, series: [{ name: "x", values: [1, -2, 3, 4] }] }],
    ["sonsuz sayı", { ...base, series: [{ name: "x", values: [1, Infinity, 3, 4] }] }],
    ["çok büyük sayı", { ...base, series: [{ name: "x", values: [1, 2e9, 3, 4] }] }],
    ["yüzde > 100", { ...base, unit: "%", series: [{ name: "x", values: [1, 120, 3, 4] }] }],
    ["tekrarlı kategori", { ...base, categories: ["2010", "2010", "2020", "2025"] }],
    ["hepsi sıfır", { ...base, series: [{ name: "x", values: [0, 0, 0, 0] }] }],
    ["az noktalı çizgi", { ...base, categories: ["a", "b", "c"], series: [{ name: "x", values: [1, 2, 3] }] }],
    ["pie toplamı 100 değil", { ...pie, series: [{ name: "Share", values: [50, 30, 10] }] }],
    ["pie iki seri", { ...pie, series: [pie.series[0]!, { name: "Other", values: [50, 30, 20] }] }],
  ])("geçersiz: %s", (_name, data) => {
    expect(task1DataIssues(data).length).toBeGreaterThan(0);
    expect(validTask1Data(data)).toBeNull();
  });

  it("pie toplamı yaklaşık 100 olabilir (98–102)", () => {
    expect(validTask1Data({ ...pie, series: [{ name: "Share", values: [50, 30, 21.5] }] })).not.toBeNull();
  });

  it("fazla alan ve yanlış tür reddedilir", () => {
    expect(task1DataSchema.safeParse({ ...base, url: "x" }).success).toBe(false);
    expect(task1DataSchema.safeParse({ ...base, chart_type: "scatter" }).success).toBe(false);
  });

  it("görev metni koddan üretilir", () => {
    expect(task1PromptText(base)).toMatch(/^The line graph below gives information about mock data/);
    expect(task1PromptText(base)).toContain("at least 150 words");
  });
});

describe("obtainTask1Data: geçersizse bir kez yeniden, sonra banka", () => {
  const fallback = () => pie;

  it("ilk veri geçerliyse yapay zekâ", async () => {
    let calls = 0;
    const res = await obtainTask1Data(async () => {
      calls++;
      return { ok: true, data: base };
    }, fallback);
    expect(res).toEqual({ data: base, origin: "ai" });
    expect(calls).toBe(1);
  });

  it("ilk geçersiz, ikinci geçerli", async () => {
    const answers: unknown[] = [{ ...base, series: [] }, base];
    let calls = 0;
    const res = await obtainTask1Data(async () => ({ ok: true, data: answers[calls++] }), fallback);
    expect(res.origin).toBe("ai");
    expect(calls).toBe(2);
  });

  it("iki kez geçersiz → banka, üçüncü istek yok", async () => {
    let calls = 0;
    const res = await obtainTask1Data(async () => {
      calls++;
      return { ok: true, data: { bad: true } };
    }, fallback);
    expect(res).toEqual({ data: pie, origin: "bank" });
    expect(calls).toBe(2);
  });

  it("yapay zekâ hatası/kapalı → doğrudan banka, yeniden deneme yok", async () => {
    let calls = 0;
    const res = await obtainTask1Data(async () => {
      calls++;
      return { ok: false };
    }, fallback);
    expect(res.origin).toBe("bank");
    expect(calls).toBe(1);
  });
});

describe("yerel bankalar", () => {
  it("Task 2: en az 30 özgün konu, her türden en az 5, tekrar yok", () => {
    expect(TASK2_BANK.length).toBeGreaterThanOrEqual(30);
    for (const type of TASK2_TYPES) expect(TASK2_BANK.filter((i) => i.type === type).length).toBeGreaterThanOrEqual(5);
    expect(new Set(TASK2_BANK.map((i) => i.key)).size).toBe(TASK2_BANK.length);
    expect(new Set(TASK2_BANK.map((i) => i.text)).size).toBe(TASK2_BANK.length);
  });

  it("Task 1: en az 8 veri seti, hepsi kuralları geçer, dört grafik türü de var", () => {
    expect(TASK1_BANK.length).toBeGreaterThanOrEqual(8);
    for (const item of TASK1_BANK) expect(task1DataIssues(item.data)).toEqual([]);
    expect(new Set(TASK1_BANK.map((i) => i.data.chart_type))).toEqual(new Set(["bar", "line", "pie", "table"]));
  });

  it("son kullanılanları atlar", () => {
    const first = bankTask2([], () => 0);
    expect(bankTask2([first.text], () => 0).text).not.toBe(first.text);
    expect(bankTask2([], () => 0, "discussion").task2_type).toBe("discussion");
    const d = bankTask1Data([], () => 0);
    expect(bankTask1Data([d.title], () => 0).title).not.toBe(d.title);
  });
});

describe("grafik yardımcıları", () => {
  it("sayı biçimi", () => {
    expect(formatValue(2500)).toBe("2,500");
    expect(formatValue(1_250_000)).toBe("1.25M");
    expect(formatValue(12.5)).toBe("12.5");
    expect(formatValue(3.1)).toBe("3.1");
  });

  it("eksen ölçeği", () => {
    expect(niceScale(200)).toEqual({ max: 200, step: 50 });
    expect(niceScale(210)).toEqual({ max: 300, step: 100 });
    expect(niceScale(64)).toEqual({ max: 80, step: 20 });
    expect(niceScale(6)).toEqual({ max: 6, step: 2 });
    expect(niceScale(0)).toEqual({ max: 1, step: 0.25 });
  });
});

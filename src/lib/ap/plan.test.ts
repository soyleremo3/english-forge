import { describe, expect, it } from "vitest";
import { buildPlan, currentWeek, dailyTargets, daysUntil, MOCK_WEEKS, showRegistration } from "./plan";

const W = { "1": 20, "2": 30, "3": 14, "4": 35 };

describe("buildPlan (AP_SPEC 6)", () => {
  const plan = buildPlan("2026-12-05", "2027-05-12", W);

  it("bugünün haftasından sınavın haftasına kadar her hafta var", () => {
    expect(plan[0].start).toBe("2026-11-30");
    expect(plan.at(-1)?.start).toBe("2027-05-10");
    for (let i = 1; i < plan.length; i++) expect(plan[i].index).toBe(i);
  });

  it("son 4 hafta deneme haftası, sınav haftası dahil", () => {
    const mocks = plan.filter((w) => w.kind === "mock");
    expect(mocks).toHaveLength(MOCK_WEEKS);
    expect(plan.slice(-MOCK_WEEKS).every((w) => w.kind === "mock")).toBe(true);
  });

  it("üniteler sırayla ve ağırlıkla orantılı; en ağır ünite 4, en hafif ünite 3", () => {
    const units = plan.filter((w) => w.kind === "unit").map((w) => w.unit);
    expect(units).toEqual([...units].sort());
    const count = (u: number) => units.filter((x) => x === u).length;
    expect(count(4)).toBeGreaterThan(count(2));
    expect(count(2)).toBeGreaterThan(count(1));
    expect(count(1)).toBeGreaterThan(count(3));
    expect(units.length + MOCK_WEEKS).toBe(plan.length);
  });

  it("hafta azsa önce deneme haftaları kısalır, her ünite en az 1 hafta alır", () => {
    const short = buildPlan("2027-04-12", "2027-05-12", W);
    expect(short).toHaveLength(5);
    expect(short.filter((w) => w.kind === "unit").map((w) => w.unit)).toEqual([1, 2, 3, 4]);
    expect(short.at(-1)?.kind).toBe("mock");
  });

  it("sınav geçtiyse plan boş", () => {
    expect(buildPlan("2027-06-01", "2027-05-12", W)).toEqual([]);
  });

  it("currentWeek bugünün haftasını bulur", () => {
    expect(currentWeek(plan, "2026-12-05")?.index).toBe(0);
    expect(currentWeek(plan, "2026-12-07")?.index).toBe(1);
  });
});

describe("geri sayım ve kayıt kartı", () => {
  it("daysUntil", () => {
    expect(daysUntil("2027-05-11", "2027-05-12")).toBe(1);
    expect(daysUntil("2027-05-12", "2027-05-12")).toBe(0);
  });
  it("kayıt kartı gösterilen son gün dahil görünür, sonra ve kaydolunca kalkar", () => {
    expect(showRegistration("2027-03-04", "2027-03-04", null)).toBe(true);
    expect(showRegistration("2027-03-05", "2027-03-04", null)).toBe(false);
    expect(showRegistration("2026-12-05", "2027-03-04", "2026-12-05T10:00:00+03:00")).toBe(false);
  });
  it("dailyTargets dakikayı soru ve karta çevirir", () => {
    expect(dailyTargets(45)).toEqual({ questions: 27, cards: 72 });
  });
});

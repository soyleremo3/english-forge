import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/time";
import { dailyAverage, GOETHE_LEVEL_HOURS, levelEtas, scenarioEtas, totalHours } from "./plan";

// Almanca plan ve süre tahmini (docs/DE_SPEC.md 11).

const today = "2026-12-07";
const days = (n: number, minutes: number) => Array.from({ length: n }, (_, i) => ({ date: addDays(today, -i), minutes }));

describe("Goethe saatleri (GOETHE-FAQ)", () => {
  it("A1 60–150, A2 150–260, B1 260–490, B2 450–600", () => {
    expect(GOETHE_LEVEL_HOURS).toEqual({
      A1: { min: 60, max: 150 },
      A2: { min: 150, max: 260 },
      B1: { min: 260, max: 490 },
      B2: { min: 450, max: 600 },
    });
  });
});

describe("dailyAverage", () => {
  it("etkin gün 7'den azsa 15 dk varsayılır", () => {
    expect(dailyAverage(days(6, 40), today)).toEqual({ minutes: 15, assumed: true, activeDays: 6 });
  });

  it("son 14 günün toplamı / 14; daha eski günler sayılmaz", () => {
    const list = [...days(7, 28), { date: addDays(today, -20), minutes: 500 }];
    expect(dailyAverage(list, today)).toEqual({ minutes: 14, assumed: false, activeDays: 7 });
  });
});

describe("levelEtas", () => {
  it("günlük 60 dk ile A1 alt sınırı 60 gün sonra", () => {
    const [a1] = levelEtas(0, 60, today);
    expect(a1).toMatchObject({ level: "A1", reachedMin: false, from: addDays(today, 60), to: addDays(today, 150) });
  });

  it("ulaşılan saat için tarih yok", () => {
    const [a1, a2] = levelEtas(70 * 60, 30, today);
    expect(a1).toMatchObject({ reachedMin: true, reachedMax: false, from: null });
    expect(a2.reachedMin).toBe(false);
  });

  it("senaryolar 15/30/45 dk", () => {
    expect(scenarioEtas(0, today).map((s) => s.minutes)).toEqual([15, 30, 45]);
  });

  it("toplam saat", () => {
    expect(totalHours(95)).toBe(1.6);
  });
});

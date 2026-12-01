import { describe, expect, it } from "vitest";
import { formatBand, roundIeltsBand, snapHalf, writingTaskBand } from "./band";

describe("writingTaskBand (SPEC 9.1: dört kriterin ortalaması, 0,5'e AŞAĞI)", () => {
  it.each([
    [[7, 7, 6.5, 6.5], 6.5], // ortalama 6,75 → 6,5
    [[6.5, 6, 6.5, 6], 6], // ortalama 6,25 → 6,0
    [[6.5, 6.5, 6.5, 6.5], 6.5],
    [[7, 7, 7, 7], 7],
    [[6, 6, 6, 6.5], 6], // 6,125 → 6,0
    [[6.5, 6.5, 7, 7], 6.5], // 6,75 → 6,5
    [[9, 9, 9, 9], 9],
    [[0, 0, 0, 0.5], 0],
  ])("%j → %d", (criteria, band) => {
    expect(writingTaskBand(criteria)).toBe(band);
  });

  it("boş liste 0", () => {
    expect(writingTaskBand([])).toBe(0);
  });
});

describe("roundIeltsBand (yalnızca genel sınav puanı; Writing'de kullanılmaz)", () => {
  it.each([
    [6.125, 6],
    [6.25, 6.5],
    [6.5, 6.5],
    [6.625, 6.5],
    [6.75, 7],
    [6.875, 7],
  ])("%d → %d", (mean, band) => {
    expect(roundIeltsBand(mean)).toBe(band);
  });
});

describe("snapHalf ve formatBand", () => {
  it("kriter bandını 0–9 aralığında 0,5 adıma getirir", () => {
    expect(snapHalf(6.4)).toBe(6.5);
    expect(snapHalf(6.2)).toBe(6);
    expect(snapHalf(11)).toBe(9);
    expect(snapHalf(-1)).toBe(0);
    expect(snapHalf(Number.NaN)).toBe(0);
  });

  it("Türkçe ondalık virgül", () => {
    expect(formatBand(6.5)).toBe("6,5");
    expect(formatBand(7)).toBe("7,0");
  });
});

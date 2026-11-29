import { describe, expect, it } from "vitest";
import { clampPage, diffChoices, initialChoices, pageCount, placementState, setAll } from "./placement";

describe("placementState", () => {
  it("kaydı olmayan ve dokunulmamış kelime 'unknown'", () => {
    expect(placementState(null)).toBe("unknown");
    expect(placementState({ status: "new", introduced_on: null })).toBe("unknown");
  });
  it("biliyorum denen kelime 'known'", () => {
    expect(placementState({ status: "known", introduced_on: null })).toBe("known");
  });
  it("çalışılan kelimeler kilitli", () => {
    expect(placementState({ status: "new", introduced_on: "2026-11-29" })).toBe("locked");
    expect(placementState({ status: "learning", introduced_on: "2026-11-28" })).toBe("locked");
    expect(placementState({ status: "review", introduced_on: "2026-11-01" })).toBe("locked");
    expect(placementState({ status: "suspended", introduced_on: null })).toBe("locked");
  });
});

describe("sayfalama", () => {
  it("50'li sayfa sayısı", () => {
    expect(pageCount(0)).toBe(1);
    expect(pageCount(50)).toBe(1);
    expect(pageCount(51)).toBe(2);
    expect(pageCount(881)).toBe(18);
  });
  it("sayfa numarasını sınırlar", () => {
    expect(clampPage(undefined, 120)).toBe(1);
    expect(clampPage("abc", 120)).toBe(1);
    expect(clampPage("0", 120)).toBe(1);
    expect(clampPage("2", 120)).toBe(2);
    expect(clampPage("99", 120)).toBe(3);
  });
});

describe("seçimler", () => {
  const items = [
    { id: 1, state: "unknown" as const },
    { id: 2, state: "known" as const },
    { id: 3, state: "locked" as const },
  ];

  it("ilk seçimler mevcut durumdan gelir, kilitliler yok", () => {
    expect(initialChoices(items)).toEqual({ 1: "unknown", 2: "known" });
  });

  it("hepsini biliyorum / bilmiyorum kilitlilere dokunmaz", () => {
    expect(setAll(items, "known")).toEqual({ 1: "known", 2: "known" });
    expect(setAll(items, "unknown")).toEqual({ 1: "unknown", 2: "unknown" });
  });

  it("yalnızca değişenler kaydedilir", () => {
    expect(diffChoices(items, { 1: "known", 2: "known" })).toEqual({ known: [1], unknown: [] });
    expect(diffChoices(items, { 1: "unknown", 2: "unknown" })).toEqual({ known: [], unknown: [2] });
    expect(diffChoices(items, {})).toEqual({ known: [], unknown: [] });
  });
});

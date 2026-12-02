import { describe, expect, it } from "vitest";
import {
  clampPage,
  diffChoices,
  initialChoices,
  nextSavedPage,
  pageCount,
  placementState,
  placementStatus,
  resumePage,
  setAll,
} from "./placement";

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

describe("devam (SPEC 5.2)", () => {
  it("kaydedilmiş sayfa varsa oradan devam eder", () => {
    expect(resumePage(3, null, 18)).toBe(3);
    expect(resumePage(40, null, 18)).toBe(18);
    expect(resumePage(0, null, 18)).toBe(1);
  });
  it("eski kayıt: en ileri 'known' kelimenin sayfasından sonraki sayfa", () => {
    expect(resumePage(null, null, 18)).toBe(1);
    expect(resumePage(null, 50, 18)).toBe(2);
    expect(resumePage(null, 51, 18)).toBe(3);
    expect(resumePage(null, 100, 18)).toBe(3);
    expect(resumePage(null, 900, 18)).toBe(18);
  });
  it("geri gidince kaldığı sayfa azalmaz", () => {
    expect(nextSavedPage(null, 1, 18)).toBe(1);
    expect(nextSavedPage(3, 1, 18)).toBe(3);
    expect(nextSavedPage(3, 4, 18)).toBe(4);
    expect(nextSavedPage(18, 19, 18)).toBe(18);
  });
  it("durum: başlanmadı, devam, tamamlandı", () => {
    expect(placementStatus({ completedAt: null, savedPage: null, lastKnownIndex: null, total: 881 })).toEqual({
      completed: false,
      started: false,
      nextPage: 1,
      donePages: 0,
      pages: 18,
    });
    // Gerçek hesaptaki durum: 1. ve 2. sayfada işaret var, sayfa kaydı yok.
    expect(placementStatus({ completedAt: null, savedPage: null, lastKnownIndex: 97, total: 881 })).toMatchObject({
      started: true,
      nextPage: 3,
      donePages: 2,
    });
    expect(placementStatus({ completedAt: "2026-12-02T10:00:00Z", savedPage: 18, lastKnownIndex: 5, total: 881 })).toMatchObject({
      completed: true,
      donePages: 18,
    });
  });
});

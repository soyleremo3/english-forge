import { describe, expect, it } from "vitest";
import {
  applyGermanXp,
  DE_EXTRA_XP_CAP,
  EMPTY_GERMAN_PROGRESS,
  type GermanProgress,
  germanTaskDone,
  parseGermanProgress,
  tomorrowExtraLoad,
} from "./task";

// Almanca görevi (docs/DE_SPEC.md 9).

const ctx = { dueCount: 0, reviewCap: 40, dailyNew: 5 };
const plan = (groups: number[][], completed: number[]) => ({ groups, completed });
const p = (patch: Partial<GermanProgress>): GermanProgress => ({ ...EMPTY_GERMAN_PROGRESS, ...patch });

describe("germanTaskDone: iş miktarı", () => {
  it("yeni kelimeler + tekrar + alıştırma bitince tamam", () => {
    expect(germanTaskDone(p({ plan: plan([[1, 2, 3, 4, 5]], [0]), practiced: true }), ctx)).toBe(true);
  });

  it("alıştırma yapılmadıysa tamam değil", () => {
    expect(germanTaskDone(p({ plan: plan([[1]], [0]) }), ctx)).toBe(false);
  });

  it("yeni kelime grubu bitmediyse tamam değil", () => {
    expect(germanTaskDone(p({ plan: plan([[1], [2]], [0]), practiced: true }), ctx)).toBe(false);
  });

  it("plan boşsa (kuyruk bitti ya da günlük 0) yeni kelime ölçütü sayılmaz", () => {
    expect(germanTaskDone(p({ plan: plan([], []), practiced: true }), ctx)).toBe(true);
    expect(germanTaskDone(p({ practiced: true }), { ...ctx, dailyNew: 0 })).toBe(true);
    expect(germanTaskDone(p({ practiced: true }), ctx)).toBe(false);
  });

  it("vadesi gelen tekrar varken tamam değil; sınır dolunca tamam", () => {
    const base = p({ plan: plan([[1]], [0]), practiced: true });
    expect(germanTaskDone(base, { ...ctx, dueCount: 3 })).toBe(false);
    expect(germanTaskDone({ ...base, reviewsDone: 40 }, { ...ctx, dueCount: 3 })).toBe(true);
  });
});

describe("applyGermanXp", () => {
  it("görev bitmeden tam XP; görevi bitiren işte +20 bir kez", () => {
    const before = p({ plan: plan([[1]], [0]) });
    const after = { ...before, practiced: true };
    const r = applyGermanXp(before, after, 30, ctx);
    expect(r.xp).toBe(50);
    expect(r.progress).toMatchObject({ done: true, finishXp: true });
    // Aynı iş tekrar gelirse bitiş XP'si yeniden verilmez (görev artık bitti: ek çalışma).
    const again = applyGermanXp(r.progress, r.progress, 30, ctx);
    expect(again.xp).toBe(30);
    expect(again.progress.extraXp).toBe(30);
  });

  it("ek çalışma XP'si günlük 100 ile sınırlı", () => {
    const done = p({ done: true, finishXp: true, extraXp: 90 });
    const r = applyGermanXp(done, done, 30, ctx);
    expect(r.xp).toBe(10);
    expect(r.progress.extraXp).toBe(DE_EXTRA_XP_CAP);
    expect(applyGermanXp(r.progress, r.progress, 30, ctx).xp).toBe(0);
  });

  it("sayaç: öğrenilen yeni kelime + tekrar", () => {
    const before = p({ plan: plan([[1, 2], [3]], []) });
    const after = { ...before, plan: plan([[1, 2], [3]], [0]), reviewsDone: 4 };
    expect(applyGermanXp(before, after, 20, ctx).progress.count).toBe(6);
  });
});

describe("tomorrowExtraLoad", () => {
  it("a = n, b = ⌈n(1 + 2 × Bilemedim oranı)⌉", () => {
    expect(tomorrowExtraLoad(5, 0)).toEqual({ min: 5, max: 5 });
    expect(tomorrowExtraLoad(5, 0.2)).toEqual({ min: 5, max: 7 });
    expect(tomorrowExtraLoad(5, 2)).toEqual({ min: 5, max: 15 });
    expect(tomorrowExtraLoad(5, Number.NaN)).toEqual({ min: 5, max: 5 });
  });
});

describe("parseGermanProgress", () => {
  it("bozuk kayıt boş ilerlemeye düşer", () => {
    expect(parseGermanProgress({ done: "x" })).toEqual(EMPTY_GERMAN_PROGRESS);
    expect(parseGermanProgress(undefined)).toEqual(EMPTY_GERMAN_PROGRESS);
  });
});

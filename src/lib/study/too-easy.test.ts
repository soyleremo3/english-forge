import { describe, expect, it } from "vitest";
import { RESET_CARD_FIELDS } from "@/lib/word-bank";
import {
  easyStats,
  QUICK_CHECK,
  quickCheckOffer,
  quickCheckOutcome,
  snoozeUntil,
  tooEasyPatch,
  undoTooEasyPatch,
} from "./too-easy";

const now = new Date("2026-12-05T10:00:00Z");

describe("tooEasyPatch / undoTooEasyPatch (SPEC 5.2b)", () => {
  it("known yapar, önceki durumu saklar, FSRS alanlarına dokunmaz", () => {
    const patch = tooEasyPatch({ status: "review", status_before_known: null }, now);
    expect(patch).toEqual({
      status: "known",
      known_reason: "too_easy",
      known_at: now.toISOString(),
      status_before_known: "review",
    });
    expect(Object.keys(patch ?? {})).not.toContain("stability");
    expect(Object.keys(patch ?? {})).not.toContain("due");
  });

  it("zaten known ise değişiklik yok", () => {
    expect(tooEasyPatch({ status: "known", status_before_known: null }, now)).toBeNull();
  });

  it("seçilen sebebi yazar (yeni kelime kartı: already_known)", () => {
    expect(tooEasyPatch({ status: "new", status_before_known: null }, now, "already_known")).toMatchObject({
      known_reason: "already_known",
      status_before_known: "new",
    });
  });

  it("geri al: önceki duruma aynen döner (kart kaldığı yerden devam eder)", () => {
    expect(undoTooEasyPatch({ status: "known", status_before_known: "learning" })).toEqual({
      status: "learning",
      known_reason: null,
      known_at: null,
      status_before_known: null,
    });
  });

  it("geri al: önceki durum bilinmiyorsa sıfırlama gibi davranır", () => {
    expect(undoTooEasyPatch({ status: "known", status_before_known: null })).toEqual({
      ...RESET_CARD_FIELDS,
      known_reason: null,
      known_at: null,
      status_before_known: null,
    });
  });

  it("known olmayan kelimede geri al bir şey yapmaz", () => {
    expect(undoTooEasyPatch({ status: "review", status_before_known: null })).toBeNull();
  });
});

const easy = (n: number, other: number) => [
  ...Array.from({ length: n }, () => ({ known_reason: "too_easy" })),
  ...Array.from({ length: other }, () => ({ known_reason: null })),
];

describe("hızlı kontrol önerisi (SPEC 5.2a)", () => {
  const base = { placementCompleted: true, snoozeUntil: null, today: "2026-12-05", roundsToday: 0 };

  it("son 16 kelimenin en az 10'u kolaysa önerir", () => {
    expect(quickCheckOffer({ ...base, recent: easy(10, 6) })).toBe("offer");
    expect(quickCheckOffer({ ...base, recent: easy(9, 7) })).toBe("none");
  });

  it("yalnızca son 16 kelimeye bakar", () => {
    expect(easyStats([...easy(0, 16), ...easy(16, 0)])).toEqual({ easy: 0, total: 16 });
    expect(easyStats(easy(20, 0))).toEqual({ easy: 16, total: 16 });
  });

  it("'zaten biliyorum' da kolay sayılır; seviye tespiti ve hızlı kontrol sayılmaz", () => {
    const recent = [
      ...easy(5, 0),
      ...Array.from({ length: 5 }, () => ({ known_reason: "already_known" })),
      ...Array.from({ length: 6 }, () => ({ known_reason: "placement" })),
    ];
    expect(easyStats(recent)).toEqual({ easy: 10, total: 16 });
  });

  it("pencerede 8'den az kelime varsa önermez; 8 kelimede %60 = 5", () => {
    expect(quickCheckOffer({ ...base, recent: easy(7, 0) })).toBe("none");
    expect(quickCheckOffer({ ...base, recent: easy(5, 3) })).toBe("offer");
    expect(quickCheckOffer({ ...base, recent: easy(4, 4) })).toBe("none");
  });

  it("seviye tespiti bitmemişse önce seviye tespiti", () => {
    expect(quickCheckOffer({ ...base, placementCompleted: false, recent: easy(16, 0) })).toBe("placement_first");
  });

  it("ertelendiyse (bugün dahil) ve günde 5 turdan sonra önermez", () => {
    expect(quickCheckOffer({ ...base, snoozeUntil: "2026-12-05", recent: easy(16, 0) })).toBe("none");
    expect(quickCheckOffer({ ...base, snoozeUntil: "2026-12-04", recent: easy(16, 0) })).toBe("offer");
    expect(quickCheckOffer({ ...base, roundsToday: QUICK_CHECK.maxRoundsPerDay, recent: easy(16, 0) })).toBe("none");
  });

  it("tur sonucu: 16+/20 → bir tur daha; 8'den az → 7 gün dur; arası → bitti", () => {
    expect(quickCheckOutcome(16, 20, 1, "2026-12-05")).toEqual({ next: "more" });
    expect(quickCheckOutcome(15, 20, 1, "2026-12-05")).toEqual({ next: "done" });
    expect(quickCheckOutcome(7, 20, 1, "2026-12-05")).toEqual({ next: "stop", snoozeUntil: "2026-12-11" });
    expect(quickCheckOutcome(20, 20, 5, "2026-12-05")).toEqual({ next: "done" });
    expect(quickCheckOutcome(12, 12, 1, "2026-12-05")).toEqual({ next: "done" });
  });

  it("'Şimdi değil' bugün dahil 3 gün erteler", () => {
    expect(snoozeUntil("2026-12-05")).toBe("2026-12-07");
  });
});

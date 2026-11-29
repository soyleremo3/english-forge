import { describe, expect, it } from "vitest";
import { firstReview, nextReview, recallProbability, reviewedToday } from "./fsrs";
import type { TimeConfig } from "./time";

const tc: TimeConfig = { timeZone: "Europe/Istanbul", dayStartHour: 4 };
const opts = { retention: 0.9, timeConfig: tc, fuzz: false };
const at = (local: string) => new Date(`${local}+03:00`);
const DAY = 24 * 60 * 60 * 1000;

describe("firstReview", () => {
  it("Good da Again de ertesi çalışma gününün başında vadelenir", () => {
    const now = at("2026-11-25T15:00:00");
    const good = firstReview(now, "good", opts);
    const again = firstReview(now, "again", opts);
    // 2026-11-26 04:00 İstanbul = 01:00 UTC
    expect(good.due).toBe("2026-11-26T01:00:00.000Z");
    expect(again.due).toBe("2026-11-26T01:00:00.000Z");
    expect(good.scheduled_days).toBe(1);
    expect(again.scheduled_days).toBe(1);
  });

  it("gece 23:30'da da 02:00'de de 'ertesi gün' çalışma gününe göre hesaplanır", () => {
    // 23:30 → çalışma günü 25 Kasım → vade 26 Kasım 04:00
    expect(firstReview(at("2026-11-25T23:30:00"), "good", opts).due).toBe("2026-11-26T01:00:00.000Z");
    // 02:00 hâlâ 25 Kasım'a sayılır → vade yine 26 Kasım 04:00
    expect(firstReview(at("2026-11-26T02:00:00"), "again", opts).due).toBe("2026-11-26T01:00:00.000Z");
  });

  it("hafıza durumu FSRS'ten gelir: Good, Again'den daha kararlı", () => {
    const now = at("2026-11-25T15:00:00");
    const good = firstReview(now, "good", opts);
    const again = firstReview(now, "again", opts);
    expect(good.stability).toBeGreaterThan(again.stability);
    expect(good.reps).toBe(1);
    expect(again.lapses).toBe(0);
    expect(good.last_review).toBe(now.toISOString());
  });
});

describe("nextReview", () => {
  it("ikinci tekrardan itibaren FSRS aralığı geçerli (ertesi güne zorlanmaz)", () => {
    const first = firstReview(at("2026-11-25T15:00:00"), "good", opts);
    const secondAt = at("2026-11-26T10:00:00");
    const second = nextReview(first, secondAt, "good", opts);
    const days = (new Date(second.due).getTime() - secondAt.getTime()) / DAY;
    expect(days).toBeGreaterThan(1);
    expect(second.scheduled_days).toBeGreaterThan(1);
    expect(second.reps).toBe(2);
  });

  it("Again bile kartı aynı gün yeniden vadeye sokmaz (en erken ertesi gün 04:00)", () => {
    const first = firstReview(at("2026-11-25T15:00:00"), "good", opts);
    const secondAt = at("2026-11-26T10:00:00");
    const again = nextReview(first, secondAt, "again", opts);
    expect(new Date(again.due).getTime()).toBeGreaterThanOrEqual(new Date("2026-11-27T01:00:00.000Z").getTime());
  });

  it("reviewedToday: çalışma gününe göre (04:00 sınırı)", () => {
    expect(reviewedToday("2026-11-26T07:00:00.000Z", at("2026-11-26T22:00:00"), tc)).toBe(true);
    // 25 Kasım 23:00'teki tekrar, 26 Kasım 02:00'de hâlâ aynı gün
    expect(reviewedToday(at("2026-11-25T23:00:00").toISOString(), at("2026-11-26T02:00:00"), tc)).toBe(true);
    expect(reviewedToday(at("2026-11-25T23:00:00").toISOString(), at("2026-11-26T05:00:00"), tc)).toBe(false);
    expect(reviewedToday(null, at("2026-11-26T05:00:00"), tc)).toBe(false);
  });

  it("ikinci tekrarda Again, Good'dan kısa aralık verir ve hata sayısını artırır", () => {
    const first = firstReview(at("2026-11-25T15:00:00"), "good", opts);
    const secondAt = at("2026-11-26T10:00:00");
    const good = nextReview(first, secondAt, "good", opts);
    const again = nextReview(first, secondAt, "again", opts);
    expect(new Date(again.due).getTime()).toBeLessThan(new Date(good.due).getTime());
    expect(again.lapses).toBe(1);
  });
});

describe("recallProbability", () => {
  const opts = { retention: 0.9, fuzz: false };
  it("hiç değerlendirilmemiş kartta null", () => {
    const card = firstReview(new Date("2026-11-29T10:00:00Z"), "good", opts);
    expect(recallProbability({ ...card, reps: 0, last_review: null }, new Date(), opts)).toBeNull();
  });
  it("zaman geçtikçe azalır, 0–1 arasında", () => {
    const t0 = new Date("2026-11-29T10:00:00Z");
    const card = firstReview(t0, "good", opts);
    const soon = recallProbability(card, new Date("2026-11-30T10:00:00Z"), opts);
    const later = recallProbability(card, new Date("2027-01-29T10:00:00Z"), opts);
    expect(soon).not.toBeNull();
    expect(later).not.toBeNull();
    expect(soon as number).toBeGreaterThan(later as number);
    expect(soon as number).toBeLessThanOrEqual(1);
    expect(later as number).toBeGreaterThan(0);
  });
});

import { describe, expect, it } from "vitest";
import { aiDailyLimit, DEFAULT_AI_DAILY_LIMIT } from "./ai-budget";

describe("aiDailyLimit", () => {
  it("ortam değişkenini okur, bozuksa varsayılan 150", () => {
    expect(aiDailyLimit("40")).toBe(40);
    expect(aiDailyLimit(undefined)).toBe(DEFAULT_AI_DAILY_LIMIT);
    expect(aiDailyLimit("")).toBe(150);
    expect(aiDailyLimit("0")).toBe(150);
    expect(aiDailyLimit("abc")).toBe(150);
  });
});

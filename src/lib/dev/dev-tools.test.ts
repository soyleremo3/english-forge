import { describe, expect, it } from "vitest";
import { isAutomationEmail, isDevToolsEnabled, isTestEmail, parseDayOffset, resolveAiMockMode, resolveGutenbergMock, resolveOembedMock, shiftDays } from "./dev-tools";

describe("isDevToolsEnabled", () => {
  it("yalnızca development ortamında açık", () => {
    expect(isDevToolsEnabled({ NODE_ENV: "development" })).toBe(true);
    expect(isDevToolsEnabled({ NODE_ENV: "production" })).toBe(false);
    expect(isDevToolsEnabled({ NODE_ENV: "test" })).toBe(false);
    expect(isDevToolsEnabled({})).toBe(false);
  });
});

describe("isTestEmail", () => {
  it("+test ekli adresi test kullanıcısı sayar", () => {
    expect(isTestEmail("ad+test@gmail.com")).toBe(true);
    expect(isTestEmail(" Ad+TEST@gmail.com ")).toBe(true);
    expect(isTestEmail("ad+e2e@gmail.com")).toBe(true);
  });

  it("gerçek ve diğer + ekli adresleri test saymaz", () => {
    expect(isTestEmail("ad@gmail.com")).toBe(false);
    expect(isTestEmail("ad+work@gmail.com")).toBe(false);
    expect(isTestEmail("ad+testing@gmail.com")).toBe(false);
    expect(isTestEmail(null)).toBe(false);
  });
});

describe("isAutomationEmail", () => {
  it("yalnızca +e2e adresini otomasyon hesabı sayar", () => {
    expect(isAutomationEmail("ad+e2e@gmail.com")).toBe(true);
    expect(isAutomationEmail(" AD+E2E@gmail.com")).toBe(true);
    expect(isAutomationEmail("ad+test@gmail.com")).toBe(false);
    expect(isAutomationEmail("ad@gmail.com")).toBe(false);
    expect(isAutomationEmail(null)).toBe(false);
  });
});

describe("parseDayOffset", () => {
  it("geçerli gün sayısını okur", () => {
    expect(parseDayOffset("3")).toBe(3);
    expect(parseDayOffset("0")).toBe(0);
  });

  it("geçersiz, negatif ya da boş değerde 0", () => {
    expect(parseDayOffset(undefined)).toBe(0);
    expect(parseDayOffset("abc")).toBe(0);
    expect(parseDayOffset("-2")).toBe(0);
    expect(parseDayOffset("1.5")).toBe(0);
  });

  it("üst sınırı aşmaz", () => {
    expect(parseDayOffset("99999")).toBe(3650);
  });
});

describe("shiftDays", () => {
  it("anı gün sayısı kadar ileri alır", () => {
    expect(shiftDays(new Date("2026-11-25T10:00:00Z"), 2).toISOString()).toBe("2026-11-27T10:00:00.000Z");
  });
});

describe("resolveAiMockMode", () => {
  it("production'da her zaman kapalı", () => {
    expect(resolveAiMockMode("ok", { NODE_ENV: "production", AI_MOCK: "ok" })).toBeNull();
  });

  it("önce ortam değişkeni, sonra yalnızca development'ta çerez", () => {
    expect(resolveAiMockMode(undefined, { NODE_ENV: "test", AI_MOCK: "ok" })).toBe("ok");
    expect(resolveAiMockMode("fail", { NODE_ENV: "development", AI_MOCK: "ok" })).toBe("ok");
    expect(resolveAiMockMode("fail", { NODE_ENV: "development" })).toBe("fail");
    expect(resolveAiMockMode("ok", { NODE_ENV: "test" })).toBeNull();
    expect(resolveAiMockMode("baska", { NODE_ENV: "development" })).toBeNull();
  });
});

describe("resolveGutenbergMock", () => {
  it("production'da her zaman kapalı", () => {
    expect(resolveGutenbergMock("1", { NODE_ENV: "production", GUTENBERG_MOCK: "1" })).toBe(false);
  });

  it("ortam değişkeni ya da yalnızca development'ta çerez", () => {
    expect(resolveGutenbergMock(undefined, { NODE_ENV: "test", GUTENBERG_MOCK: "1" })).toBe(true);
    expect(resolveGutenbergMock("1", { NODE_ENV: "development" })).toBe(true);
    expect(resolveGutenbergMock("1", { NODE_ENV: "test" })).toBe(false);
    expect(resolveGutenbergMock("0", { NODE_ENV: "development" })).toBe(false);
  });
});

describe("resolveOembedMock (SPEC 8.2)", () => {
  it("production'da her zaman kapalı", () => {
    expect(resolveOembedMock("1", { NODE_ENV: "production", OEMBED_MOCK: "1" })).toBe(false);
  });

  it("ortam değişkeni ya da yalnızca next dev'de çerez", () => {
    expect(resolveOembedMock(undefined, { NODE_ENV: "test", OEMBED_MOCK: "1" })).toBe(true);
    expect(resolveOembedMock("1", { NODE_ENV: "development" })).toBe(true);
    expect(resolveOembedMock("1", { NODE_ENV: "test" })).toBe(false);
    expect(resolveOembedMock("0", { NODE_ENV: "development" })).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { tr } from "@/i18n/tr";
import { aiFailText, isAiFailReason } from "./ai-fail-text";

describe("aiFailText (SPEC 7.1)", () => {
  it("her sebebin ayrı ve anlaşılır bir metni var", () => {
    const reasons = [
      "disabled",
      "budget",
      "quota",
      "busy",
      "timeout",
      "network",
      "billing",
      "config",
      "invalid_request",
      "bad_output",
      "unavailable",
    ] as const;
    const texts = reasons.map((r) => aiFailText(r));
    expect(new Set(texts).size).toBe(reasons.length);
    expect(aiFailText("quota")).toContain("Google");
    expect(aiFailText("budget")).toContain("Uygulamanın");
    expect(aiFailText("network")).toContain("bağlantı");
    expect(aiFailText("billing")).toContain("ücretsiz kullanımı kapattı");
  });

  it("ekranın ek cümlesini sona ekler, bilinmeyen sebebi 'unavailable' sayar", () => {
    expect(aiFailText("busy", "Cümlelerin kaydedildi.")).toBe(`${tr.ai.fail.busy} Cümlelerin kaydedildi.`);
    expect(aiFailText("invalid")).toBe(tr.ai.fail.unavailable);
    expect(aiFailText(undefined)).toBe(tr.ai.fail.unavailable);
    expect(isAiFailReason("quota")).toBe(true);
    expect(isAiFailReason("other")).toBe(false);
  });
});

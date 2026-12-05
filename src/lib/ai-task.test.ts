import { APICallError } from "ai";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { fakeSupabase } from "@/test/fake-supabase";

const generateText = vi.fn();
vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("ai")>();
  return { ...actual, generateText: (...args: unknown[]) => generateText(...args) };
});
vi.mock("@ai-sdk/google", () => ({ google: (name: string) => ({ modelId: name }) }));
vi.mock("@/lib/dev/ai-mock", () => ({ getAiMockMode: async () => null }));

const { runAiTask } = await import("./ai-task");

const schema = z.object({ word: z.string() });
const now = new Date("2026-11-30T12:00:00Z");

function base(db: ReturnType<typeof fakeSupabase>) {
  return {
    supabase: db.client,
    userId: "u1",
    now,
    aiEnabled: true,
    feature: "test",
    schema,
    system: "s",
    prompt: "p",
    mock: () => ({ word: "sahte" }),
  };
}

describe("runAiTask", () => {
  it("yapay zekâ kapalıysa hiç çağırmaz", async () => {
    const db = fakeSupabase();
    expect(await runAiTask({ ...base(db), aiEnabled: false, mockMode: "ok" })).toEqual({ ok: false, reason: "disabled" });
    expect(db.inserts).toEqual([]);
  });

  it("günlük bütçe doluysa 'budget' döner ve istek yapmaz", async () => {
    const db = fakeSupabase({ usedToday: 150 });
    expect(await runAiTask({ ...base(db), mockMode: "ok" })).toEqual({ ok: false, reason: "budget" });
    expect(db.inserts).toEqual([]);
  });

  it("sahte mod: cevap döner ve ai_usage'a yazılır", async () => {
    const db = fakeSupabase({ usedToday: 3 });
    const res = await runAiTask({ ...base(db), mockMode: "ok" });
    expect(res).toEqual({ ok: true, data: { word: "sahte" }, model: "mock" });
    expect(db.inserts).toEqual([
      { table: "ai_usage", row: expect.objectContaining({ user_id: "u1", feature: "test", model: "mock", ok: true, day: "2026-11-30" }) },
    ]);
    expect(generateText).not.toHaveBeenCalled();
  });

  it("sahte hata modu: 'unavailable' + başarısız ai_usage kaydı", async () => {
    const db = fakeSupabase();
    expect(await runAiTask({ ...base(db), mockMode: "fail" })).toEqual({ ok: false, reason: "unavailable" });
    expect(db.inserts).toEqual([{ table: "ai_usage", row: expect.objectContaining({ ok: false }) }]);
  });

  it("gerçek modda Gemini hatası atılmaz, 'unavailable' döner", async () => {
    process.env.GEMINI_MODELS = "lite";
    generateText.mockRejectedValueOnce(new Error("boom"));
    const db = fakeSupabase();
    expect(await runAiTask({ ...base(db), mockMode: null })).toEqual({ ok: false, reason: "unavailable" });
    expect(generateText).toHaveBeenCalledTimes(1);
  });

  it("otomasyon (+e2e) hesabı sahte mod yoksa Gemini'ye hiç ulaşmaz", async () => {
    generateText.mockClear();
    const db = fakeSupabase({ email: "ad+e2e@gmail.com" });
    expect(await runAiTask({ ...base(db), mockMode: null })).toEqual({ ok: false, reason: "unavailable" });
    expect(generateText).not.toHaveBeenCalled();
    expect(db.inserts).toEqual([]);
  });

  it("sahte kota modu: 'quota' + ai_usage'a sebep 'quota' yazılır", async () => {
    const db = fakeSupabase();
    expect(await runAiTask({ ...base(db), mockMode: "quota" })).toEqual({ ok: false, reason: "quota" });
    expect(db.inserts).toEqual([{ table: "ai_usage", row: expect.objectContaining({ ok: false, reason: "quota", status_code: null }) }]);
  });

  it("gerçek modda sebep ve HTTP kodu ai_usage'a yazılır, kullanıcıya doğru sebep döner", async () => {
    process.env.GEMINI_MODELS = "lite,flash";
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const api = (statusCode: number) => new APICallError({ message: "x", url: "u", requestBodyValues: {}, statusCode });
    generateText.mockReset();
    generateText.mockRejectedValueOnce(api(429)).mockRejectedValueOnce(api(429));
    let db = fakeSupabase();
    expect(await runAiTask({ ...base(db), mockMode: null, prompt: "GIZLI_ISTEM" })).toEqual({ ok: false, reason: "quota" });
    expect(db.inserts.map((i) => i.row)).toEqual([
      expect.objectContaining({ model: "lite", ok: false, reason: "quota", status_code: 429 }),
      expect.objectContaining({ model: "flash", ok: false, reason: "quota", status_code: 429 }),
    ]);
    // Sunucu logu tek satır; istem metni ve anahtar yazılmaz.
    expect(warn).toHaveBeenCalledWith("[ai] test lite quota 429");
    expect(JSON.stringify(warn.mock.calls)).not.toContain("GIZLI_ISTEM");

    generateText.mockReset();
    generateText.mockRejectedValueOnce(api(429)).mockRejectedValueOnce(api(404));
    db = fakeSupabase();
    expect(await runAiTask({ ...base(db), mockMode: null })).toEqual({ ok: false, reason: "config" });

    // 403 + ücretsiz katman kapalı → "billing"; Google'ın mesajı ai_usage.error_message'a yazılır.
    generateText.mockReset();
    const billing = () =>
      new APICallError({
        message: "x",
        url: "u",
        requestBodyValues: {},
        statusCode: 403,
        responseBody: '{"error":{"message":"The Gemini API free tier is not available for this project.","status":"PERMISSION_DENIED"}}',
      });
    generateText.mockRejectedValueOnce(billing()).mockRejectedValueOnce(billing());
    db = fakeSupabase();
    expect(await runAiTask({ ...base(db), mockMode: null })).toEqual({ ok: false, reason: "billing" });
    expect(db.inserts[0]?.row).toEqual(
      expect.objectContaining({
        reason: "billing",
        status_code: 403,
        error_message: "The Gemini API free tier is not available for this project.",
      }),
    );

    // 400 (kota dışı) → "invalid_request"
    generateText.mockReset();
    generateText.mockRejectedValueOnce(api(400)).mockRejectedValueOnce(api(400));
    db = fakeSupabase();
    expect(await runAiTask({ ...base(db), mockMode: null })).toEqual({ ok: false, reason: "invalid_request" });

    generateText.mockReset();
    generateText.mockRejectedValueOnce(new TypeError("fetch failed")).mockRejectedValueOnce(new TypeError("fetch failed"));
    db = fakeSupabase();
    expect(await runAiTask({ ...base(db), mockMode: null })).toEqual({ ok: false, reason: "network" });
    warn.mockRestore();
  });

  it("otomasyon hesabı sahte modda çalışır", async () => {
    const db = fakeSupabase({ email: "ad+e2e@gmail.com" });
    expect(await runAiTask({ ...base(db), mockMode: "ok" })).toMatchObject({ ok: true, model: "mock" });
  });
});

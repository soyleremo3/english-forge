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

  it("otomasyon hesabı sahte modda çalışır", async () => {
    const db = fakeSupabase({ email: "ad+e2e@gmail.com" });
    expect(await runAiTask({ ...base(db), mockMode: "ok" })).toMatchObject({ ok: true, model: "mock" });
  });
});

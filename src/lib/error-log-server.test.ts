import { describe, expect, it, vi } from "vitest";
import { fakeSupabase } from "@/test/fake-supabase";

vi.mock("server-only", () => ({}));
const { logErrors } = await import("./error-log-server");

const now = new Date("2026-11-30T12:00:00Z");

describe("logErrors", () => {
  it("hataları tek RPC çağrısıyla yazar (aynı hata sayacı veritabanında artar)", async () => {
    const db = fakeSupabase();
    const items = [{ original: "a apple", corrected: "an apple", category: "article" as const, rule_tr: "r", example: "I eat a apple." }];
    expect(await logErrors(db.client, "journal", items, now)).toBe(true);
    expect(db.rpcs).toEqual([{ fn: "log_errors", args: { p_source: "journal", p_items: items, p_now: now.toISOString() } }]);
  });

  it("hata yoksa istek yapmaz", async () => {
    const db = fakeSupabase();
    expect(await logErrors(db.client, "sentence", [], now)).toBe(true);
    expect(db.rpcs).toEqual([]);
  });
});

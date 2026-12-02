import { describe, expect, it } from "vitest";
import { appendNote } from "./deck-note";

describe("appendNote", () => {
  it("kaynağa göre önek", () => {
    expect(appendNote(null, "A cat sat.", "book")).toBe("📖 A cat sat.");
    expect(appendNote(null, "A cat sat.", "video")).toBe("🎬 A cat sat.");
    expect(appendNote(null, "A cat sat.", "manual", "Günlük")).toBe("📝 Günlük: A cat sat.");
    expect(appendNote(null, "A cat sat.", "manual")).toBe("📝 A cat sat.");
  });
  it("aynı cümle bir daha eklenmez, yeni cümle alt satıra", () => {
    expect(appendNote("📖 A cat sat.", "A cat sat.", "manual", "Kart")).toBe("📖 A cat sat.");
    expect(appendNote("📖 A cat sat.", "Dogs run.", "manual", "Kart")).toBe("📖 A cat sat.\n📝 Kart: Dogs run.");
  });
  it("en fazla 2000 karakter (eskiler kırpılır)", () => {
    const long = "x".repeat(1990);
    expect(appendNote(long, "New one.", "book").length).toBe(2000);
  });
});

import { describe, expect, it } from "vitest";
import { isUnchanged, tokenize, wordDiff } from "./word-diff";

describe("wordDiff", () => {
  it("aynı metinde fark yok", () => {
    const d = wordDiff("I like apples.", "I  like apples.");
    expect(d).toEqual([{ type: "equal", text: "I like apples." }]);
    expect(isUnchanged(d)).toBe(true);
  });

  it("değişen kelimeyi silinen + eklenen olarak gösterir", () => {
    expect(wordDiff("She go to school", "She goes to school.")).toEqual([
      { type: "equal", text: "She" },
      { type: "del", text: "go" },
      { type: "ins", text: "goes" },
      { type: "equal", text: "to" },
      { type: "del", text: "school" },
      { type: "ins", text: "school." },
    ]);
  });

  it("eklenen ve silinen kelimeler", () => {
    expect(wordDiff("I have a apple", "I have an apple")).toEqual([
      { type: "equal", text: "I have" },
      { type: "del", text: "a" },
      { type: "ins", text: "an" },
      { type: "equal", text: "apple" },
    ]);
    expect(wordDiff("I went school", "I went to school")).toEqual([
      { type: "equal", text: "I went" },
      { type: "ins", text: "to" },
      { type: "equal", text: "school" },
    ]);
  });

  it("boş metinler", () => {
    expect(tokenize("  ")).toEqual([]);
    expect(wordDiff("", "Hello there")).toEqual([{ type: "ins", text: "Hello there" }]);
    expect(wordDiff("Hello", "")).toEqual([{ type: "del", text: "Hello" }]);
  });
});

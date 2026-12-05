import { describe, expect, it } from "vitest";
import { tokenizeJava } from "./java-highlight";

describe("tokenizeJava", () => {
  it("anahtar sözcük, tür, dize, sayı ve yorumu ayırır; metin değişmez", () => {
    const line = 'for (int i = 0; i < s.length(); i++) { out += "a b"; } // not';
    const tokens = tokenizeJava(line);
    expect(tokens.map((t) => t.text).join("")).toBe(line);
    const kinds = (k: string) => tokens.filter((t) => t.kind === k).map((t) => t.text);
    expect(kinds("keyword")).toEqual(["for"]);
    expect(kinds("type")).toEqual(["int"]);
    expect(kinds("string")).toEqual(['"a b"']);
    expect(kinds("number")).toEqual(["0"]);
    expect(kinds("comment")).toEqual(["// not"]);
  });
  it("kaçışlı tırnak dizenin içinde kalır", () => {
    const tokens = tokenizeJava('String s = "a\\"b";');
    expect(tokens.find((t) => t.kind === "string")?.text).toBe('"a\\"b"');
  });
});

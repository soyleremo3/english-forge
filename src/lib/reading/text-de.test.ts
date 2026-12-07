import { describe, expect, it } from "vitest";
import { wordAt } from "./text";

// Almanca metinde dokunulan kelime (docs/DE_SPEC.md 10): ä ö ü ß kelimenin parçası.

describe("wordAt (de)", () => {
  it("umlautlu kelime bütün alınır", () => {
    const text = "Die Häuser sind groß.";
    expect(wordAt(text, 6, "de")).toEqual({ word: "Häuser", start: 4, end: 10 });
    expect(wordAt(text, 17, "de")?.word).toBe("groß");
  });

  it("İngilizce kural değişmedi: umlaut kelimeyi böler", () => {
    expect(wordAt("Die Häuser", 7)?.word).toBe("user");
  });
});

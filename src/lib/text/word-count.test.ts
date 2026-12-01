import { describe, expect, it } from "vitest";
import { countWords } from "./word-count";

// SPEC 9.1: IELTS'e yakın kelime sayma kuralı. Her satır kuralın bir örneği.
describe("countWords (IELTS'e yakın kural)", () => {
  it.each([
    ["", 0],
    ["   \n\t ", 0],
    ["The chart shows data.", 4],
    ["a well-known, long-term trend", 4], // tireli kelime 1
    ["about 2,500 people (25%) in 2010–2020", 6], // sayılar ve yüzde 1
    ["sales rose by 3.5 million", 5], // ondalık sayı 1
    ["I don't think so, e.g. here", 6], // kısaltmalar 1
    ["first - second — third ... fourth", 4], // tek başına tire/noktalama 0
    ["and/or", 1], // eğik çizgiyle bitişik 1
    ["Hello\n\nworld", 2], // paragraflar
    ["Çok güzel bir gün", 4], // Türkçe harfler
  ])("%j → %i", (text, n) => {
    expect(countWords(text)).toBe(n);
  });
});

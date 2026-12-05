import { describe, expect, it } from "vitest";
import { answer, currentQuestion, mainRoundFinished, mainScore, next, startSession } from "./session";

describe("pratik oturumu (AP_SPEC 5)", () => {
  it("ana tur, sonra yanlışlar ek turda; ek tur puanı değiştirmez", () => {
    let s = startSession(1, ["a", "b", "c"]);
    s = next(answer(s, 0, true));
    s = next(answer(s, 1, false));
    s = answer(s, 2, false);
    expect(mainRoundFinished(s)).toBe(true);
    s = next(s);
    expect(s.round).toBe(1);
    expect(s.items).toEqual(["b", "c"]);
    s = next(answer(s, 0, true));
    s = next(answer(s, 0, false));
    expect(s.round).toBe(2);
    expect(s.items).toEqual(["c"]);
    s = next(answer(s, 0, false));
    expect(s.done).toBe(true);
    expect(mainScore(s)).toEqual({ correct: 1, total: 3 });
  });

  it("hepsi doğruysa ek tur yok; bir soruya ikinci cevap yok sayılır", () => {
    let s = startSession(2, ["a"]);
    s = answer(s, 0, true);
    expect(answer(s, 1, false)).toBe(s);
    s = next(s);
    expect(s.done).toBe(true);
    expect(currentQuestion(s)).toBeNull();
  });

  it("cevap vermeden ilerlenemez", () => {
    const s = startSession(3, ["a", "b"]);
    expect(next(s)).toBe(s);
  });
});

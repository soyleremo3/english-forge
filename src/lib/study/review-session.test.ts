import { describe, expect, it } from "vitest";
import type { ReviewGrade } from "@/lib/fsrs";
import {
  createReviewSession,
  currentCard,
  isReviewSessionValid,
  isTypedCard,
  pendingOf,
  type ReviewSessionState,
  reviewReducer,
  shouldSubmit,
} from "./review-session";

const answer = (s: ReviewSessionState, grade: ReviewGrade) => reviewReducer(s, { type: "answer", grade });
const run = (s: ReviewSessionState, ...grades: ReviewGrade[]) => grades.reduce(answer, s);

describe("tekrar oturumu — ana tur", () => {
  it("kartları sırayla gösterir; her cevaptan sonra ön yüze döner", () => {
    let s = createReviewSession([1, 2, 3]);
    expect(currentCard(s)).toBe(1);
    s = reviewReducer(s, { type: "flip" });
    expect(s.flipped).toBe(true);
    s = answer(s, "good");
    expect(currentCard(s)).toBe(2);
    expect(s.flipped).toBe(false);
  });

  it("kart yoksa oturum baştan bitmiştir", () => {
    expect(createReviewSession([]).phase).toBe("done");
  });

  it("hepsi bilinirse ek tur olmadan biter", () => {
    const s = run(createReviewSession([1, 2]), "good", "easy");
    expect(s.phase).toBe("done");
    expect(s.firstGrades).toEqual({ 1: "good", 2: "easy" });
  });

  it("Hard bilinmiş sayılır, ek tura girmez", () => {
    const s = run(createReviewSession([1]), "hard");
    expect(s.phase).toBe("done");
  });
});

describe("tekrar oturumu — 'Bilemedim' ek turları", () => {
  it("Bilemedim denen kartlar ana turdan sonra yeniden gelir", () => {
    const s = run(createReviewSession([1, 2, 3]), "again", "good", "again");
    expect(s.phase).toBe("relearn");
    expect(s.relearn).toEqual([1, 3]);
    expect(currentCard(s)).toBe(1);
  });

  it("'Bildim' denene kadar döngüde kalır", () => {
    let s = run(createReviewSession([1, 2]), "again", "again"); // ek tur: [1, 2]
    s = answer(s, "again"); // 1 sona → [2, 1]
    expect(currentCard(s)).toBe(2);
    s = answer(s, "good"); // 2 çıktı → [1]
    expect(currentCard(s)).toBe(1);
    s = answer(s, "again"); // 1 yine kaldı → [1]
    expect(currentCard(s)).toBe(1);
    s = answer(s, "good");
    expect(s.phase).toBe("done");
  });

  it("ek turlar FSRS'i etkilemez: yalnızca kartın o günkü ilk cevabı kayıtlıdır", () => {
    let s = run(createReviewSession([1, 2]), "again", "good");
    const firstGrades = { ...s.firstGrades };
    expect(firstGrades).toEqual({ 1: "again", 2: "good" });

    // Ek turlarda 1 önce yine Bilemedim, sonra Bildim
    s = run(s, "again", "again", "good");
    expect(s.phase).toBe("done");
    expect(s.firstGrades).toEqual(firstGrades);
  });

  it("FSRS'e gönderim yalnızca ana turdaki ilk cevapta yapılır", () => {
    let s = createReviewSession([1, 2]);
    expect(shouldSubmit(s)).toBe(true);
    s = answer(s, "again");
    expect(shouldSubmit(s)).toBe(true); // kart 2, ilk cevap
    s = answer(s, "good");
    expect(s.phase).toBe("relearn");
    expect(shouldSubmit(s)).toBe(false); // ek tur
  });
});

describe("yeniden açılış", () => {
  it("ana tur boşsa bugünün 'Bilemedim' kartlarıyla ek turdan başlar", () => {
    const s = createReviewSession([], [7, 8]);
    expect(s.phase).toBe("relearn");
    expect(currentCard(s)).toBe(7);
  });

  it("ana turda olan kart ek tur listesine ikinci kez girmez", () => {
    expect(createReviewSession([1, 2], [2, 3]).relearn).toEqual([3]);
  });

  it("kayıtlı oturum: kalan kartlar oturumda ve verileri elde ise geçerli", () => {
    const s = run(createReviewSession([1, 2, 3]), "again");
    const known = new Set([1, 2, 3]);
    expect(isReviewSessionValid(s, [2, 3], known)).toBe(true); // 1 tekrar edildi, sunucu artık göndermiyor
    expect(isReviewSessionValid(s, [2, 3, 9], known)).toBe(false); // yeni kart gelmiş
    expect(isReviewSessionValid(s, [2, 3], new Set([2, 3]))).toBe(false); // 1'in verisi yok
  });
});

describe("yazılı sorular", () => {
  it("ana turda her 5. kart yazılı", () => {
    let s = createReviewSession([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    const typed: number[] = [];
    while (s.phase === "main") {
      if (isTypedCard(s, 5)) typed.push(currentCard(s) ?? -1);
      s = answer(s, "good");
    }
    expect(typed).toEqual([5, 10]);
  });

  it("0 ise hiç yazılı soru yok; ek turlar hep kart", () => {
    const s = createReviewSession([1, 2, 3]);
    expect(isTypedCard(s, 0)).toBe(false);
    const relearn = run(createReviewSession([1]), "again");
    expect(isTypedCard(relearn, 1)).toBe(false);
  });
});

describe("belirsiz yazılı cevaplar: ana tur sonunda toplu kontrol", () => {
  const defer = (s: ReviewSessionState, text: string) =>
    reviewReducer(s, { type: "answer", grade: "again", defer: { answer: text } });

  it("ertelenen kart FSRS'e gitmez; ana tur bitince kontrol fazı açılır", () => {
    let s = createReviewSession([1, 2, 3]);
    s = answer(s, "good");
    s = defer(s, "walk");
    expect(s.firstGrades).toEqual({ 1: "good" });
    expect(pendingOf(s)).toEqual([{ wordId: 2, answer: "walk" }]);
    expect(s.relearn).toEqual([]);
    s = answer(s, "again");
    expect(s.phase).toBe("checking");
    expect(currentCard(s)).toBeNull();
    expect(shouldSubmit(s)).toBe(false);
  });

  it("resolve: kabul → Good, ret → Again ve ek tura girer", () => {
    let s = createReviewSession([1, 2]);
    s = defer(s, "a");
    s = defer(s, "b");
    expect(s.phase).toBe("checking");
    s = reviewReducer(s, { type: "resolve", grades: { 1: "good", 2: "again" } });
    expect(s.firstGrades).toEqual({ 1: "good", 2: "again" });
    expect(s.relearn).toEqual([2]);
    expect(pendingOf(s)).toEqual([]);
    expect(s.phase).toBe("relearn");
  });

  it("hepsi kabul edilirse oturum biter; mevcut ek tur korunur", () => {
    let s = createReviewSession([1, 2]);
    s = answer(s, "again");
    s = defer(s, "x");
    s = reviewReducer(s, { type: "resolve", grades: { 2: "good" } });
    expect(s.relearn).toEqual([1]);
    expect(s.phase).toBe("relearn");

    let t = createReviewSession([5]);
    t = defer(t, "x");
    t = reviewReducer(t, { type: "resolve", grades: { 5: "good" } });
    expect(t.phase).toBe("done");
  });

  it("kontrol fazı dışında resolve hiçbir şey yapmaz; pending alanı olmayan eski kayıt geçerli", () => {
    const s = createReviewSession([1]);
    expect(reviewReducer(s, { type: "resolve", grades: { 1: "good" } })).toBe(s);
    const { pending: _p, ...legacy } = s;
    void _p;
    expect(isReviewSessionValid(legacy, [1], new Set([1]))).toBe(true);
    expect(pendingOf(legacy)).toEqual([]);
  });
});

describe("Çok kolay: remove / restore (SPEC 5.2b)", () => {
  it("ana turdaki şu anki kart çıkar, sıradaki gösterilir; FSRS'e bir şey yazılmaz", () => {
    let s = createReviewSession([1, 2, 3]);
    s = reviewReducer(s, { type: "flip" });
    s = reviewReducer(s, { type: "remove", wordId: 1 });
    expect(s.queue).toEqual([2, 3]);
    expect(currentCard(s)).toBe(2);
    expect(s.flipped).toBe(false);
    expect(s.firstGrades).toEqual({});
  });

  it("önceki kart çıkarılırsa konum kayar; son kart çıkarılırsa ana tur biter", () => {
    let s = answer(createReviewSession([1, 2, 3]), "good");
    s = reviewReducer(s, { type: "remove", wordId: 1 });
    expect(currentCard(s)).toBe(2);
    s = answer(s, "again");
    s = reviewReducer(s, { type: "remove", wordId: 3 });
    expect(s.phase).toBe("relearn");
    expect(currentCard(s)).toBe(2);
  });

  it("ek turdaki kart çıkarılırsa döngüden de çıkar; başka kart kalmazsa biter", () => {
    let s = answer(createReviewSession([1]), "again");
    expect(s.phase).toBe("relearn");
    s = reviewReducer(s, { type: "remove", wordId: 1 });
    expect(s.relearn).toEqual([]);
    expect(s.phase).toBe("done");
  });

  it("geri al: kart şu anki konuma döner; ana tur bittiyse sona eklenip oturum o karta döner", () => {
    let s = createReviewSession([1, 2, 3]);
    s = reviewReducer(s, { type: "remove", wordId: 1 });
    s = reviewReducer(s, { type: "restore", wordId: 1 });
    expect(s.queue).toEqual([1, 2, 3]);
    expect(currentCard(s)).toBe(1);

    let d = answer(createReviewSession([5]), "good");
    expect(d.phase).toBe("done");
    d = reviewReducer(d, { type: "restore", wordId: 6 });
    expect(d.phase).toBe("main");
    expect(currentCard(d)).toBe(6);
    expect(shouldSubmit(d)).toBe(true);
  });

  it("çıkarılan kart sayfa verisinde hâlâ olsa da oturum geçerli kalır", () => {
    const s = reviewReducer(createReviewSession([1, 2, 3]), { type: "remove", wordId: 2 });
    expect(isReviewSessionValid(s, [1, 2, 3], new Set([1, 2, 3]))).toBe(true);
    const back = reviewReducer(s, { type: "restore", wordId: 2 });
    expect(back.removed).toEqual([]);
  });

  it("geri al iki kez kartı çoğaltmaz", () => {
    const s = reviewReducer(createReviewSession([1, 2]), { type: "restore", wordId: 2 });
    expect(s.queue).toEqual([1, 2]);
  });
});

describe("typedIds: yazılı soru sunucunun seçtiği kartta (SPEC 5.5, 5.11)", () => {
  it("typedIds verilince yalnız o kartlar yazılı; ek turda hiç", () => {
    let s = createReviewSession([1, 2, 3, 4, 5], [], [2]);
    expect(isTypedCard(s, 5)).toBe(false);
    s = answer(s, "good");
    expect(isTypedCard(s, 5)).toBe(true);
    expect(isTypedCard(s, 0)).toBe(false);
  });

  it("kuyrukta olmayan typedIds atılır; eski kayıtta (typedIds yok) her N. kart kuralı sürer", () => {
    expect(createReviewSession([1, 2], [], [2, 9]).typedIds).toEqual([2]);
    const legacy = createReviewSession([1, 2, 3]);
    expect(legacy.typedIds).toBeUndefined();
    expect(isTypedCard(answer(answer(legacy, "good"), "good"), 3)).toBe(true);
  });
});

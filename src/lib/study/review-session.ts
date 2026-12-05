import type { ReviewGrade } from "@/lib/fsrs";

// Tekrar oturumu (SPEC 5.5). Saf durum makinesi; arayüz ve localStorage bunu kullanır.
//
// - Ana tur: vadesi gelen kartlar sırayla. Her kartın İLK cevabı FSRS'e gider (firstGrades).
// - "Bilemedim" (Again) denen kartlar ana turdan sonra bir kez daha gösterilir ve "Bildim" denene kadar
//   döngüde kalır (relearn). Bu ek turlar FSRS'i ETKİLEMEZ: firstGrades değişmez.
// - Ana turda her N kartlık blokun en ağır kartı yazılı sorulur (typedIds, sunucu hesaplar; SPEC 5.5, 5.11).
//   typedIds olmayan eski kayıtta her N. kart. Ek turlar hep karttır.
// - "Çok kolay" (remove): kart oturumun her yerinden çıkar; FSRS'e bir şey gönderilmez (SPEC 5.2b).
//   "Geri al" (restore): kart ana tura, şu anki konuma geri girer.
// - Yapay zekâ açıkken eşleşmeyen yazılı cevap "belirsiz"dir: FSRS'e hemen gönderilmez (pending).
//   Ana tur bitince hepsi TEK istekte kontrol edilir ("checking"), sonra notları kesinleşir (resolve).

export type ReviewPhase = "main" | "checking" | "relearn" | "done";

/** Yapay zekâ kontrolünü bekleyen yazılı cevap. */
export type PendingTyped = { wordId: number; answer: string };

export type ReviewSessionState = {
  /** Ana turun kartları (words.id), vade sırasıyla */
  queue: number[];
  /** Ana turdaki konum */
  pos: number;
  /** Kartın arka yüzü görünüyor mu */
  flipped: boolean;
  phase: ReviewPhase;
  /** Kartların o günkü ilk cevabı — FSRS'e yalnızca bu işlenir */
  firstGrades: Record<number, ReviewGrade>;
  /** "Bildim" denene kadar dönen kartlar (ön sıradaki gösterilir) */
  relearn: number[];
  /** Yapay zekâ kontrolünü bekleyen belirsiz yazılı cevaplar (eski kayıtlarda yok) */
  pending?: PendingTyped[];
  /** Yazılı sorulacak kartlar (eski kayıtlarda yok: her N. kart kuralı) */
  typedIds?: number[];
  /** "Çok kolay" ile oturumdan çıkarılan kartlar (sayfa verisinde hâlâ olsalar da oturum geçerli kalsın) */
  removed?: number[];
};

/** Sunucuya gönderilecek ilk cevap (giden kutusunda bekler, kaydedilince silinir). */
export type ReviewPayload = {
  wordId: number;
  grade: ReviewGrade;
  typed?: { answer: string; appealed: boolean; aiChecked?: boolean };
};

export type ReviewAction =
  | { type: "flip" }
  /** `defer`: belirsiz yazılı cevap; not yapay zekâ kontrolünden sonra verilir */
  | { type: "answer"; grade: ReviewGrade; defer?: { answer: string } }
  /** Toplu kontrol bitti: bekleyen kartların kesin notları */
  | { type: "resolve"; grades: Record<number, ReviewGrade> }
  /** "Çok kolay": kart oturumdan tamamen çıkar */
  | { type: "remove"; wordId: number }
  /** "Geri al": çıkarılan kart ana tura, şu anki konuma döner */
  | { type: "restore"; wordId: number };

/**
 * Yeni oturum. `relearn`: bugün zaten "Bilemedim" denmiş ama henüz "Bildim" denmemiş kartlar
 * (sayfa yenilendiğinde ek tur kaybolmasın). Ana tur boşsa doğrudan ek turla başlar.
 */
export function createReviewSession(
  queue: readonly number[],
  relearn: readonly number[] = [],
  typedIds?: readonly number[],
): ReviewSessionState {
  const pending = relearn.filter((id) => !queue.includes(id));
  return {
    queue: [...queue],
    pos: 0,
    flipped: false,
    phase: queue.length > 0 ? "main" : pending.length > 0 ? "relearn" : "done",
    firstGrades: {},
    relearn: [...pending],
    pending: [],
    ...(typedIds ? { typedIds: typedIds.filter((id) => queue.includes(id)) } : {}),
  };
}

export function currentCard(state: ReviewSessionState): number | null {
  if (state.phase === "main") return state.queue[state.pos] ?? null;
  if (state.phase === "relearn") return state.relearn[0] ?? null;
  return null;
}

/**
 * Bu kart yazılı mı sorulacak? Sunucunun seçtiği kartlar (typedIds); eski kayıtta ana turda her N. kart
 * (1'den sayarak N, 2N, …).
 */
export function isTypedCard(state: ReviewSessionState, typedEvery: number): boolean {
  if (state.phase !== "main" || typedEvery <= 0) return false;
  if (state.typedIds) {
    const id = currentCard(state);
    return id !== null && state.typedIds.includes(id);
  }
  return (state.pos + 1) % typedEvery === 0;
}

/** Ana tur bitince sıradaki faz. */
function afterMain(state: ReviewSessionState): ReviewPhase {
  return pendingOf(state).length > 0 ? "checking" : state.relearn.length > 0 ? "relearn" : "done";
}

/** "Bilemedim" sayılan cevap: yalnızca Again. Hard/Good/Easy kartı bilinmiş sayar. */
const isLapse = (grade: ReviewGrade) => grade === "again";

export function pendingOf(state: ReviewSessionState): PendingTyped[] {
  return state.pending ?? [];
}

export function reviewReducer(state: ReviewSessionState, action: ReviewAction): ReviewSessionState {
  if (action.type === "remove") {
    const at = state.queue.indexOf(action.wordId);
    const queue = state.queue.filter((x) => x !== action.wordId);
    const pos = at !== -1 && at < state.pos ? state.pos - 1 : state.pos;
    const next: ReviewSessionState = {
      ...state,
      queue,
      pos,
      flipped: false,
      relearn: state.relearn.filter((x) => x !== action.wordId),
      pending: pendingOf(state).filter((p) => p.wordId !== action.wordId),
      removed: [...new Set([...(state.removed ?? []), action.wordId])],
    };
    if (state.phase === "main" && pos >= queue.length) return { ...next, phase: afterMain(next) };
    if (state.phase === "relearn" && next.relearn.length === 0) return { ...next, phase: "done" };
    if (state.phase === "checking" && pendingOf(next).length === 0) {
      return { ...next, phase: next.relearn.length > 0 ? "relearn" : "done" };
    }
    return next;
  }

  if (action.type === "restore") {
    if (state.queue.includes(action.wordId) || state.relearn.includes(action.wordId)) return state;
    const removed = (state.removed ?? []).filter((x) => x !== action.wordId);
    if (state.phase === "main") {
      const queue = [...state.queue.slice(0, state.pos), action.wordId, ...state.queue.slice(state.pos)];
      return { ...state, queue, removed, flipped: false };
    }
    // Ana tur bitmişse kart ana turun sonuna eklenir ve oturum o karta döner.
    return { ...state, queue: [...state.queue, action.wordId], pos: state.queue.length, removed, flipped: false, phase: "main" };
  }

  if (action.type === "resolve") {
    if (state.phase !== "checking") return state;
    let firstGrades = state.firstGrades;
    let relearn = state.relearn;
    for (const p of pendingOf(state)) {
      const grade = action.grades[p.wordId] ?? "again";
      if (!(p.wordId in firstGrades)) firstGrades = { ...firstGrades, [p.wordId]: grade };
      if (isLapse(grade) && !relearn.includes(p.wordId)) relearn = [...relearn, p.wordId];
    }
    return { ...state, firstGrades, relearn, pending: [], flipped: false, phase: relearn.length > 0 ? "relearn" : "done" };
  }

  const id = currentCard(state);
  if (id === null) return state;

  if (action.type === "flip") return { ...state, flipped: !state.flipped };

  if (state.phase === "main") {
    const pending = pendingOf(state);
    const deferred = action.defer !== undefined && !(id in state.firstGrades);
    const nextPending = deferred ? [...pending.filter((p) => p.wordId !== id), { wordId: id, answer: action.defer?.answer ?? "" }] : pending;
    const firstGrades =
      deferred || id in state.firstGrades ? state.firstGrades : { ...state.firstGrades, [id]: action.grade };
    const relearn =
      !deferred && isLapse(action.grade) && !state.relearn.includes(id) ? [...state.relearn, id] : state.relearn;
    const pos = state.pos + 1;
    const next = { ...state, firstGrades, relearn, pending: nextPending, pos, flipped: false };
    if (pos < state.queue.length) return next;
    return {
      ...next,
      phase: nextPending.length > 0 ? "checking" : relearn.length > 0 ? "relearn" : "done",
    };
  }

  // Ek tur: FSRS'e dokunmaz. Bildim → döngüden çıkar; Bilemedim → sona gider, tekrar gelir.
  const [, ...rest] = state.relearn;
  const relearn = isLapse(action.grade) ? [...rest, id] : rest;
  return { ...state, relearn, flipped: false, phase: relearn.length > 0 ? "relearn" : "done" };
}

/** Bir cevabın FSRS'e gönderilmesi gerekiyor mu? (Yalnızca ana turda ve kartın ilk cevabıysa.) */
export function shouldSubmit(state: ReviewSessionState): boolean {
  const id = currentCard(state);
  return state.phase === "main" && id !== null && !(id in state.firstGrades);
}

/**
 * Kayıtlı oturum hâlâ geçerli mi? Sunucunun döndürdüğü "kalan" kartların hepsi oturumun ana turunda
 * olmalı ve oturumdaki her kartın verisi elimizde olmalı.
 */
export function isReviewSessionValid(
  state: ReviewSessionState,
  remaining: readonly number[],
  known: ReadonlySet<number>,
): boolean {
  const removed = new Set(state.removed ?? []);
  return (
    remaining.every((id) => removed.has(id) || state.queue.includes(id)) &&
    state.queue.every((id) => known.has(id)) &&
    state.relearn.every((id) => known.has(id)) &&
    pendingOf(state).every((p) => known.has(p.wordId))
  );
}

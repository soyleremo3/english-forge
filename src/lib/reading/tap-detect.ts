// Dokununca anlam (SPEC 5.10): tek dokunuşu kaydırma ve metin seçmeden ayırır.
// iOS Safari düz metne dokununca her zaman "click" üretmez; bu yüzden pointer olaylarıyla çalışılır.

/** Parmak/fare bu kadar pikselden fazla kayarsa dokunma sayılmaz (kaydırma ya da sürükleme). */
export const TAP_MAX_MOVE = 10;
/** Bu kadar milisaniyeden uzun basılırsa dokunma sayılmaz (uzun basma = metin seçme). */
export const TAP_MAX_MS = 600;

/** Dokunuşun sözlüğü açmadığı öğeler: bağlantı, düğme, yazı kutuları ve açıkça kapatılan yerler. */
export const NO_TAP_SELECTOR =
  'a[href], button, input, textarea, select, label, summary, [role="button"], [contenteditable=""], [contenteditable="true"], [data-no-tap]';

export type TapPoint = { x: number; y: number; t: number };

export function isTapGesture(start: TapPoint, end: TapPoint): boolean {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  return dx * dx + dy * dy <= TAP_MAX_MOVE * TAP_MAX_MOVE && end.t - start.t <= TAP_MAX_MS;
}

/**
 * Hedef, sözlüğü açmaması gereken bir öğenin içinde mi?
 * Yalnızca `root`'un İÇİNDEKİ öğelere bakılır: dokunulabilir metin bir düğmenin içinde olabilir
 * (ör. kelime kartı); düğmenin kendisi engel sayılmaz.
 */
export function isTapBlocked(target: Element | null, root: Element | null = null): boolean {
  if (!target) return true;
  let el: Element | null = target;
  while (el && el !== root) {
    if (el.matches(NO_TAP_SELECTOR)) return true;
    el = el.parentElement;
  }
  return false;
}

/** Seçili metin (boşsa ""). */
export function selectedText(doc: Document): string {
  const sel = doc.getSelection?.();
  return sel && !sel.isCollapsed ? sel.toString().trim() : "";
}

/**
 * Bu hareket sırasında metin seçildi mi? Yalnızca dokunuş boyunca OLUŞAN seçim engeller: önceki bir seçimin
 * üstüne tıklamak (tarayıcı seçimi ancak tıklamadan sonra kaldırır) dokunma sayılır.
 */
export function selectionStarted(before: string, after: string): boolean {
  return after.length > 0 && after !== before;
}

/**
 * Belge ya da öğeye dokunma dinleyicisi takar. `onTap` true dönerse dokunuşu izleyen "click"
 * yutulur (ör. kartın çevrilmesi ya da sayfa çevirme tetiklenmesin).
 */
export function attachTap(
  target: Document | HTMLElement,
  onTap: (x: number, y: number, el: Element | null) => boolean,
): () => void {
  // instanceof kullanılmaz: EPUB bölüm iframe'inin kendi Document/Element sınıfları vardır.
  const doc = target.nodeType === Node.DOCUMENT_NODE ? (target as Document) : (target as HTMLElement).ownerDocument;
  const starts = new Map<number, TapPoint & { sel: string }>();
  let swallowUntil = 0;

  const down = (e: PointerEvent) => {
    if (!e.isPrimary || e.button !== 0) return;
    starts.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp, sel: selectedText(doc) });
  };
  const cancel = (e: PointerEvent) => {
    starts.delete(e.pointerId);
  };
  const up = (e: PointerEvent) => {
    const start = starts.get(e.pointerId);
    starts.delete(e.pointerId);
    if (!start || !e.isPrimary) return;
    if (!isTapGesture(start, { x: e.clientX, y: e.clientY, t: e.timeStamp })) return;
    if (selectionStarted(start.sel, selectedText(doc))) return;
    const el = e.target as Node | null;
    if (onTap(e.clientX, e.clientY, el && el.nodeType === Node.ELEMENT_NODE ? (el as Element) : null)) {
      swallowUntil = performance.now() + 800;
    }
  };
  const click = (e: Event) => {
    if (performance.now() <= swallowUntil) {
      swallowUntil = 0;
      e.preventDefault();
      e.stopPropagation();
    }
  };

  const t = target as EventTarget;
  t.addEventListener("pointerdown", down as EventListener);
  t.addEventListener("pointerup", up as EventListener);
  t.addEventListener("pointercancel", cancel as EventListener);
  t.addEventListener("click", click, true);
  return () => {
    t.removeEventListener("pointerdown", down as EventListener);
    t.removeEventListener("pointerup", up as EventListener);
    t.removeEventListener("pointercancel", cancel as EventListener);
    t.removeEventListener("click", click, true);
  };
}

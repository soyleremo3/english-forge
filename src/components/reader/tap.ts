"use client";

import { sentenceAt, wordAt } from "@/lib/reading/text";

export type TapResult = { word: string; sentence: string };

type CaretDoc = Document & {
  caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
  caretRangeFromPoint?: (x: number, y: number) => Range | null;
};

function caretAt(doc: Document, x: number, y: number): { node: Node; offset: number } | null {
  const d = doc as CaretDoc;
  if (typeof d.caretPositionFromPoint === "function") {
    const pos = d.caretPositionFromPoint(x, y);
    if (pos) return { node: pos.offsetNode, offset: pos.offset };
  }
  if (typeof d.caretRangeFromPoint === "function") {
    const range = d.caretRangeFromPoint(x, y);
    if (range) return { node: range.startContainer, offset: range.startOffset };
  }
  return null;
}

const BLOCK = "p, li, blockquote, h1, h2, h3, h4, h5, h6, td, dd, dt, div, section, article";

/** Cümle sınırı: `data-tap-sentence` işaretli öğe ya da en yakın blok. */
export const SENTENCE_BLOCK = `[data-tap-sentence], ${BLOCK}`;

/**
 * Belgede (EPUB iframe'i, PDF metin katmanı ya da uygulamadaki bir metin) bir noktadaki kelime ve içinde geçtiği cümle.
 * Cümle, kelimenin bulunduğu blok öğenin (paragraf) metninden çıkarılır.
 * `root` verilirse kelime onun içinde olmalı; cümle de onun dışına taşmaz.
 */
export function wordAtPoint(
  doc: Document,
  x: number,
  y: number,
  blockSelector = BLOCK,
  root: Element | null = null,
  lang: "en" | "de" = "en",
): TapResult | null {
  const caret = caretAt(doc, x, y);
  if (!caret || caret.node.nodeType !== Node.TEXT_NODE) return null;
  if (root && !root.contains(caret.node)) return null;
  const textNode = caret.node as Text;
  const hit = wordAt(textNode.data, caret.offset, lang);
  if (!hit) return null;
  const closest = textNode.parentElement?.closest(blockSelector) ?? textNode.parentElement;
  const block = root && closest && !root.contains(closest) ? root : closest;
  if (!block) return { word: hit.word, sentence: "" };
  const { text, offset } = blockText(block, textNode, hit.start);
  return { word: hit.word, sentence: offset === null ? "" : sentenceAt(text, offset) };
}

/** Cümleye girmeyen metin: fark görünümündeki silinen kelimeler, ekran okuyucu etiketleri. */
const SKIP = "[data-tap-skip]";

/**
 * Bloğun metni (`data-tap-skip` içindekiler hariç) ve dokunulan konumun bu metindeki yeri.
 * Dokunulan metin atlanan bir öğedeyse konum null (cümle gönderilmez).
 */
function blockText(block: Element, target: Text, at: number): { text: string; offset: number | null } {
  const doc = block.ownerDocument;
  const walker = doc.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  let text = "";
  let offset: number | null = null;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const skipped = node.parentElement?.closest(SKIP);
    if (skipped && block.contains(skipped)) continue;
    if (node === target) offset = text.length + at;
    text += (node as Text).data;
  }
  return { text, offset };
}

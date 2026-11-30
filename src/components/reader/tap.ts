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

/**
 * Belgede (EPUB iframe'i ya da PDF metin katmanı) bir noktadaki kelime ve içinde geçtiği cümle.
 * Cümle, kelimenin bulunduğu blok öğenin (paragraf) metninden çıkarılır.
 */
export function wordAtPoint(doc: Document, x: number, y: number, blockSelector = BLOCK): TapResult | null {
  const caret = caretAt(doc, x, y);
  if (!caret || caret.node.nodeType !== Node.TEXT_NODE) return null;
  const textNode = caret.node as Text;
  const hit = wordAt(textNode.data, caret.offset);
  if (!hit) return null;
  const block = textNode.parentElement?.closest(blockSelector) ?? textNode.parentElement;
  if (!block) return { word: hit.word, sentence: "" };
  // Bloğun metninde kelimenin konumu: blok başından metin düğümüne kadarki uzunluk.
  const range = doc.createRange();
  range.setStart(block, 0);
  range.setEnd(textNode, hit.start);
  const offset = range.toString().length;
  const text = block.textContent ?? "";
  return { word: hit.word, sentence: sentenceAt(text, offset) };
}

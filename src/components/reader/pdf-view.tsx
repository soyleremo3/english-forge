"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { loadPdfJs } from "@/lib/books/book-file";
import { attachTap, isTapBlocked } from "@/lib/reading/tap-detect";
import { wordAtPoint } from "./tap";
import { THEME_COLORS, type ViewHandle, type ViewProps } from "./types";

// PDF görünümü: pdf.js (pdfjs-dist). Sayfa tuvale çizilir, üstünde dokunulabilir metin katmanı durur.
// Yazı boyutu sayfayı büyütür (gerekirse yatay kaydırılır); koyu temada sayfa renkleri ters çevrilir.

type PdfDoc = Awaited<ReturnType<Awaited<ReturnType<typeof loadPdfJs>>["getDocument"]>["promise"]>;

export const PdfView = forwardRef<ViewHandle, ViewProps>(function PdfView(props, ref) {
  const scroller = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const textLayer = useRef<HTMLDivElement>(null);
  const pageBox = useRef<HTMLDivElement>(null);
  const callbacks = useRef(props);
  const [doc, setDoc] = useState<PdfDoc | null>(null);
  const [page, setPage] = useState(() => Math.max(1, props.initial?.page ?? 1));

  useEffect(() => {
    callbacks.current = props;
  });

  const { file } = props;
  useEffect(() => {
    let cancelled = false;
    let loaded: PdfDoc | null = null;
    (async () => {
      const pdfjs = await loadPdfJs();
      loaded = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
      if (cancelled) {
        void loaded.loadingTask.destroy();
        return;
      }
      setPage((p) => Math.min(p, loaded?.numPages ?? p));
      setDoc(loaded);
    })().catch(() => {
      if (!cancelled) callbacks.current.onError();
    });
    return () => {
      cancelled = true;
      void loaded?.loadingTask.destroy();
    };
  }, [file]);

  const { fontSize } = props;
  useEffect(() => {
    if (!doc) return;
    let cancelled = false;
    let renderTask: { cancel: () => void } | null = null;
    (async () => {
      const pdfjs = await loadPdfJs();
      const p = await doc.getPage(page);
      const box = scroller.current;
      const cv = canvas.current;
      const layer = textLayer.current;
      if (cancelled || !box || !cv || !layer) return;
      const base = p.getViewport({ scale: 1 });
      const scale = ((box.clientWidth - 16) / base.width) * (fontSize / 100);
      const viewport = p.getViewport({ scale });
      const ratio = window.devicePixelRatio || 1;
      cv.width = Math.floor(viewport.width * ratio);
      cv.height = Math.floor(viewport.height * ratio);
      cv.style.width = `${Math.floor(viewport.width)}px`;
      cv.style.height = `${Math.floor(viewport.height)}px`;
      const task = p.render({ canvas: cv, viewport, transform: ratio !== 1 ? [ratio, 0, 0, ratio, 0, 0] : undefined });
      renderTask = task;
      layer.replaceChildren();
      layer.style.setProperty("--total-scale-factor", String(scale));
      layer.style.setProperty("--scale-round-x", "1px");
      layer.style.setProperty("--scale-round-y", "1px");
      const text = new pdfjs.TextLayer({ textContentSource: p.streamTextContent(), container: layer, viewport });
      await Promise.all([task.promise, text.render()]);
      if (cancelled) return;
      callbacks.current.onRelocate({
        fraction: doc.numPages > 0 ? page / doc.numPages : 0,
        page,
        pageCount: doc.numPages,
      });
    })().catch(() => undefined);
    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [doc, page, fontSize]);

  useImperativeHandle(
    ref,
    () => ({
      next: () => setPage((p) => Math.min(doc?.numPages ?? p, p + 1)),
      prev: () => setPage((p) => Math.max(1, p - 1)),
      chapterText: () => textLayer.current?.textContent ?? "",
    }),
    [doc],
  );

  // Dokununca anlam (SPEC 5.10): click yerine ortak dokunma algılayıcı (iOS düz metinde click üretmeyebilir).
  useEffect(() => {
    const el = pageBox.current;
    if (!el) return;
    return attachTap(el, (x, y, target) => {
      callbacks.current.onInteract();
      if (!textLayer.current || isTapBlocked(target, el)) return false;
      const tap = wordAtPoint(document, x, y, ".ef-pdf-text");
      if (!tap) return false;
      callbacks.current.onTap(tap);
      return true;
    });
  }, []);

  const dark = props.theme === "dark";
  return (
    <div
      ref={scroller}
      className="h-full w-full overflow-auto p-2"
      style={{ background: THEME_COLORS[props.theme].bg }}
      onScroll={() => callbacks.current.onInteract()}
      data-testid="pdf-view"
    >
      <div ref={pageBox} className="relative mx-auto w-fit">
        <canvas ref={canvas} className="block" style={dark ? { filter: "invert(0.92) hue-rotate(180deg)" } : undefined} />
        <div ref={textLayer} className="ef-pdf-text textLayer" />
      </div>
    </div>
  );
});

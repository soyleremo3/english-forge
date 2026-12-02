"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import { attachTap, isTapBlocked } from "@/lib/reading/tap-detect";
import { wordAtPoint } from "./tap";
import { THEME_COLORS, type ReaderTheme, type ViewHandle, type ViewProps } from "./types";

// EPUB görünümü: foliate-js (MIT, https://github.com/johnfactotum/foliate-js). Yalnızca /read/[id]'de yüklenir.

type Renderer = HTMLElement & {
  setStyles: (css: string) => void;
  getContents: () => { doc: Document; index: number }[];
};

type FoliateView = HTMLElement & {
  open: (file: File) => Promise<void>;
  init: (opts: { lastLocation?: string | null; showTextStart?: boolean }) => Promise<void>;
  close: () => void;
  next: () => Promise<void>;
  prev: () => Promise<void>;
  goLeft: () => Promise<void>;
  goRight: () => Promise<void>;
  renderer: Renderer;
};

type RelocateDetail = {
  fraction?: number;
  cfi?: string;
  section?: { current: number; total: number };
  tocItem?: { label?: string } | null;
};

function readerCss(fontSize: number, theme: ReaderTheme): string {
  const c = THEME_COLORS[theme];
  return `
html { color-scheme: ${theme === "dark" ? "dark" : "light"}; }
html, body { background: ${c.bg} !important; color: ${c.fg} !important; }
body { font-size: ${fontSize}% !important; line-height: 1.6 !important; -webkit-tap-highlight-color: transparent; cursor: pointer; }
body * { color: inherit !important; background-color: transparent !important; }
a, a * { color: ${c.link} !important; }
img, svg { max-width: 100%; }
`;
}

const INTERACTION_EVENTS = ["pointerdown", "keydown", "wheel", "touchstart", "scroll"] as const;

export const EpubView = forwardRef<ViewHandle, ViewProps>(function EpubView(props, ref) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<FoliateView | null>(null);
  const callbacks = useRef(props);
  const texts = useRef(new Map<number, string>());
  const section = useRef<number | null>(null);
  const style = useRef({ fontSize: props.fontSize, theme: props.theme });

  useEffect(() => {
    callbacks.current = props;
  });

  const { file } = props;
  useEffect(() => {
    let cancelled = false;
    const el = host.current;
    if (!el) return;
    (async () => {
      await import("foliate-js/view.js");
      if (cancelled) return;
      const v = document.createElement("foliate-view") as FoliateView;
      v.style.display = "block";
      v.style.width = "100%";
      v.style.height = "100%";
      el.append(v);
      view.current = v;

      v.addEventListener("load", (e) => {
        const { doc, index } = (e as CustomEvent<{ doc: Document; index: number }>).detail;
        texts.current.set(index, doc.body?.textContent ?? "");
        // Dokununca anlam (SPEC 5.10): iOS Safari düz metne dokununca "click" üretmeyebiliyor ve foliate
        // küçük kaymalarda touchmove'u engelliyor; bu yüzden pointer olaylarıyla çalışan ortak algılayıcı.
        attachTap(doc, (x, y, target) => {
          callbacks.current.onInteract();
          if (isTapBlocked(target, doc.body)) return false;
          const tap = wordAtPoint(doc, x, y);
          if (!tap) return false;
          callbacks.current.onTap(tap);
          return true;
        });
        for (const type of INTERACTION_EVENTS) {
          doc.addEventListener(type, () => callbacks.current.onInteract(), { passive: true });
        }
        doc.addEventListener("keydown", (ev) => {
          if (ev.key === "ArrowLeft") void v.goLeft();
          if (ev.key === "ArrowRight") void v.goRight();
        });
      });

      v.addEventListener("relocate", (e) => {
        const d = (e as CustomEvent<RelocateDetail>).detail;
        const current = d.section?.current ?? null;
        const prev = section.current;
        if (prev !== null && current !== null && current === prev + 1) {
          callbacks.current.onChapterEnd(texts.current.get(prev) ?? "");
        }
        section.current = current;
        callbacks.current.onRelocate({
          fraction: Math.max(0, Math.min(1, d.fraction ?? 0)),
          cfi: d.cfi,
          label: d.tocItem?.label?.slice(0, 300),
        });
      });

      await v.open(file);
      if (cancelled) return;
      v.renderer.setAttribute("flow", "paginated");
      v.renderer.setAttribute("margin", "32px");
      v.renderer.setAttribute("gap", "6%");
      v.renderer.setAttribute("max-inline-size", "720px");
      v.renderer.setAttribute("max-column-count", "1");
      v.renderer.setStyles(readerCss(style.current.fontSize, style.current.theme));
      const cfi = callbacks.current.initial?.cfi ?? null;
      await v.init({ lastLocation: cfi, showTextStart: !cfi });
    })().catch(() => {
      if (!cancelled) callbacks.current.onError();
    });
    return () => {
      cancelled = true;
      view.current?.close();
      view.current?.remove();
      view.current = null;
    };
  }, [file]);

  const { fontSize, theme } = props;
  useEffect(() => {
    style.current = { fontSize, theme };
    view.current?.renderer?.setStyles?.(readerCss(fontSize, theme));
  }, [fontSize, theme]);

  useImperativeHandle(
    ref,
    () => ({
      next: () => void view.current?.next(),
      prev: () => void view.current?.prev(),
      chapterText: () => view.current?.renderer?.getContents?.()[0]?.doc.body?.textContent ?? "",
    }),
    [],
  );

  return <div ref={host} className="h-full w-full" style={{ background: THEME_COLORS[theme].bg }} data-testid="epub-view" />;
});

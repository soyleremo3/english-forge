"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { tr } from "@/i18n/tr";

const SHOW_MS = 6000;

export type UndoToastState = { id: number; message: string; onUndo: () => void } | null;

/**
 * "Geri al" bildirimi (SPEC 5.2b): 6 sn ekranın altında durur. `show` yeni bildirimi eskisinin yerine koyar.
 * Kullanım: const toast = useUndoToast(); toast.show(metin, geriAl); ... {toast.element}
 */
export function useUndoToast() {
  const [state, setState] = useState<UndoToastState>(null);
  const seq = useRef(0);
  const show = useCallback((message: string, onUndo: () => void) => {
    seq.current += 1;
    setState({ id: seq.current, message, onUndo });
  }, []);
  const close = useCallback(() => setState(null), []);
  const element = state ? <UndoToast key={state.id} message={state.message} onUndo={state.onUndo} onClose={close} /> : null;
  return { show, close, element };
}

function UndoToast({ message, onUndo, onClose }: { message: string; onUndo: () => void; onClose: () => void }) {
  useEffect(() => {
    const t = window.setTimeout(onClose, SHOW_MS);
    return () => window.clearTimeout(t);
  }, [onClose]);

  return (
    <div className="pointer-events-none fixed inset-x-3 bottom-24 z-50 flex justify-center md:bottom-6">
      <div
        role="status"
        aria-live="polite"
        data-testid="undo-toast"
        className="pointer-events-auto flex w-full max-w-md items-center gap-2 rounded-2xl border border-border bg-foreground px-4 py-3 text-background shadow-lg"
        style={{ animation: "ef-toast-in 200ms ease-out" }}
      >
        <span className="min-w-0 flex-1 text-sm break-words">{message}</span>
        <button
          type="button"
          onClick={() => {
            onUndo();
            onClose();
          }}
          className="min-h-10 shrink-0 rounded-lg px-3 text-sm font-semibold text-accent-soft underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          {tr.tooEasy.undo}
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label={tr.tooEasy.close}
          className="min-h-10 min-w-10 shrink-0 rounded-lg opacity-70 hover:opacity-100"
        >
          ×
        </button>
      </div>
    </div>
  );
}

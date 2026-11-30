"use client";

import { type RefObject, useEffect } from "react";

/**
 * Telefon klavyesi açıldığında kapsayıcıyı (soru + cevap kutusu) görünür alana getirir.
 * iOS Safari klavye açılınca yerleşim alanını küçültmez, yalnızca "visual viewport" küçülür;
 * bu yüzden scrollIntoView yerine görünür alanın gerçek sınırlarına göre kaydırılır.
 * Kapsayıcının içindeki bir yazı alanı odaklandığında ve görünür alan boyut değiştirdiğinde çalışır.
 */
export function useKeepInView(ref: RefObject<HTMLElement | null>, active = true): void {
  useEffect(() => {
    const el = ref.current;
    if (!active || !el) return;
    const vv = window.visualViewport;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const isTyping = () => {
      const a = document.activeElement;
      return a instanceof HTMLElement && el.contains(a) && (a.tagName === "INPUT" || a.tagName === "TEXTAREA");
    };

    const adjust = () => {
      if (!isTyping()) return;
      const rect = el.getBoundingClientRect();
      const top = vv ? vv.offsetTop : 0;
      const bottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
      const margin = 12;
      let delta = 0;
      if (rect.bottom > bottom - margin) delta = rect.bottom - bottom + margin;
      if (rect.top - delta < top + margin) delta = rect.top - top - margin;
      if (Math.abs(delta) < 1) return;
      const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollBy({ top: delta, behavior: smooth ? "smooth" : "auto" });
    };

    // Klavye açılma animasyonu bitsin diye kısa gecikme.
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(adjust, 120);
    };

    el.addEventListener("focusin", schedule);
    vv?.addEventListener("resize", schedule);
    schedule();
    return () => {
      clearTimeout(timer);
      el.removeEventListener("focusin", schedule);
      vv?.removeEventListener("resize", schedule);
    };
  }, [ref, active]);
}

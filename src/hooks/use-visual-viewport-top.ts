"use client";

import { useEffect, useState } from "react";

/**
 * Görünür alanın (visual viewport) yerleşim alanına göre üstten kayması (px).
 * iOS Safari'de klavye açıkken sayfa yerleşimi küçülmez, görünür alan kayar; yapışkan (sticky) bir çubuk bu
 * kadar aşağı itilirse klavye açıkken de ekranın üstünde görünür kalır. Diğer tarayıcılarda genellikle 0.
 */
export function useVisualViewportTop(): number {
  const [top, setTop] = useState(0);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setTop(Math.max(0, Math.round(vv.offsetTop))));
    };
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    update();
    return () => {
      cancelAnimationFrame(frame);
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, []);
  return top;
}

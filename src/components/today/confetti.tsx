"use client";

import { useEffect, useState } from "react";

// Kutlama konfetisi (SPEC 4). Bağımlılık yok: CSS animasyonlu küçük parçalar.
// prefers-reduced-motion açıksa hiç çizilmez. Parçalar yalnızca tarayıcıda (mount sonrası) üretilir,
// böylece sunucu çizimiyle uyuşmazlık olmaz.

const COLORS = ["var(--accent)", "var(--success)", "var(--warning)", "var(--frozen)", "#f472b6"];
const PIECES = 70;
const DURATION_MS = 4500;

type Piece = { left: number; delay: number; duration: number; drift: number; color: string; size: number; round: boolean };

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
    : false;
}

export function Confetti() {
  const [pieces, setPieces] = useState<Piece[] | null>(null);

  useEffect(() => {
    if (prefersReducedMotion()) return;
    // Tarayıcıya özgü, rastgele görünüm: yalnızca mount sonrası üretilir.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPieces(
      Array.from({ length: PIECES }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 600,
        duration: 2400 + Math.random() * 1800,
        drift: (Math.random() - 0.5) * 30,
        color: COLORS[i % COLORS.length],
        size: 6 + Math.random() * 6,
        round: Math.random() < 0.3,
      })),
    );
    const t = window.setTimeout(() => setPieces(null), DURATION_MS + 800);
    return () => window.clearTimeout(t);
  }, []);

  if (!pieces) return null;
  return (
    <div aria-hidden="true" data-testid="confetti" className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
      {pieces.map((p, i) => (
        <span
          key={i}
          className="absolute top-0 block"
          style={{
            left: `${p.left}%`,
            width: p.size,
            height: p.round ? p.size : p.size * 0.45,
            borderRadius: p.round ? "9999px" : "2px",
            background: p.color,
            animation: `ef-confetti-fall ${p.duration}ms ${p.delay}ms cubic-bezier(0.2, 0.6, 0.4, 1) forwards`,
            ["--ef-drift" as string]: `${p.drift}vw`,
          }}
        />
      ))}
    </div>
  );
}

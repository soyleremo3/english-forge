import type React from "react";

// Uygulama ikonu (özgün, basit): indigo zemin üzerinde beyaz kalın "E" ve amber bir kıvılcım ("forge").
// next/og ImageResponse ile PNG'ye çevrilir (icon.tsx, apple-icon.tsx); src/app/icon.svg aynı çizimin SVG hâli.

export const ICON_BG = "#4f46e5";
export const ICON_SPARK = "#fbbf24";

/**
 * @param size  piksel cinsinden kenar
 * @param scale çizimin zemine oranı: normal ikon 1, "maskable" ikon (Android kırpar) 0.78
 */
export function IconArt({ size, scale = 1 }: { size: number; scale?: number }): React.ReactElement {
  const offset = (512 * (1 - scale)) / 2;
  return (
    <div style={{ width: size, height: size, display: "flex", background: ICON_BG }}>
      <svg width={size} height={size} viewBox="0 0 512 512">
        <rect width="512" height="512" fill={ICON_BG} />
        <g transform={`translate(${offset} ${offset}) scale(${scale})`}>
          <rect x="146" y="140" width="64" height="236" rx="12" fill="#ffffff" />
          <rect x="146" y="140" width="186" height="56" rx="12" fill="#ffffff" />
          <rect x="146" y="230" width="150" height="56" rx="12" fill="#ffffff" />
          <rect x="146" y="320" width="186" height="56" rx="12" fill="#ffffff" />
          <path d="M370 92 L382 124 L414 136 L382 148 L370 180 L358 148 L326 136 L358 124 Z" fill={ICON_SPARK} />
        </g>
      </svg>
    </div>
  );
}

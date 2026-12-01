import { tr } from "@/i18n/tr";
import { formatBand } from "@/lib/ielts/band";
import type { SpeakingPart, WritingKind } from "@/lib/ielts/tasks";
import { formatIsoDate } from "@/lib/time";

const t = tr.ielts.chart;

export type BandPoint = { id: string; date: string; kind: WritingKind | SpeakingPart; band: number };

const isSpeaking = (k: BandPoint["kind"]) => k.startsWith("speaking");

// Zaman içinde tahmini band (SPEC 9.1, 9.5): elle çizilmiş SVG, kütüphane yok. Writing ve Speaking ayrı çizgi
// (--series-1, --series-2; denemeler sırayla), işaret şekli görevi gösterir (Task 1 daire, Task 2 kare, Speaking
// eşkenar dörtgen), hedef band kesikli çizgi. Veriler tablo olarak da var.

const W = 360;
const H = 180;
const PAD = { top: 12, right: 12, bottom: 22, left: 30 };

export function BandChart({ points, target }: { points: readonly BandPoint[]; target: number | null }) {
  if (points.length === 0) return <p className="text-sm text-muted">{t.empty}</p>;
  const bands = points.map((p) => p.band);
  const lo = Math.max(0, Math.min(4, Math.floor(Math.min(...bands, target ?? 9) - 0.5)));
  const hi = 9;
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const y = (b: number) => PAD.top + plotH - ((b - lo) / (hi - lo)) * plotH;
  const x = (i: number) => (points.length === 1 ? PAD.left + plotW / 2 : PAD.left + (i / (points.length - 1)) * plotW);
  const ticks: number[] = [];
  for (let b = lo; b <= hi; b += 1) ticks.push(b);
  const last = points[points.length - 1]!;

  return (
    <figure className="space-y-2" data-testid="band-chart">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={t.aria(points.length, formatBand(last.band))}
        className="h-auto w-full max-w-xl text-muted"
        style={{ fontSize: 11 }}
      >
        {ticks.map((b) => (
          <g key={b}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(b)} y2={y(b)} stroke="var(--border)" strokeWidth={1} />
            <text x={PAD.left - 6} y={y(b)} textAnchor="end" dominantBaseline="middle" fill="currentColor">
              {b}
            </text>
          </g>
        ))}
        {target !== null && (
          <g data-testid="band-target">
            <line
              x1={PAD.left}
              x2={W - PAD.right}
              y1={y(target)}
              y2={y(target)}
              stroke="var(--foreground)"
              strokeWidth={1.5}
              strokeDasharray="5 4"
            />
            <text x={W - PAD.right} y={y(target) - 4} textAnchor="end" fill="var(--foreground)">
              {`${t.target} ${formatBand(target)}`}
            </text>
          </g>
        )}
        {(["writing", "speaking"] as const).map((series) => {
          const idx = points.flatMap((p, i) => ((series === "speaking") === isSpeaking(p.kind) ? [i] : []));
          if (idx.length < 2) return null;
          return (
            <polyline
              key={series}
              data-testid={`band-line-${series}`}
              points={idx.map((i) => `${x(i)},${y(points[i]!.band)}`).join(" ")}
              fill="none"
              stroke={series === "speaking" ? "var(--series-2)" : "var(--series-1)"}
              strokeWidth={2}
              strokeLinejoin="round"
            />
          );
        })}
        {points.map((p, i) => {
          const label = `${formatIsoDate(p.date)} · ${tr.ielts.kinds[p.kind]}: ${formatBand(p.band)}`;
          if (isSpeaking(p.kind)) {
            const cx = x(i);
            const cy = y(p.band);
            return (
              <polygon
                key={p.id}
                points={`${cx},${cy - 6} ${cx + 6},${cy} ${cx},${cy + 6} ${cx - 6},${cy}`}
                fill="var(--series-2)"
                stroke="var(--surface)"
                strokeWidth={2}
              >
                <title>{label}</title>
              </polygon>
            );
          }
          return p.kind === "writing_task1" ? (
            <circle key={p.id} cx={x(i)} cy={y(p.band)} r={5} fill="var(--series-1)" stroke="var(--surface)" strokeWidth={2}>
              <title>{label}</title>
            </circle>
          ) : (
            <rect
              key={p.id}
              x={x(i) - 5}
              y={y(p.band) - 5}
              width={10}
              height={10}
              rx={2}
              fill="var(--series-1)"
              stroke="var(--surface)"
              strokeWidth={2}
            >
              <title>{label}</title>
            </rect>
          );
        })}
        <text x={PAD.left} y={H - 4} fill="currentColor">
          {formatIsoDate(points[0]!.date)}
        </text>
        {points.length > 1 && (
          <text x={W - PAD.right} y={H - 4} textAnchor="end" fill="currentColor">
            {formatIsoDate(last.date)}
          </text>
        )}
      </svg>
      <ul className="flex flex-wrap gap-x-4 text-xs text-muted">
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className="inline-block size-2.5 rounded-full bg-[var(--series-1)]" />
          {tr.ielts.kinds.writing_task1}
        </li>
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className="inline-block size-2.5 rounded-sm bg-[var(--series-1)]" />
          {tr.ielts.kinds.writing_task2}
        </li>
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className="inline-block size-2.5 rotate-45 bg-[var(--series-2)]" />
          {t.speaking}
        </li>
      </ul>
      <details className="text-sm">
        <summary className="cursor-pointer text-accent">{t.table}</summary>
        <table className="mt-2 w-full text-sm tabular-nums">
          <thead>
            <tr className="border-b border-border text-left">
              <th className="py-1 font-semibold">{t.date}</th>
              <th className="py-1 font-semibold">{t.task}</th>
              <th className="py-1 text-right font-semibold">{t.band}</th>
            </tr>
          </thead>
          <tbody>
            {points.map((p) => (
              <tr key={p.id} className="border-b border-border last:border-0">
                <td className="py-1">{formatIsoDate(p.date)}</td>
                <td className="py-1">{tr.ielts.kinds[p.kind]}</td>
                <td className="py-1 text-right">{formatBand(p.band)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

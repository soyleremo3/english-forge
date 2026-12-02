import { TappableText } from "@/components/dictionary/tappable-text";
import { tr } from "@/i18n/tr";
import { formatValue, niceScale, type Task1Data } from "@/lib/ielts/chart-data";

const t = tr.ielts.task1Chart;

// IELTS Task 1 grafiği (SPEC 9.1): yapay zekâ yalnızca veriyi verir, grafiği burada SVG olarak çizeriz.
// Renkler sabit sırada (--series-1..8), kimlik hiçbir zaman yalnız renkle verilmez: lejant + veri tablosu.
// Her işaretin <title>'ı fareyle üzerine gelince değeri gösterir.

const W = 360;
const H = 230;
const PAD = { top: 12, right: 10, bottom: 34, left: 44 };
const FONT = 11;

const seriesColor = (i: number) => `var(--series-${(i % 8) + 1})`;

/** Etiketi yaklaşık genişliğe sığdırır (karakter başına ~6 px). */
function fit(label: string, width: number): string {
  const max = Math.max(3, Math.floor(width / 6));
  return label.length <= max ? label : `${label.slice(0, max - 1)}…`;
}

function withUnit(v: number, unit: string): string {
  if (unit === "%") return `${formatValue(v)}%`;
  return unit ? `${formatValue(v)} ${unit}` : formatValue(v);
}

export function Task1Chart({ data }: { data: Task1Data }) {
  return (
    <figure className="space-y-2" data-testid="task1-chart">
      <figcaption className="text-sm font-semibold">
        <TappableText context="ielts">{data.title}</TappableText>
      </figcaption>
      {data.chart_type === "table" ? <DataTable data={data} /> : <ChartSvg data={data} />}
      {data.chart_type !== "table" && <Legend data={data} />}
      <p className="text-xs text-muted">
        {t.unit(data.unit)}
        {data.y_label ? ` · ${data.y_label}` : ""}
      </p>
      {data.chart_type !== "table" && (
        <details className="text-sm">
          <summary className="cursor-pointer text-accent">{t.dataTable}</summary>
          <div className="mt-2">
            <DataTable data={data} />
          </div>
        </details>
      )}
    </figure>
  );
}

function ChartSvg({ data }: { data: Task1Data }) {
  const label = t.aria(t.types[data.chart_type], data.title);
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={label}
      className="h-auto w-full max-w-xl text-muted"
      style={{ fontSize: FONT }}
      lang="en"
    >
      {data.chart_type === "pie" ? <Pie data={data} /> : <Axes data={data} />}
    </svg>
  );
}

function Axes({ data }: { data: Task1Data }) {
  const all = data.series.flatMap((s) => s.values);
  const scale = niceScale(Math.max(...all, 0));
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const y = (v: number) => PAD.top + plotH - (v / scale.max) * plotH;
  const n = data.categories.length;
  const band = plotW / n;
  const ticks: number[] = [];
  for (let v = 0; v <= scale.max + scale.step / 2; v += scale.step) ticks.push(Number(v.toFixed(6)));

  return (
    <g>
      {ticks.map((v) => (
        <g key={v}>
          <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} stroke="var(--border)" strokeWidth={1} />
          <text x={PAD.left - 6} y={y(v)} textAnchor="end" dominantBaseline="middle" fill="currentColor">
            {formatValue(v)}
          </text>
        </g>
      ))}
      {data.categories.map((c, i) => (
        <text
          key={c}
          x={PAD.left + band * i + band / 2}
          y={H - PAD.bottom + 16}
          textAnchor="middle"
          fill="currentColor"
        >
          <title>{c}</title>
          {fit(c, band)}
        </text>
      ))}
      {data.x_label && (
        <text x={PAD.left + plotW / 2} y={H - 4} textAnchor="middle" fill="currentColor">
          {data.x_label}
        </text>
      )}
      {data.chart_type === "bar" ? (
        <Bars data={data} y={y} band={band} baseline={y(0)} />
      ) : (
        <Lines data={data} y={y} band={band} />
      )}
    </g>
  );
}

type PlotProps = { data: Task1Data; y: (v: number) => number; band: number };

function Bars({ data, y, band, baseline }: PlotProps & { baseline: number }) {
  const groups = data.series.length;
  const inner = band * 0.78;
  const gap = 2;
  const barW = Math.max(2, (inner - gap * (groups - 1)) / groups);
  return (
    <g>
      {data.series.map((s, si) =>
        s.values.map((v, ci) => {
          const x = PAD.left + band * ci + (band - inner) / 2 + si * (barW + gap);
          const top = y(v);
          const h = Math.max(0, baseline - top);
          const r = Math.min(4, barW / 2, h);
          // Yalnızca üst köşeler yuvarlak; taban eksene oturur.
          const d = `M${x},${baseline} V${top + r} Q${x},${top} ${x + r},${top} H${x + barW - r} Q${x + barW},${top} ${x + barW},${top + r} V${baseline} Z`;
          return (
            <path key={`${si}-${ci}`} d={d} fill={seriesColor(si)}>
              <title>{`${s.name} · ${data.categories[ci]}: ${withUnit(v, data.unit)}`}</title>
            </path>
          );
        }),
      )}
    </g>
  );
}

function Lines({ data, y, band }: PlotProps) {
  const x = (i: number) => PAD.left + band * i + band / 2;
  return (
    <g>
      {data.series.map((s, si) => (
        <g key={s.name}>
          <polyline
            points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(" ")}
            fill="none"
            stroke={seriesColor(si)}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {s.values.map((v, i) => (
            <circle key={i} cx={x(i)} cy={y(v)} r={4} fill={seriesColor(si)} stroke="var(--surface)" strokeWidth={2}>
              <title>{`${s.name} · ${data.categories[i]}: ${withUnit(v, data.unit)}`}</title>
            </circle>
          ))}
        </g>
      ))}
    </g>
  );
}

function Pie({ data }: { data: Task1Data }) {
  const values = data.series[0]?.values ?? [];
  const total = values.reduce((a, b) => a + b, 0) || 1;
  const cx = W / 2;
  const cy = H / 2;
  const r = Math.min(W, H) / 2 - 8;
  // Her dilimin başlangıç açısı: önceki dilimlerin toplamı (saat 12'den başlar).
  const starts = values.map((_, i) => -Math.PI / 2 + (values.slice(0, i).reduce((a, b) => a + b, 0) / total) * Math.PI * 2);
  return (
    <g>
      {values.map((v, i) => {
        const sweep = (v / total) * Math.PI * 2;
        const a0 = starts[i] ?? 0;
        const a1 = a0 + sweep;
        const large = sweep > Math.PI ? 1 : 0;
        const p0 = [cx + r * Math.cos(a0), cy + r * Math.sin(a0)];
        const p1 = [cx + r * Math.cos(a1), cy + r * Math.sin(a1)];
        const d =
          sweep >= Math.PI * 2 - 1e-6
            ? `M${cx - r},${cy} a${r},${r} 0 1,0 ${2 * r},0 a${r},${r} 0 1,0 ${-2 * r},0`
            : `M${cx},${cy} L${p0[0]},${p0[1]} A${r},${r} 0 ${large} 1 ${p1[0]},${p1[1]} Z`;
        const mid = a0 + sweep / 2;
        const showLabel = sweep > 0.35;
        return (
          <g key={data.categories[i]}>
            <path d={d} fill={seriesColor(i)} stroke="var(--surface)" strokeWidth={2}>
              <title>{`${data.categories[i]}: ${withUnit(v, data.unit)}`}</title>
            </path>
            {showLabel && (
              <text
                x={cx + r * 0.62 * Math.cos(mid)}
                y={cy + r * 0.62 * Math.sin(mid)}
                textAnchor="middle"
                dominantBaseline="middle"
                fill="#fff"
                fontWeight={600}
              >
                {withUnit(v, data.unit)}
              </text>
            )}
          </g>
        );
      })}
    </g>
  );
}

function Legend({ data }: { data: Task1Data }) {
  const items =
    data.chart_type === "pie"
      ? data.categories.map((c, i) => ({ name: c, value: withUnit(data.series[0]?.values[i] ?? 0, data.unit) }))
      : data.series.map((s) => ({ name: s.name, value: null }));
  if (items.length < 2) return null;
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm" lang="en">
      {items.map((item, i) => (
        <li key={item.name} className="flex items-center gap-1.5">
          <span aria-hidden="true" className="inline-block size-3 rounded-sm" style={{ background: seriesColor(i) }} />
          <TappableText context="ielts">{item.name}</TappableText>
          {item.value && <span className="text-muted tabular-nums">{item.value}</span>}
        </li>
      ))}
    </ul>
  );
}

function DataTable({ data }: { data: Task1Data }) {
  return (
    <div className="max-w-full overflow-x-auto">
      <table className="w-full min-w-max border-collapse text-sm tabular-nums" lang="en">
        <thead>
          <tr className="border-b border-border">
            <th className="px-2 py-1 text-left font-semibold">{data.x_label ?? ""}</th>
            {data.series.map((s) => (
              <th key={s.name} scope="col" className="px-2 py-1 text-right font-semibold">
                {s.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.categories.map((c, ci) => (
            <tr key={c} className="border-b border-border last:border-0">
              <th scope="row" className="px-2 py-1 text-left font-normal">
                {c}
              </th>
              {data.series.map((s) => (
                <td key={s.name} className="px-2 py-1 text-right">
                  {withUnit(s.values[ci] ?? 0, data.unit)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

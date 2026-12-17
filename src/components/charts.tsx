/**
 * Inline-SVG charts. Rules: one y-axis, thin marks, recessive grid, text in
 * text colours, a tooltip on hover/tap/focus, and an aria-label summary.
 * Team identity uses --home/--away (validated as a pair in both themes).
 */
import { useState, type ReactNode } from "react";
import { pressure } from "../lib/radar";
import { HEAT_COLS, HEAT_ROWS, type Movement } from "../lib/types";

/* ---------- tooltip ---------- */

interface TipState { x: number; y: number; body: ReactNode }

function useTip() {
  const [tip, setTip] = useState<TipState | null>(null);
  /** Props for a mark: show `body` at (x%, y%) of the chart box. */
  const bind = (x: number, y: number, body: ReactNode) => ({
    onPointerEnter: () => setTip({ x, y, body }),
    onPointerDown: () => setTip({ x, y, body }),
    onPointerLeave: () => setTip(null),
    onFocus: () => setTip({ x, y, body }),
    onBlur: () => setTip(null),
    tabIndex: 0,
  });
  const node = tip && (
    <div className="tip" role="status" style={{ left: `${tip.x}%`, top: `${tip.y}%` }}>{tip.body}</div>
  );
  return { bind, node };
}

export function Legend({ items }: { items: { label: string; color: string; dash?: boolean }[] }) {
  return (
    <ul className="legend">
      {items.map((i) => (
        <li key={i.label}><i style={{ background: i.color }} className={i.dash ? "dash" : ""} />{i.label}</li>
      ))}
    </ul>
  );
}

/* ---------- momentum (pressure over time) ---------- */

export function MomentumChart({ mv, userColor, oppColor, userName, oppName }: {
  mv: Movement; userColor: string; oppColor: string; userName: string; oppName: string;
}) {
  const { bind, node } = useTip();
  const W = 600, H = 170, mid = H / 2, pad = 6;
  const pts = mv.timeline;
  const bw = (W - pad * 2) / Math.max(1, pts.length);
  const avg = pts.reduce((a, p) => a + pressure(p), 0) / Math.max(1, pts.length);
  return (
    <div className="chart-box">
      <svg className="chart" viewBox={`0 0 ${W} ${H + 22}`} role="img"
        aria-label={`Attack momentum over the match. Above the line: ${userName} pressing; below: ${oppName}. Overall ${avg >= 0 ? userName : oppName} had more territory.`}>
        <line className="grid" x1={pad} x2={W - pad} y1={mid} y2={mid} />
        <line className="grid faint" x1={W / 2} x2={W / 2} y1={4} y2={H - 4} />
        {pts.map((p, i) => {
          const v = pressure(p);
          const h = Math.max(2, Math.abs(v) * (mid - 8));
          const x = pad + i * bw + 1;
          const up = v >= 0;
          return (
            <rect key={i} x={x} width={Math.max(1, bw - 2)} y={up ? mid - h : mid} height={h} rx={2}
              fill={up ? userColor : oppColor} className="mark"
              {...bind(((x + bw / 2) / W) * 100, ((up ? mid - h : mid + h) / (H + 22)) * 100,
                <><b>~{Math.round(p.t * 90)}′</b> {up ? userName : oppName} pressing · {Math.round(Math.abs(v) * 100)}%</>)} />
          );
        })}
        <text x={pad} y={H + 16}>0′</text>
        <text x={W / 2} y={H + 16} textAnchor="middle">HT</text>
        <text x={W - pad} y={H + 16} textAnchor="end">90′</text>
      </svg>
      {node}
      <Legend items={[{ label: `${userName} attacking`, color: userColor }, { label: `${oppName} attacking`, color: oppColor }]} />
    </div>
  );
}

/* ---------- heatmap ---------- */

/** `flip` draws the grid rotated 180° (an opponent attacking right-to-left). */
export function HeatPitch({ cells, color, label, flip = false }: {
  cells: number[]; color: string; label: string; flip?: boolean;
}) {
  const { bind, node } = useTip();
  const W = 600, H = 400;
  const cw = W / HEAT_COLS, ch = H / HEAT_ROWS;
  const max = Math.max(1, ...cells);
  const total = cells.reduce((a, b) => a + b, 0) || 1;
  const zone = (c: number) => (c < HEAT_COLS / 3 ? "user's third" : c < (2 * HEAT_COLS) / 3 ? "middle third" : "opponent's third");
  return (
    <div className="chart-box on-turf">
      <svg className="chart heat" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
        <rect className="heat-bg" x={0} y={0} width={W} height={H} rx={8} />
        {cells.map((v, i) => {
          if (!v) return null;
          const col = i % HEAT_COLS;
          const row = Math.floor(i / HEAT_COLS);
          const x = (flip ? HEAT_COLS - 1 - col : col) * cw;
          const y = (flip ? HEAT_ROWS - 1 - row : row) * ch;
          return (
            <rect key={i} x={x + 1} y={y + 1} width={cw - 2} height={ch - 2} rx={4} fill={color}
              fillOpacity={0.12 + 0.78 * Math.sqrt(v / max)} className="mark"
              {...bind(((x + cw / 2) / W) * 100, (y / H) * 100, <>{((v / total) * 100).toFixed(1)}% of positions · {zone(col)}</>)} />
          );
        })}
        <g className="heat-lines" fill="none">
          <rect x={2} y={2} width={W - 4} height={H - 4} rx={6} />
          <line x1={W / 2} x2={W / 2} y1={2} y2={H - 2} />
          <circle cx={W / 2} cy={H / 2} r={46} />
          <rect x={2} y={H / 2 - 100} width={84} height={200} />
          <rect x={W - 86} y={H / 2 - 100} width={84} height={200} />
        </g>
      </svg>
      {node}
      <div className="heat-scale" aria-hidden="true">
        <span>Less</span>
        <span className="heat-ramp">{[0.15, 0.35, 0.55, 0.75, 0.9].map((o) => <i key={o} style={{ background: color, opacity: o }} />)}</span>
        <span>More</span>
        <span className="grow" />
        <span>{flip ? "← Attacking" : "Attacking →"}</span>
      </div>
    </div>
  );
}

/* ---------- territory (thirds) ---------- */

export function ThirdsBar({ thirds, color }: { thirds: [number, number, number]; color: string }) {
  const names = ["Own third", "Middle third", "Final third"];
  const op = [0.35, 0.6, 1];
  return (
    <div className="thirds" role="img" aria-label={names.map((n, i) => `${n} ${Math.round(thirds[i] * 100)}%`).join(", ")}>
      <div className="thirds-bar">
        {thirds.map((v, i) => <span key={i} style={{ flexGrow: Math.max(v, 0.001), background: color, opacity: op[i] }} />)}
      </div>
      <div className="thirds-labels">
        {thirds.map((v, i) => <span key={i}><b className="num">{Math.round(v * 100)}%</b> {names[i]}</span>)}
      </div>
    </div>
  );
}

/* ---------- radar (spider) ---------- */

export interface RadarSeries { name: string; color: string; values: number[]; dashed?: boolean }

export function RadarChart({ axes, series, label }: { axes: string[]; series: RadarSeries[]; label: string }) {
  const { bind, node } = useTip();
  const S = 300, c = S / 2, r = 100, padX = 60;
  const n = axes.length;
  const pt = (i: number, v: number) => {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
    return [c + Math.cos(a) * r * v, c + Math.sin(a) * r * v] as const;
  };
  const clamp = (v: number) => Math.max(0.04, Math.min(1, v));
  const poly = (vals: number[]) => vals.map((v, i) => pt(i, clamp(v)).join(",")).join(" ");
  return (
    <div className="chart-box radar">
      <svg className="chart" viewBox={`${-padX} 0 ${S + padX * 2} ${S}`} role="img" aria-label={label}>
        {[0.25, 0.5, 0.75, 1].map((g) => <polygon key={g} className="grid" fill="none" points={poly(axes.map(() => g))} />)}
        {axes.map((a, i) => {
          const [x, y] = pt(i, 1);
          const [lx, ly] = pt(i, 1.16);
          return (
            <g key={a}>
              <line className="grid" x1={c} y1={c} x2={x} y2={y} />
              <text x={lx} y={ly + 4} textAnchor={Math.abs(lx - c) < 8 ? "middle" : lx > c ? "start" : "end"}>{a}</text>
            </g>
          );
        })}
        {series.map((s) => (
          <polygon key={s.name} points={poly(s.values)} fill={s.color} fillOpacity={s.dashed ? 0.04 : 0.18}
            stroke={s.color} strokeWidth={2} strokeDasharray={s.dashed ? "5 4" : undefined} strokeLinejoin="round" />
        ))}
        {series.map((s) => s.values.map((v, i) => {
          const [x, y] = pt(i, clamp(v));
          return (
            <circle key={`${s.name}${i}`} cx={x} cy={y} r={4} fill={s.color} stroke="var(--surface)" strokeWidth={2} className="mark"
              {...bind(((x + padX) / (S + padX * 2)) * 100, (y / S) * 100, <><b>{axes[i]}</b> · {s.name} {Math.round(v * 100)}</>)} />
          );
        }))}
      </svg>
      {node}
      {series.length > 1 && <Legend items={series.map((s) => ({ label: s.name, color: s.color, dash: s.dashed }))} />}
    </div>
  );
}

/* ---------- line chart with crosshair ---------- */

export interface LineSeries { name: string; color: string; values: (number | null)[] }

export function LineChart({ labels, series, min, max, suffix = "", label, ticks }: {
  labels: string[]; series: LineSeries[]; min: number; max: number; suffix?: string; label: string; ticks?: number[];
}) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 600, H = 200, L = 50, R = 14, T = 14, B = 28;
  const n = labels.length;
  const x = (i: number) => L + (n === 1 ? (W - L - R) / 2 : (i / (n - 1)) * (W - L - R));
  const y = (v: number) => T + ((max - v) / (max - min)) * (H - T - B);
  const tk = ticks ?? [min, (min + max) / 2, max];
  const slot = (W - L - R) / Math.max(1, n - 1);
  const path = (vals: (number | null)[]) => {
    let d = "", pen = false;
    vals.forEach((v, i) => {
      if (v == null) { pen = false; return; }
      d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
      pen = true;
    });
    return d;
  };
  const step = Math.max(1, Math.ceil(n / 6));
  return (
    <div className="chart-box">
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} onPointerLeave={() => setHover(null)}>
        {tk.map((t) => (
          <g key={t}>
            <line className="grid" x1={L} x2={W - R} y1={y(t)} y2={y(t)} />
            <text x={L - 6} y={y(t) + 4} textAnchor="end">{t}{suffix}</text>
          </g>
        ))}
        {labels.map((l, i) => (i % step === 0 || i === n - 1) && <text key={i} x={x(i)} y={H - 6} textAnchor="middle">{l}</text>)}
        {hover != null && <line className="crosshair" x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} />}
        {series.map((s) => <path key={s.name} d={path(s.values)} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />)}
        {series.map((s) => s.values.map((v, i) => v != null && (n <= 20 || hover === i) && (
          <circle key={`${s.name}${i}`} cx={x(i)} cy={y(v)} r={hover === i ? 5 : 3.5} fill={s.color} stroke="var(--surface)" strokeWidth={2} />
        )))}
        {labels.map((_, i) => (
          <rect key={i} x={x(i) - slot / 2} y={T} width={slot} height={H - T - B} fill="transparent" tabIndex={0}
            aria-label={`${labels[i]}: ${series.map((s) => `${s.name} ${s.values[i] ?? "–"}${suffix}`).join(", ")}`}
            onPointerEnter={() => setHover(i)} onPointerDown={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} />
        ))}
      </svg>
      {hover != null && (
        <div className="tip" role="status" style={{ left: `${(x(hover) / W) * 100}%`, top: `${(T / H) * 100}%` }}>
          <b>{labels[hover]}</b>
          {series.map((s) => (
            <span key={s.name} className="tip-row"><i style={{ background: s.color }} />{s.name} <b className="num">{s.values[hover] ?? "–"}{suffix}</b></span>
          ))}
        </div>
      )}
      {series.length > 1 && <Legend items={series.map((s) => ({ label: s.name, color: s.color }))} />}
    </div>
  );
}

/* ---------- grouped bars (e.g. goals for / against per match) ---------- */

export function GroupedBars({ labels, series, label }: { labels: string[]; series: LineSeries[]; label: string }) {
  const { bind, node } = useTip();
  const W = 600, H = 180, L = 30, R = 8, T = 12, B = 28;
  const top = Math.max(1, Math.ceil(Math.max(...series.flatMap((s) => s.values.map((v) => v ?? 0)))));
  const gw = (W - L - R) / Math.max(1, labels.length);
  const bw = Math.max(3, Math.min(18, (gw - 6) / series.length - 2));
  const y = (v: number) => T + ((top - v) / top) * (H - T - B);
  const tk = top <= 4 ? Array.from({ length: top + 1 }, (_, i) => i) : [0, Math.round(top / 2), top];
  const step = Math.max(1, Math.ceil(labels.length / 8));
  return (
    <div className="chart-box">
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
        {tk.map((t) => (
          <g key={t}>
            <line className="grid" x1={L} x2={W - R} y1={y(t)} y2={y(t)} />
            <text x={L - 6} y={y(t) + 4} textAnchor="end">{t}</text>
          </g>
        ))}
        {labels.map((l, i) => {
          const gx = L + i * gw + (gw - series.length * (bw + 2)) / 2;
          return (
            <g key={i}>
              {series.map((s, k) => {
                const v = s.values[i] ?? 0;
                const bx = gx + k * (bw + 2);
                const h = Math.max(v ? 3 : 1.5, y(0) - y(v));
                return (
                  <rect key={s.name} x={bx} y={y(0) - h} width={bw} height={h} rx={Math.min(4, bw / 2)} fill={s.color}
                    fillOpacity={v ? 1 : 0.35} className="mark"
                    {...bind(((bx + bw / 2) / W) * 100, ((y(0) - h) / H) * 100, <><b>{l}</b> · {s.name} {v}</>)} />
                );
              })}
              {(i % step === 0 || i === labels.length - 1) && <text x={L + i * gw + gw / 2} y={H - 6} textAnchor="middle">{l}</text>}
            </g>
          );
        })}
      </svg>
      {node}
      <Legend items={series.map((s) => ({ label: s.name, color: s.color }))} />
    </div>
  );
}

/* ---------- horizontal bar list (HTML) ---------- */

export function BarList({ items, max, format = (v) => String(v) }: {
  items: { key: string; label: ReactNode; value: number; color: string; aside?: ReactNode }[];
  max: number; format?: (v: number) => string;
}) {
  return (
    <ul className="barlist">
      {items.map((i) => (
        <li key={i.key}>
          <span className="bl-label">{i.label}</span>
          <span className="bl-track"><span style={{ width: `${Math.max(2, (i.value / max) * 100)}%`, background: i.color }} /></span>
          <b className="num bl-val">{format(i.value)}</b>
          {i.aside}
        </li>
      ))}
    </ul>
  );
}

/* ---------- segmented result bar (W/D/L) ---------- */

export function ResultSplit({ w, d, l }: { w: number; d: number; l: number }) {
  const t = Math.max(1, w + d + l);
  const parts = [
    { k: "Won", v: w, c: "var(--win)" },
    { k: "Drawn", v: d, c: "var(--draw)" },
    { k: "Lost", v: l, c: "var(--loss)" },
  ];
  return (
    <div className="thirds" role="img" aria-label={parts.map((p) => `${p.k} ${p.v}`).join(", ")}>
      <div className="thirds-bar">
        {parts.map((p) => p.v > 0 && <span key={p.k} style={{ flexGrow: p.v, background: p.c }} />)}
      </div>
      <div className="thirds-labels">
        {parts.map((p) => <span key={p.k}><b className="num">{p.v}</b> {p.k} <span className="muted">({Math.round((p.v / t) * 100)}%)</span></span>)}
      </div>
    </div>
  );
}

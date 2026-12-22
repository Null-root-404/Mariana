import React, { useMemo, useState } from 'react';
import { BarChart3, Check, Code2, Copy, Download } from 'lucide-react';
import type { UiLanguage } from '../types/chat';
import { getUiText } from '../utils/i18n';

type ChartType = 'bar' | 'line' | 'area' | 'pie';

interface ChartSeries {
  name: string;
  data: number[];
  color?: string;
}

interface ParsedChart {
  type: ChartType;
  title?: string;
  subtitle?: string;
  unit?: string;
  labels: string[];
  series: ChartSeries[];
}

const CHART_PALETTE = [
  '#0284c7', // sky-600
  '#4f46e5', // indigo-600
  '#0d9488', // teal-600
  '#d97706', // amber-600
  '#e11d48', // rose-600
  '#64748b', // slate-500
];

function isSafeColor(c: unknown): c is string {
  return typeof c === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(c.trim());
}

function parseChartJson(raw: string): ParsedChart | null {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;

    const rawType = typeof parsed.type === 'string' ? parsed.type.toLowerCase().trim() : 'bar';
    const type: ChartType =
      rawType === 'line' || rawType === 'area' || rawType === 'pie' || rawType === 'donut'
        ? (rawType === 'donut' ? 'pie' : rawType)
        : 'bar';

    const rawLabels = Array.isArray(parsed.labels) ? parsed.labels : [];
    const labels = rawLabels
      .slice(0, 32)
      .map((l) => String(l ?? '').trim().slice(0, 48));

    let series: ChartSeries[] = [];
    if (Array.isArray(parsed.series) && parsed.series.length > 0) {
      series = parsed.series
        .slice(0, 6)
        .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
        .map((s, idx) => ({
          name: typeof s.name === 'string' && s.name.trim() ? s.name.trim().slice(0, 40) : `Series ${idx + 1}`,
          data: Array.isArray(s.data)
            ? s.data.slice(0, 32).map((n) => {
                const v = Number(n);
                return Number.isFinite(v) ? v : 0;
              })
            : [],
          color: isSafeColor(s.color) ? s.color.trim() : CHART_PALETTE[idx % CHART_PALETTE.length],
        }))
        .filter((s) => s.data.length > 0);
    } else if (Array.isArray(parsed.values) && parsed.values.length > 0) {
      series = [
        {
          name: typeof parsed.label === 'string' && parsed.label.trim() ? parsed.label.trim().slice(0, 40) : 'Value',
          data: parsed.values.slice(0, 32).map((n) => {
            const v = Number(n);
            return Number.isFinite(v) ? v : 0;
          }),
          color: CHART_PALETTE[0],
        },
      ];
    }

    if (series.length === 0 || labels.length === 0) return null;
    const count = Math.min(labels.length, Math.max(...series.map((s) => s.data.length)));
    if (count === 0) return null;

    return {
      type,
      title: typeof parsed.title === 'string' ? parsed.title.trim().slice(0, 100) : undefined,
      subtitle: typeof parsed.subtitle === 'string' ? parsed.subtitle.trim().slice(0, 120) : undefined,
      unit: typeof parsed.unit === 'string' ? parsed.unit.trim().slice(0, 18) : '',
      labels: labels.slice(0, count),
      series: series.map((s) => ({
        ...s,
        data: labels.slice(0, count).map((_, i) => (Number.isFinite(s.data[i]) ? s.data[i] : 0)),
      })),
    };
  } catch {
    return null;
  }
}

function formatNum(v: number, unit?: string): string {
  const abs = Math.abs(v);
  const formatted =
    abs >= 1_000_000
      ? `${(v / 1_000_000).toFixed(2).replace(/\.00$/, '')}M`
      : abs >= 10_000
      ? `${(v / 1_000).toFixed(1).replace(/\.0$/, '')}K`
      : Number.isInteger(v)
      ? v.toLocaleString()
      : v.toFixed(2).replace(/0$/, '');
  return unit ? `${formatted} ${unit}` : formatted;
}

function csvCell(val: string | number): string {
  const s = String(val);
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

interface ChartBlockProps {
  rawJson: string;
  uiLang?: UiLanguage;
  fallback: React.ReactNode;
}

export const ChartBlock: React.FC<ChartBlockProps> = ({ rawJson, uiLang = 'en', fallback }) => {
  const t = getUiText(uiLang);
  const chart = useMemo(() => parseChartJson(rawJson), [rawJson]);
  const [view, setView] = useState<'chart' | 'data'>('chart');
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);

  if (!chart) {
    // Graceful streaming state when JSON starts with { and hasn't closed yet
    if (rawJson.trim().startsWith('{') && !rawJson.trim().endsWith('}')) {
      return (
        <div className="my-3 px-4 py-6 rounded-xl border border-slate-200/80 dark:border-slate-700/75 bg-slate-50/70 dark:bg-[#11161f] text-center text-xs text-slate-500 dark:text-slate-400">
          {t.preparingChart}
        </div>
      );
    }
    return <>{fallback}</>;
  }

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(rawJson);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore
    }
  };

  const handleDownloadCsv = () => {
    const header = ['Label', ...chart.series.map((s) => s.name)].map(csvCell).join(',');
    const rows = chart.labels.map((lbl, i) =>
      [lbl, ...chart.series.map((s) => s.data[i] ?? 0)].map(csvCell).join(',')
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(chart.title || 'mariana-chart').replace(/[^a-z0-9-_ ]/gi, '').trim() || 'mariana-chart'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderSvg = () => {
    const count = chart.labels.length;

    if (chart.type === 'pie') {
      const s = chart.series[0];
      const total = Math.max(
        1e-9,
        s.data.reduce((sum, v) => sum + Math.max(0, v), 0)
      );
      const size = 210;
      const cx = size / 2;
      const cy = size / 2;
      const r = 74;
      const strokeW = 28;
      const circumference = 2 * Math.PI * r;
      let offset = 0;

      return (
        <div className="flex flex-col sm:flex-row items-center justify-center gap-5 py-2" dir="ltr">
          <svg
            viewBox={`0 0 ${size} ${size}`}
            className="w-44 h-44 shrink-0"
            role="img"
            aria-label={chart.title || 'Pie chart'}
          >
            {s.data.map((rawVal, i) => {
              const val = Math.max(0, rawVal);
              const frac = val / total;
              const dash = frac * circumference;
              const currOffset = offset;
              offset += dash;
              const isHighlighted = activeIdx === i;
              return (
                <circle
                  key={`${chart.labels[i]}-${i}`}
                  cx={cx}
                  cy={cy}
                  r={r}
                  fill="none"
                  stroke={CHART_PALETTE[i % CHART_PALETTE.length]}
                  strokeWidth={isHighlighted ? strokeW + 5 : strokeW}
                  strokeDasharray={`${Math.max(0, dash - 1.5)} ${circumference}`}
                  strokeDashoffset={-currOffset}
                  transform={`rotate(-90 ${cx} ${cy})`}
                  className="transition-all duration-150 cursor-pointer"
                  opacity={activeIdx === null || isHighlighted ? 1 : 0.45}
                  onMouseEnter={() => setActiveIdx(i)}
                  onMouseLeave={() => setActiveIdx(null)}
                  onClick={() => setActiveIdx((p) => (p === i ? null : i))}
                />
              );
            })}
            <text
              x={cx}
              y={cy - 4}
              textAnchor="middle"
              className="fill-slate-900 dark:fill-slate-100 text-[15px] font-semibold"
            >
              {activeIdx !== null ? formatNum(s.data[activeIdx] ?? 0, chart.unit) : formatNum(total, chart.unit)}
            </text>
            <text
              x={cx}
              y={cy + 14}
              textAnchor="middle"
              className="fill-slate-500 dark:fill-slate-400 text-[10px]"
            >
              {activeIdx !== null ? chart.labels[activeIdx].slice(0, 14) : 'Total'}
            </text>
          </svg>
          <ul className="space-y-1.5 min-w-[140px] max-w-full">
            {chart.labels.map((lbl, i) => {
              const val = Math.max(0, s.data[i] ?? 0);
              const pct = ((val / total) * 100).toFixed(1).replace(/\.0$/, '');
              const isHighlighted = activeIdx === i;
              return (
                <li key={`${lbl}-${i}`}>
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIdx(i)}
                    onMouseLeave={() => setActiveIdx(null)}
                    onClick={() => setActiveIdx((p) => (p === i ? null : i))}
                    className={`w-full flex items-center justify-between gap-3 px-2 py-1 rounded-md text-xs transition-colors cursor-pointer ${
                      isHighlighted ? 'bg-slate-100 dark:bg-slate-800/80' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: CHART_PALETTE[i % CHART_PALETTE.length] }}
                      />
                      <span className="truncate text-slate-700 dark:text-slate-200">{lbl}</span>
                    </span>
                    <span className="font-mono-tabular text-slate-500 dark:text-slate-400 shrink-0">
                      {pct}%
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      );
    }

    const W = 560;
    const H = 230;
    const padL = 48;
    const padR = 18;
    const padT = 18;
    const padB = 34;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const allVals = chart.series.flatMap((s) => s.data);
    const minRaw = Math.min(0, ...allVals);
    const maxRaw = Math.max(...allVals, 1);
    const range = Math.max(1e-9, maxRaw - minRaw);
    const maxV = maxRaw + (maxRaw === minRaw ? 1 : range * 0.08);
    const minV = minRaw < 0 ? minRaw - range * 0.08 : 0;
    const span = Math.max(1e-9, maxV - minV);

    const yOf = (val: number) => padT + plotH - ((val - minV) / span) * plotH;
    const zeroY = yOf(0);
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((tFrac) => minV + span * tFrac);

    const xSlot = plotW / Math.max(1, count);
    const xPoint = (i: number) =>
      count === 1 ? padL + plotW / 2 : padL + (i / (count - 1)) * plotW;

    const showEveryLabel = count > 8 ? Math.ceil(count / 7) : 1;

    return (
      <div className="x-scroll-smooth" dir="ltr">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full min-w-[320px] max-w-full h-auto block"
          role="img"
          aria-label={chart.title || `${chart.type} chart`}
        >
          {/* Horizontal gridlines */}
          {ticks.map((tickVal, idx) => {
            const y = yOf(tickVal);
            return (
              <g key={idx}>
                <line
                  x1={padL}
                  x2={W - padR}
                  y1={y}
                  y2={y}
                  stroke="currentColor"
                  className="text-slate-200 dark:text-slate-800"
                  strokeWidth={idx === 0 ? 1.2 : 1}
                  strokeDasharray={idx === 0 ? undefined : '3 3'}
                />
                <text
                  x={padL - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-slate-400 dark:fill-slate-500 text-[10px]"
                >
                  {formatNum(tickVal)}
                </text>
              </g>
            );
          })}

          {chart.type === 'bar' && (
            <>
              {chart.labels.map((lbl, i) => {
                const groupW = xSlot * 0.7;
                const barW = Math.max(4, Math.min(34, groupW / chart.series.length - 2));
                const totalBarsW = barW * chart.series.length + 2 * (chart.series.length - 1);
                const startX = padL + i * xSlot + (xSlot - totalBarsW) / 2;
                const isSelected = activeIdx === i;
                return (
                  <g
                    key={`${lbl}-${i}`}
                    className="cursor-pointer"
                    onMouseEnter={() => setActiveIdx(i)}
                    onMouseLeave={() => setActiveIdx(null)}
                    onClick={() => setActiveIdx((p) => (p === i ? null : i))}
                  >
                    <rect
                      x={padL + i * xSlot}
                      y={padT}
                      width={xSlot}
                      height={plotH}
                      fill="currentColor"
                      className="text-slate-900 dark:text-white"
                      opacity={isSelected ? 0.05 : 0}
                    />
                    {chart.series.map((s, sIdx) => {
                      const val = s.data[i] ?? 0;
                      const yVal = yOf(val);
                      const topY = Math.min(yVal, zeroY);
                      const barH = Math.max(2, Math.abs(zeroY - yVal));
                      return (
                        <rect
                          key={s.name}
                          x={startX + sIdx * (barW + 2)}
                          y={topY}
                          width={barW}
                          height={barH}
                          rx={Math.min(4, barW / 3)}
                          fill={s.color || CHART_PALETTE[sIdx % CHART_PALETTE.length]}
                          opacity={activeIdx === null || isSelected ? 1 : 0.45}
                          className="transition-opacity duration-150"
                        />
                      );
                    })}
                    {(i % showEveryLabel === 0 || i === count - 1) && (
                      <text
                        x={padL + i * xSlot + xSlot / 2}
                        y={H - 12}
                        textAnchor="middle"
                        className="fill-slate-500 dark:fill-slate-400 text-[10px]"
                      >
                        {lbl.length > 10 ? `${lbl.slice(0, 9)}…` : lbl}
                      </text>
                    )}
                  </g>
                );
              })}
            </>
          )}

          {(chart.type === 'line' || chart.type === 'area') && (
            <>
              {chart.series.map((s, sIdx) => {
                const color = s.color || CHART_PALETTE[sIdx % CHART_PALETTE.length];
                const pts = s.data.map((v, i) => ({ x: xPoint(i), y: yOf(v), v }));
                const linePath = pts
                  .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
                  .join(' ');
                const areaPath =
                  chart.type === 'area' && pts.length > 1
                    ? `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${zeroY.toFixed(1)} L ${pts[0].x.toFixed(1)} ${zeroY.toFixed(1)} Z`
                    : '';
                return (
                  <g key={s.name}>
                    {areaPath && <path d={areaPath} fill={color} opacity={0.14} />}
                    <path
                      d={linePath}
                      fill="none"
                      stroke={color}
                      strokeWidth={2.25}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    {pts.map((p, i) => (
                      <circle
                        key={i}
                        cx={p.x}
                        cy={p.y}
                        r={activeIdx === i ? 5 : 3.2}
                        fill={color}
                        stroke="white"
                        strokeWidth={1.5}
                        className="cursor-pointer transition-all duration-150"
                        onMouseEnter={() => setActiveIdx(i)}
                        onMouseLeave={() => setActiveIdx(null)}
                        onClick={() => setActiveIdx((prev) => (prev === i ? null : i))}
                      />
                    ))}
                  </g>
                );
              })}
              {chart.labels.map((lbl, i) =>
                i % showEveryLabel === 0 || i === count - 1 ? (
                  <text
                    key={`${lbl}-${i}`}
                    x={xPoint(i)}
                    y={H - 12}
                    textAnchor="middle"
                    className="fill-slate-500 dark:fill-slate-400 text-[10px]"
                  >
                    {lbl.length > 10 ? `${lbl.slice(0, 9)}…` : lbl}
                  </text>
                ) : null
              )}
            </>
          )}
        </svg>
      </div>
    );
  };

  return (
    <div className="my-3 rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-white dark:bg-[#11161f] overflow-hidden">
      <div className="px-4 py-2.5 border-b border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2 flex-wrap">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
            {chart.title || t.chart}
          </div>
          {chart.subtitle && (
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {chart.subtitle}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/90">
            <button
              type="button"
              onClick={() => setView('chart')}
              className={`h-6 px-2 rounded-md text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors ${
                view === 'chart'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <BarChart3 className="w-3 h-3" />
              {t.chart}
            </button>
            <button
              type="button"
              onClick={() => setView('data')}
              className={`h-6 px-2 rounded-md text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors ${
                view === 'data'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Code2 className="w-3 h-3" />
              {t.data}
            </button>
          </div>
          <button
            type="button"
            onClick={handleDownloadCsv}
            title={t.downloadCsv}
            className="h-7 px-2 rounded-md text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 inline-flex items-center gap-1 cursor-pointer"
          >
            <Download className="w-3 h-3" />
            {t.downloadCsv}
          </button>
        </div>
      </div>

      {view === 'chart' ? (
        <div className="p-3.5 space-y-2.5">
          {renderSvg()}

          {/* Interactive Readout Bar */}
          {chart.type !== 'pie' && (
            <div className="flex items-center justify-between gap-3 flex-wrap pt-1 border-t border-slate-100 dark:border-slate-800/80 text-[11px]">
              <div className="flex items-center gap-3 flex-wrap">
                {chart.series.map((s, idx) => (
                  <span key={s.name} className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: s.color || CHART_PALETTE[idx % CHART_PALETTE.length] }}
                    />
                    {s.name}
                    {activeIdx !== null && (
                      <strong className="font-mono-tabular text-slate-900 dark:text-slate-100">
                        {formatNum(s.data[activeIdx] ?? 0, chart.unit)}
                      </strong>
                    )}
                  </span>
                ))}
              </div>
              {activeIdx !== null && (
                <span className="text-slate-500 dark:text-slate-400 font-medium">
                  {chart.labels[activeIdx]}
                </span>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="relative bg-slate-950 text-slate-100">
          <button
            type="button"
            onClick={handleCopy}
            className="absolute top-2.5 right-2.5 h-7 px-2 rounded-md bg-slate-800 hover:bg-slate-700 text-[11px] font-medium text-slate-200 inline-flex items-center gap-1 cursor-pointer"
          >
            {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
            {copied ? t.copied : t.copy}
          </button>
          <pre dir="ltr" className="p-4 pr-20 x-scroll-smooth text-xs font-mono-tabular leading-relaxed">
            {rawJson}
          </pre>
        </div>
      )}
    </div>
  );
};

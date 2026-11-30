import { useId, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Camera } from 'lucide-react';
import { fmtID } from '../../data/labData';
import { buildSmoothAreaPath, buildSmoothSplinePaths, niceTicks, Point2D } from './chartUtils';

export interface ComboTrendChartProps {
  labels: string[];
  barValues: number[];
  lineValues?: number[];
  barLabel?: string;
  lineLabel?: string;
  barColor?: string;
  lineColor?: string;
  barColors?: string[];
  unit?: string;
  height?: number;
  selectedIndex?: number | null;
  onSelectIndex?: (idx: number) => void;
  showModeToggle?: boolean;
  defaultMode?: 'combo' | 'bar' | 'line';
  yAxisMax?: number;
  referenceLines?: { value: number; label: string; color: string }[];
  secondaryAxis?: boolean;
}

/**
 * Generates an SVG path for a vertical bar with crisp rounded top corners
 * and a flat baseline sitting flush on `bottomY`.
 */
function buildRoundedTopBarPath(
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number
): string {
  if (h <= 0.5 || w <= 0) return '';
  const r = Math.max(0, Math.min(radius, w / 2, h));
  const x2 = x + w;
  const y2 = y + h;
  if (r <= 0.5) {
    return `M ${x.toFixed(2)} ${y2.toFixed(2)} L ${x.toFixed(2)} ${y.toFixed(2)} L ${x2.toFixed(2)} ${y.toFixed(2)} L ${x2.toFixed(2)} ${y2.toFixed(2)} Z`;
  }
  return [
    `M ${x.toFixed(2)} ${y2.toFixed(2)}`,
    `L ${x.toFixed(2)} ${(y + r).toFixed(2)}`,
    `Q ${x.toFixed(2)} ${y.toFixed(2)} ${(x + r).toFixed(2)} ${y.toFixed(2)}`,
    `L ${(x2 - r).toFixed(2)} ${y.toFixed(2)}`,
    `Q ${x2.toFixed(2)} ${y.toFixed(2)} ${x2.toFixed(2)} ${(y + r).toFixed(2)}`,
    `L ${x2.toFixed(2)} ${y2.toFixed(2)}`,
    'Z',
  ].join(' ');
}

export function ComboTrendChart({
  labels,
  barValues,
  lineValues,
  barLabel = 'Pemeriksaan',
  lineLabel = 'Kunjungan',
  barColor = '#1668e3',
  lineColor = '#0d9488',
  barColors,
  unit = '',
  height = 290,
  selectedIndex = null,
  onSelectIndex,
  showModeToggle = true,
  defaultMode = 'combo',
  yAxisMax,
  referenceLines = [],
  secondaryAxis = false,
}: ComboTrendChartProps) {
  const uid = useId().replace(/:/g, '');
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [mode, setMode] = useState<'combo' | 'bar' | 'line'>(defaultMode);
  const [showBar, setShowBar] = useState(true);
  const [showLine, setShowLine] = useState(Boolean(lineValues?.length));

  const effectiveBar = mode !== 'line' && showBar;
  const effectiveLine = Boolean(lineValues?.length) && mode !== 'bar' && showLine;

  const W = 760;
  const H = height;
  const padL = 54;
  const padR = secondaryAxis && effectiveLine ? 54 : 20;
  const padT = 28;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const { leftTicks, leftMax, rightTicks, rightMax, barPts, linePts, stats } = useMemo(() => {
    const n = Math.max(1, labels.length);
    const maxB = effectiveBar ? Math.max(...barValues, 0) : 0;
    const maxL = !secondaryAxis && effectiveLine && lineValues ? Math.max(...lineValues, 0) : 0;
    const refMax = referenceLines.length ? Math.max(...referenceLines.map((r) => r.value)) : 0;
    const rawLMax = yAxisMax ?? Math.max(maxB, maxL, refMax, 10);
    const lt = niceTicks(rawLMax, 5, 0);
    const lMax = lt[lt.length - 1] || 10;

    let rt: number[] = [0, 10];
    let rMax = 10;
    if (secondaryAxis && lineValues?.length) {
      const rawR = Math.max(...lineValues, 5);
      rt = niceTicks(rawR, 5, 0);
      rMax = rt[rt.length - 1] || 10;
    }

    const colW = plotW / n;
    const bPts: Point2D[] = labels.map((_, i) => {
      const cx = padL + colW * i + colW / 2;
      const val = barValues[i] || 0;
      const y = padT + plotH - (val / lMax) * plotH;
      return { x: cx, y };
    });

    const lPts: Point2D[] = (lineValues || []).map((v, i) => {
      const cx = padL + colW * i + colW / 2;
      const denom = secondaryAxis ? rMax : lMax;
      const y = padT + plotH - ((v || 0) / denom) * plotH;
      return { x: cx, y };
    });

    const sourceVals = effectiveBar ? barValues : lineValues || barValues;
    const nonZero = sourceVals.filter((v) => v > 0);
    const avg = nonZero.length ? nonZero.reduce((a, b) => a + b, 0) / nonZero.length : 0;
    let peakIdx = -1;
    let peakVal = -Infinity;
    sourceVals.forEach((v, idx) => {
      if (v > peakVal) {
        peakVal = v;
        peakIdx = idx;
      }
    });

    return {
      leftTicks: lt,
      leftMax: lMax,
      rightTicks: rt,
      rightMax: rMax,
      barPts: bPts,
      linePts: lPts,
      stats: { avg, peakIdx, peakVal: Math.max(0, peakVal) },
    };
  }, [
    labels,
    barValues,
    lineValues,
    effectiveBar,
    effectiveLine,
    secondaryAxis,
    yAxisMax,
    referenceLines,
    plotW,
    plotH,
  ]);

  const colW = plotW / Math.max(1, labels.length);
  const barW = Math.min(36, Math.max(9, colW * 0.56));
  const uniqueCustomColors = useMemo(
    () => (barColors ? Array.from(new Set(barColors)) : []),
    [barColors]
  );

  const splinePath = useMemo(() => {
    if (!effectiveLine || !linePts.length) return '';
    return buildSmoothSplinePaths(linePts, 0.34)[0] || '';
  }, [effectiveLine, linePts]);

  const areaPath = useMemo(() => {
    if (!effectiveLine || !linePts.length) return '';
    return buildSmoothAreaPath(linePts, padT + plotH, 0.34);
  }, [effectiveLine, linePts, plotH]);

  const activeIdx = hoverIdx ?? selectedIndex;

  const handleExportPng = () => {
    const svg = svgRef.current;
    if (!svg) return;
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('width', String(W * 2));
    clone.setAttribute('height', String(H * 2));
    const styles = getComputedStyle(document.documentElement);
    const surface = styles.getPropertyValue('--surface').trim() || '#ffffff';
    const inkPrimary = styles.getPropertyValue('--ink-primary').trim() || '#0f172a';
    const inkMuted = styles.getPropertyValue('--ink-muted').trim() || '#64748b';
    const hairline = styles.getPropertyValue('--border-hairline').trim() || '#e2e8f0';
    const accent = styles.getPropertyValue('--accent').trim() || barColor;
    const serialized = new XMLSerializer()
      .serializeToString(clone)
      .replace(/var\(--surface\)/g, surface)
      .replace(/var\(--surface-muted\)/g, '#f1f5f9')
      .replace(/var\(--ink-primary\)/g, inkPrimary)
      .replace(/var\(--ink-muted\)/g, inkMuted)
      .replace(/var\(--border-hairline\)/g, hairline)
      .replace(/var\(--accent\)/g, accent);
    const blob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = W * 2;
      canvas.height = H * 2;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = surface;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0);
        const pngUrl = canvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.href = pngUrl;
        link.download = `Grafik_${barLabel.replace(/\s+/g, '_')}.png`;
        link.click();
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  return (
    <div className="w-full select-none">
      {/* Top interactive bar: series legend toggles, summary stats & mode switch */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setShowBar((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
              showBar && mode !== 'line'
                ? 'border-[var(--border-hairline)] bg-[var(--surface-muted)] text-[var(--ink-primary)]'
                : 'border-transparent text-[var(--ink-muted)] opacity-55 hover:opacity-85'
            }`}
          >
            <span className="w-2.5 h-2.5 rounded-xs shrink-0" style={{ backgroundColor: barColor }} />
            <span>{barLabel}</span>
          </button>

          {lineValues && lineValues.length > 0 && (
            <button
              type="button"
              onClick={() => setShowLine((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                showLine && mode !== 'bar'
                  ? 'border-[var(--border-hairline)] bg-[var(--surface-muted)] text-[var(--ink-primary)]'
                  : 'border-transparent text-[var(--ink-muted)] opacity-55 hover:opacity-85'
              }`}
            >
              <span className="w-3 h-0.5 rounded-full shrink-0" style={{ backgroundColor: lineColor }} />
              <span>{lineLabel}</span>
            </button>
          )}

          {labels.length > 1 && stats.peakVal > 0 && (
            <div className="hidden sm:inline-flex items-center gap-1.5 text-[11px] text-[var(--ink-muted)] pl-1">
              <span aria-hidden="true">·</span>
              <span>
                Puncak{' '}
                <strong className="font-mono-num text-[var(--ink-primary)]">
                  {fmtID(stats.peakVal)}
                  {unit}
                </strong>
                {stats.peakIdx >= 0 && labels[stats.peakIdx] ? ` (${labels[stats.peakIdx]})` : ''}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Rata-rata{' '}
                <strong className="font-mono-num text-[var(--ink-primary)]">
                  {fmtID(stats.avg, 1)}
                  {unit}
                </strong>
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {showModeToggle && lineValues && lineValues.length > 0 && (
            <div className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-muted)] p-0.5 text-[11px] font-semibold">
              {(['combo', 'bar', 'line'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={`px-2.5 py-1 rounded-md transition-all cursor-pointer whitespace-nowrap ${
                    mode === m
                      ? 'bg-[var(--surface)] text-[var(--ink-primary)] shadow-xs'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {m === 'combo' ? 'Kombo' : m === 'bar' ? 'Batang' : 'Tren'}
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={handleExportPng}
            title="Simpan gambar grafik (PNG)"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)] hover:bg-[var(--surface-muted)] text-[11px] font-medium text-[var(--ink-secondary)] transition-colors cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5" />
            <span className="hidden md:inline">PNG</span>
          </button>
        </div>
      </div>

      {/* Responsive SVG Canvas + Hover Tooltip */}
      <div className="relative w-full">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-auto overflow-visible block"
          onMouseLeave={() => setHoverIdx(null)}
        >
          <defs>
            <linearGradient id={`plot-bg-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={barColor} stopOpacity="0.025" />
              <stop offset="100%" stopColor={barColor} stopOpacity="0.0" />
            </linearGradient>

            <linearGradient id={`area-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={lineColor} stopOpacity="0.24" />
              <stop offset="70%" stopColor={lineColor} stopOpacity="0.06" />
              <stop offset="100%" stopColor={lineColor} stopOpacity="0.0" />
            </linearGradient>

            <linearGradient id={`bar-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={barColor} stopOpacity="1" />
              <stop offset="55%" stopColor={barColor} stopOpacity="0.94" />
              <stop offset="100%" stopColor={barColor} stopOpacity="0.82" />
            </linearGradient>

            {uniqueCustomColors.map((col, idx) => (
              <linearGradient key={col} id={`bar-c-${uid}-${idx}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={col} stopOpacity="1" />
                <stop offset="55%" stopColor={col} stopOpacity="0.94" />
                <stop offset="100%" stopColor={col} stopOpacity="0.82" />
              </linearGradient>
            ))}

            <filter id={`bar-glow-${uid}`} x="-20%" y="-15%" width="140%" height="140%">
              <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor={barColor} floodOpacity="0.28" />
            </filter>

            <filter id={`line-glow-${uid}`} x="-10%" y="-20%" width="120%" height="140%">
              <feDropShadow dx="0" dy="3" stdDeviation="2.5" floodColor={lineColor} floodOpacity="0.26" />
            </filter>
          </defs>

          {/* Framed subtle plot backdrop */}
          <rect
            x={padL}
            y={padT}
            width={plotW}
            height={plotH}
            rx={10}
            fill={`url(#plot-bg-${uid})`}
          />

          {/* Horizontal Gridlines & Left Y-Axis */}
          {leftTicks.map((t) => {
            const y = padT + plotH - (t / leftMax) * plotH;
            return (
              <g key={`lt-${t}`}>
                <line
                  x1={padL}
                  x2={W - padR}
                  y1={y}
                  y2={y}
                  stroke="var(--border-hairline)"
                  strokeDasharray={t === 0 ? undefined : '3 4'}
                  strokeWidth={t === 0 ? 1.4 : 1}
                  opacity={t === 0 ? 0.95 : 0.75}
                />
                <text
                  x={padL - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-[var(--ink-secondary)] text-[10.5px] font-semibold font-mono-num"
                >
                  {fmtID(t)}
                  {unit}
                </text>
              </g>
            );
          })}

          {/* Secondary Right Y-Axis */}
          {secondaryAxis &&
            effectiveLine &&
            rightTicks.map((t) => {
              const y = padT + plotH - (t / rightMax) * plotH;
              return (
                <text
                  key={`rt-${t}`}
                  x={W - padR + 8}
                  y={y + 3.5}
                  textAnchor="start"
                  className="text-[10.5px] font-semibold font-mono-num"
                  fill={lineColor}
                >
                  {fmtID(t)}
                </text>
              );
            })}

          {/* Threshold / Target Reference Lines */}
          {referenceLines.map((rl) => {
            const y = padT + plotH - (rl.value / leftMax) * plotH;
            if (y < padT - 5 || y > padT + plotH + 5) return null;
            return (
              <g key={rl.label}>
                <line
                  x1={padL}
                  x2={W - padR}
                  y1={y}
                  y2={y}
                  stroke={rl.color}
                  strokeWidth={1.5}
                  strokeDasharray="6 4"
                  opacity={0.9}
                />
                <text
                  x={W - padR - 4}
                  y={y - 5}
                  textAnchor="end"
                  fill={rl.color}
                  className="text-[10px] font-semibold"
                >
                  {rl.label}
                </text>
              </g>
            );
          })}

          {/* Hover / Selected Column Spotlight Band */}
          {activeIdx !== null && labels[activeIdx] !== undefined && (
            <g>
              <rect
                x={padL + colW * activeIdx + 2}
                y={padT}
                width={Math.max(4, colW - 4)}
                height={plotH}
                rx={8}
                fill="var(--accent)"
                opacity={0.07}
              />
              <line
                x1={padL + colW * activeIdx + colW / 2}
                x2={padL + colW * activeIdx + colW / 2}
                y1={padT}
                y2={padT + plotH}
                stroke="var(--accent)"
                strokeWidth={1}
                strokeDasharray="3 3"
                opacity={0.45}
              />
            </g>
          )}

          {/* Modern Rounded-Top Bars with Gradient & Specular Rim */}
          {effectiveBar &&
            barPts.map((pt, i) => {
              const bH = Math.max(0, padT + plotH - pt.y);
              const isSelected = selectedIndex === i;
              const isHover = hoverIdx === i;
              const isHighlighted = isSelected || isHover;
              const customColor = barColors?.[i];
              const customIdx = customColor ? uniqueCustomColors.indexOf(customColor) : -1;
              const fillRef =
                customIdx >= 0 ? `url(#bar-c-${uid}-${customIdx})` : `url(#bar-${uid})`;
              const xLeft = pt.x - barW / 2;
              const radius = Math.min(7, barW / 2.6);
              const barPath = buildRoundedTopBarPath(xLeft, pt.y, barW, bH, radius);
              const val = barValues[i] ?? 0;
              const showTopCallout =
                bH > 4 &&
                (isHighlighted || (activeIdx === null && stats.peakIdx === i && labels.length <= 16));

              return (
                <g key={`b-${labels[i]}-${i}`}>
                  {barPath && (
                    <motion.path
                      d={barPath}
                      fill={fillRef}
                      filter={isHighlighted ? `url(#bar-glow-${uid})` : undefined}
                      initial={{ scaleY: 0, opacity: 0.35 }}
                      animate={{
                        scaleY: 1,
                        opacity: activeIdx !== null && !isHighlighted ? 0.38 : 1,
                      }}
                      transition={{
                        scaleY: {
                          duration: 0.48,
                          delay: Math.min(i * 0.022, 0.32),
                          ease: [0.22, 1, 0.36, 1],
                        },
                        opacity: { duration: 0.16 },
                      }}
                      style={{ transformOrigin: `${pt.x}px ${padT + plotH}px` }}
                      stroke={isSelected ? 'var(--ink-primary)' : 'none'}
                      strokeWidth={isSelected ? 1.75 : 0}
                    />
                  )}

                  {/* Crisp top specular rim inside bar cap */}
                  {bH > 8 && barW >= 12 && (
                    <line
                      x1={xLeft + Math.min(4, radius * 0.6)}
                      x2={xLeft + barW - Math.min(4, radius * 0.6)}
                      y1={pt.y + 1.5}
                      y2={pt.y + 1.5}
                      stroke="#ffffff"
                      strokeWidth={1.2}
                      strokeLinecap="round"
                      opacity={activeIdx !== null && !isHighlighted ? 0.12 : 0.42}
                    />
                  )}

                  {/* Floating numeric cap callout */}
                  {showTopCallout && (
                    <text
                      x={pt.x}
                      y={Math.max(padT - 6, pt.y - 6)}
                      textAnchor="middle"
                      className={`text-[10px] font-mono-num font-bold ${
                        isHighlighted ? 'fill-[var(--ink-primary)]' : 'fill-[var(--ink-muted)]'
                      }`}
                    >
                      {fmtID(val)}
                      {unit}
                    </text>
                  )}
                </g>
              );
            })}

          {/* Area & Smooth Spline Line */}
          {effectiveLine && areaPath && (
            <motion.path
              d={areaPath}
              fill={`url(#area-${uid})`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.45 }}
            />
          )}
          {effectiveLine && splinePath && (
            <motion.path
              d={splinePath}
              fill="none"
              stroke={lineColor}
              strokeWidth={3.1}
              strokeLinecap="round"
              strokeLinejoin="round"
              filter={`url(#line-glow-${uid})`}
              initial={{ pathLength: 0, opacity: 0.4 }}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
            />
          )}

          {/* Active Dots on Line */}
          {effectiveLine &&
            linePts.map((pt, i) => {
              const isFocused = hoverIdx === i || selectedIndex === i;
              return (
                <g key={`ld-${i}`}>
                  {isFocused && (
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={9}
                      fill={lineColor}
                      opacity={0.18}
                    />
                  )}
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isFocused ? 5.2 : 3.2}
                    fill="var(--surface)"
                    stroke={lineColor}
                    strokeWidth={isFocused ? 2.6 : 2}
                    className="transition-all duration-150"
                  />
                </g>
              );
            })}

          {/* X-Axis Labels */}
          {labels.map((lbl, i) => {
            const cx = padL + colW * i + colW / 2;
            const showEvery = labels.length > 20 ? 3 : labels.length > 14 ? 2 : 1;
            const shouldShow =
              i % showEvery === 0 || i === labels.length - 1 || hoverIdx === i || selectedIndex === i;
            if (!shouldShow) return null;
            const isSel = selectedIndex === i || hoverIdx === i;
            return (
              <text
                key={`xl-${i}`}
                x={cx}
                y={H - 10}
                textAnchor="middle"
                className={`text-[10.5px] font-mono-num ${
                  isSel ? 'fill-[var(--accent)] font-bold' : 'fill-[var(--ink-secondary)] font-medium'
                }`}
              >
                {lbl}
              </text>
            );
          })}

          {/* Invisible Full-Column Interactive Hit Targets */}
          {labels.map((_, i) => (
            <rect
              key={`hit-${i}`}
              x={padL + colW * i}
              y={padT - 8}
              width={colW}
              height={plotH + padB + 8}
              fill="transparent"
              className={onSelectIndex ? 'cursor-pointer' : 'cursor-crosshair'}
              onMouseEnter={() => setHoverIdx(i)}
              onClick={() => onSelectIndex?.(i)}
            />
          ))}
        </svg>

        {/* Floating Probe Tooltip */}
        <AnimatePresence>
          {hoverIdx !== null && labels[hoverIdx] !== undefined && (
            <motion.div
              key={`tip-${hoverIdx}`}
              initial={{ opacity: 0, y: 4, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 4 }}
              transition={{ duration: 0.14 }}
              style={{
                left: `${Math.min(82, Math.max(18, ((padL + colW * hoverIdx + colW / 2) / W) * 100))}%`,
              }}
              className="pointer-events-none absolute top-1 -translate-x-1/2 z-20 min-w-[172px] rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-solid)]/95 backdrop-blur-md px-3 py-2.5 shadow-lg text-xs"
            >
              <div className="font-semibold text-[var(--ink-primary)] mb-1.5 flex items-center justify-between gap-3">
                <span>{labels[hoverIdx]}</span>
                {onSelectIndex && (
                  <span className="text-[10px] text-[var(--accent)] font-medium">Klik pilih</span>
                )}
              </div>
              {effectiveBar && (
                <div className="flex items-center justify-between gap-3 text-[var(--ink-secondary)]">
                  <span className="flex items-center gap-1.5">
                    <span
                      className="w-2 h-2 rounded-xs"
                      style={{ backgroundColor: barColors?.[hoverIdx] || barColor }}
                    />
                    {barLabel}
                  </span>
                  <span className="font-mono-num font-bold text-[var(--ink-primary)]">
                    {fmtID(barValues[hoverIdx] ?? 0)}
                    {unit}
                  </span>
                </div>
              )}
              {effectiveLine && lineValues && (
                <div className="flex items-center justify-between gap-3 text-[var(--ink-secondary)] mt-0.5">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-0.5 rounded-full" style={{ backgroundColor: lineColor }} />
                    {lineLabel}
                  </span>
                  <span className="font-mono-num font-bold text-[var(--ink-primary)]">
                    {fmtID(lineValues[hoverIdx] ?? 0)}
                    {secondaryAxis ? '' : unit}
                  </span>
                </div>
              )}
              {stats.avg > 0 && effectiveBar && (
                <div className="mt-1.5 pt-1 border-t border-[var(--border-hairline)] flex items-center justify-between text-[10.5px] text-[var(--ink-muted)]">
                  <span>Selisih rata-rata</span>
                  <span className="font-mono-num font-semibold">
                    {((barValues[hoverIdx] ?? 0) - stats.avg) >= 0 ? '+' : ''}
                    {fmtID((barValues[hoverIdx] ?? 0) - stats.avg, 1)}
                    {unit}
                  </span>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

import { useId, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { fmtID } from '../../data/labData';
import { CHART_PALETTE } from './chartUtils';

export interface DonutSlice {
  label: string;
  value: number;
  color?: string;
}

interface InteractiveDonutChartProps {
  slices: DonutSlice[];
  centerLabel?: string;
  unit?: string;
  size?: number;
  selectedLabel?: string | null;
  onSelectSlice?: (label: string) => void;
}

export function InteractiveDonutChart({
  slices,
  centerLabel = 'Total',
  unit = '',
  size = 216,
  selectedLabel = null,
  onSelectSlice,
}: InteractiveDonutChartProps) {
  const uid = useId().replace(/:/g, '');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const cleanSlices = useMemo(
    () =>
      slices
        .filter((s) => s.value > 0)
        .map((s, idx) => ({
          ...s,
          color: s.color || CHART_PALETTE[idx % CHART_PALETTE.length],
        })),
    [slices]
  );

  const total = useMemo(() => cleanSlices.reduce((a, b) => a + b.value, 0), [cleanSlices]);

  const cx = size / 2;
  const cy = size / 2;
  const radius = size * 0.35;
  const strokeW = size * 0.14;
  const circumference = 2 * Math.PI * radius;

  let cumulativeOffset = 0;
  const arcs = cleanSlices.map((s) => {
    const frac = total > 0 ? s.value / total : 0;
    const len = frac * circumference;
    const dashOffset = -cumulativeOffset;
    cumulativeOffset += len;
    return {
      ...s,
      frac,
      pct: Math.round(frac * 1000) / 10,
      len,
      dashOffset,
    };
  });

  const activeIdx =
    hoveredIdx !== null
      ? hoveredIdx
      : selectedLabel
      ? arcs.findIndex((a) => a.label === selectedLabel)
      : -1;
  const activeArc = activeIdx >= 0 ? arcs[activeIdx] : null;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-5 w-full">
      {/* Modern Precision SVG Ring Gauge */}
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg viewBox={`0 0 ${size} ${size}`} className="w-full h-full -rotate-90 overflow-visible">
          <defs>
            {arcs.map((arc, i) => (
              <linearGradient
                key={`dg-${i}`}
                id={`donut-grad-${uid}-${i}`}
                x1="0%"
                y1="0%"
                x2="100%"
                y2="100%"
              >
                <stop offset="0%" stopColor={arc.color} stopOpacity="1" />
                <stop offset="100%" stopColor={arc.color} stopOpacity="0.88" />
              </linearGradient>
            ))}
            <filter id={`donut-glow-${uid}`} x="-25%" y="-25%" width="150%" height="150%">
              <feDropShadow dx="0" dy="2" stdDeviation="4" floodColor="#0f172a" floodOpacity="0.22" />
            </filter>
          </defs>

          {/* Outer precision telemetry ring */}
          <circle
            cx={cx}
            cy={cy}
            r={radius + strokeW / 2 + 5}
            fill="none"
            stroke="var(--border-hairline)"
            strokeWidth={1}
            strokeDasharray="2 4"
            opacity={0.75}
          />

          {/* Base track ring */}
          <circle
            cx={cx}
            cy={cy}
            r={radius}
            fill="none"
            stroke="var(--surface-muted)"
            strokeWidth={strokeW}
          />

          {/* Inner concentric well ring */}
          <circle
            cx={cx}
            cy={cy}
            r={radius - strokeW / 2 - 4}
            fill="var(--surface-muted)"
            fillOpacity={0.28}
            stroke="var(--border-hairline)"
            strokeWidth={1}
            opacity={0.75}
          />

          {/* Segmented Donut Arcs */}
          {arcs.map((arc, i) => {
            const isActive = activeIdx === i;
            const dimmed = activeIdx >= 0 && !isActive;
            const gap = arcs.length > 1 ? Math.min(3.5, arc.len * 0.25) : 0;
            const dashLen = Math.max(0.75, arc.len - gap);
            return (
              <motion.g
                key={arc.label}
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{
                  opacity: dimmed ? 0.32 : 1,
                  scale: isActive ? 1.03 : 1,
                }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                style={{ transformOrigin: `${cx}px ${cy}px` }}
              >
                <circle
                  cx={cx}
                  cy={cy}
                  r={radius}
                  fill="none"
                  stroke={`url(#donut-grad-${uid}-${i})`}
                  strokeWidth={isActive ? strokeW + 5.5 : strokeW}
                  strokeDasharray={`${dashLen} ${circumference}`}
                  strokeDashoffset={arc.dashOffset}
                  strokeLinecap="butt"
                  filter={isActive ? `url(#donut-glow-${uid})` : undefined}
                  className="cursor-pointer transition-[stroke-width] duration-150"
                  onMouseEnter={() => setHoveredIdx(i)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onClick={() => onSelectSlice?.(arc.label)}
                />
              </motion.g>
            );
          })}
        </svg>

        {/* Dynamic Center Readout */}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-6">
          <span className="text-[11px] font-medium text-[var(--ink-muted)] truncate max-w-[108px]">
            {activeArc ? activeArc.label : centerLabel}
          </span>
          <span className="text-xl font-bold text-[var(--ink-primary)] font-mono-num leading-tight mt-0.5">
            {fmtID(activeArc ? activeArc.value : total)}
            {unit}
          </span>
          {activeArc ? (
            <span
              className="text-[11px] font-bold font-mono-num mt-0.5"
              style={{ color: activeArc.color }}
            >
              {activeArc.pct}% porsi
            </span>
          ) : (
            <span className="text-[10.5px] text-[var(--ink-muted)] mt-0.5">
              {arcs.length} kategori
            </span>
          )}
        </div>
      </div>

      {/* Synchronized Legend List with Micro Progress Tracks */}
      <div className="flex-1 w-full space-y-1.5 min-w-0">
        {arcs.map((arc, i) => {
          const isActive = activeIdx === i;
          return (
            <button
              key={arc.label}
              type="button"
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
              onClick={() => onSelectSlice?.(arc.label)}
              className={`w-full rounded-xl px-2.5 py-2 text-left text-xs transition-all cursor-pointer border ${
                isActive
                  ? 'bg-[var(--surface-muted)] border-[var(--border-hairline)] text-[var(--ink-primary)] shadow-2xs'
                  : 'border-transparent text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)]/60'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-xs shrink-0 transition-transform"
                    style={{
                      backgroundColor: arc.color,
                      transform: isActive ? 'scale(1.15)' : 'scale(1)',
                    }}
                  />
                  <span className="truncate font-medium">{arc.label}</span>
                </span>
                <span className="flex items-center gap-2 shrink-0 font-mono-num">
                  <span className="font-bold text-[var(--ink-primary)]">
                    {fmtID(arc.value)}
                    {unit}
                  </span>
                  <span className="text-[var(--ink-secondary)] font-semibold w-11 text-right">{arc.pct}%</span>
                </span>
              </div>
              <div className="mt-1.5 h-1 w-full rounded-full bg-[var(--surface-muted)] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.max(2, arc.pct)}%`,
                    backgroundColor: arc.color,
                    opacity: activeIdx >= 0 && !isActive ? 0.4 : 0.9,
                  }}
                />
              </div>
            </button>
          );
        })}
        {!arcs.length && (
          <p className="text-xs text-[var(--ink-muted)] py-4 text-center">Belum ada data kategori.</p>
        )}
      </div>
    </div>
  );
}

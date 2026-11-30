import { useId, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Activity,
  Camera,
  Eye,
  EyeOff,
  Spline,
  TrendingUp,
} from 'lucide-react';
import { QcBlock, QcPointRaw } from '../../types/lab';
import { fmtID } from '../../data/labData';

interface LeveyJenningsChartProps {
  block: QcBlock;
  selectedIndex: number | null;
  onSelectPoint: (index: number) => void;
}

export interface WestgardEval {
  tag: string;
  level: 'ok' | 'warn' | 'reject';
  desc: string;
  rules: string[];
}

export function getWestgardStatus(z: number): {
  tag: string;
  level: 'ok' | 'warn' | 'reject';
  desc: string;
} {
  const az = Math.abs(z);
  if (az > 3) return { tag: '1-3s', level: 'reject', desc: 'Tolak (> ±3 SD)' };
  if (az > 2) return { tag: '1-2s', level: 'warn', desc: 'Peringatan (±2–3 SD)' };
  return { tag: 'OK', level: 'ok', desc: 'Dalam kendali (±2 SD)' };
}

/**
 * Evaluasi Westgard Multi-Rule lengkap pada deret titik QC:
 * - 1-3s (Tolak): 1 titik melampaui ±3 SD
 * - 2-2s (Tolak): 2 titik berturut-turut melampaui +2 SD atau -2 SD pada sisi yang sama
 * - R-4s (Tolak): Selisih 2 titik berturut-turut > 4 SD (satu > +2 SD, berikutnya < -2 SD atau sebaliknya)
 * - 4-1s (Peringatan): 4 titik berturut-turut melampaui +1 SD atau -1 SD pada sisi yang sama
 * - 10-x (Peringatan): 10 titik berturut-turut berada di sisi yang sama terhadap Mean
 * - 1-2s (Peringatan): 1 titik berada di antara ±2 SD dan ±3 SD
 */
export function evaluateWestgardSeries(
  pts: QcPointRaw[],
  mean: number,
  sd: number
): WestgardEval[] {
  const safeSd = sd > 0 ? sd : 0;
  const zs = pts.map((p) => (safeSd > 0 ? (p.v - mean) / safeSd : 0));

  return zs.map((z, i) => {
    const az = Math.abs(z);
    const rules: string[] = [];
    let level: 'ok' | 'warn' | 'reject' = 'ok';

    if (az > 3) {
      rules.push('1-3s');
      level = 'reject';
    }

    if (i > 0) {
      const prevZ = zs[i - 1];
      if ((z > 2 && prevZ > 2) || (z < -2 && prevZ < -2)) {
        rules.push('2-2s');
        level = 'reject';
      }
      if ((z > 2 && prevZ < -2) || (z < -2 && prevZ > 2) || Math.abs(z - prevZ) > 4) {
        if ((z > 2 && prevZ < -2) || (z < -2 && prevZ > 2)) {
          rules.push('R-4s');
          level = 'reject';
        }
      }
    }

    if (i >= 3) {
      const win4 = zs.slice(i - 3, i + 1);
      if (win4.every((val) => val > 1) || win4.every((val) => val < -1)) {
        rules.push('4-1s');
        if (level === 'ok') level = 'warn';
      }
    }

    if (i >= 9) {
      const win10 = zs.slice(i - 9, i + 1);
      if (win10.every((val) => val > 0) || win10.every((val) => val < 0)) {
        rules.push('10-x');
        if (level === 'ok') level = 'warn';
      }
    }

    if (az > 2 && az <= 3 && !rules.includes('1-3s')) {
      rules.push('1-2s');
      if (level === 'ok') level = 'warn';
    }

    if (rules.length === 0) {
      return {
        tag: 'OK',
        level: 'ok',
        desc: 'Dalam kendali (±2 SD)',
        rules: [],
      };
    }

    const primary = rules[0];
    const descMap: Record<string, string> = {
      '1-3s': 'Tolak · melampaui batas ±3 SD',
      '2-2s': 'Tolak · 2 kontrol beruntun > ±2 SD searah',
      'R-4s': 'Tolak · selisih beruntun > 4 SD',
      '4-1s': 'Peringatan · pergeseran 4 titik > ±1 SD',
      '10-x': 'Peringatan · tren 10 titik pada 1 sisi Mean',
      '1-2s': 'Peringatan · kontrol di zona ±2–3 SD',
    };

    return {
      tag: primary,
      level,
      desc: descMap[primary] || 'Perlu verifikasi QC',
      rules,
    };
  });
}

function buildSmoothPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  if (points.length === 2) {
    return `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)} L ${points[1].x.toFixed(2)} ${points[1].y.toFixed(2)}`;
  }

  let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    const tension = 0.22;
    const cp1x = p1.x + (p2.x - p0.x) * tension;
    const cp1y = p1.y + (p2.y - p0.y) * tension;
    const cp2x = p2.x - (p3.x - p1.x) * tension;
    const cp2y = p2.y - (p3.y - p1.y) * tension;
    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

export function LeveyJenningsChart({
  block,
  selectedIndex,
  onSelectPoint,
}: LeveyJenningsChartProps) {
  const uid = useId().replace(/:/g, '');
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [showZones, setShowZones] = useState(true);
  const [smoothCurve, setSmoothCurve] = useState(true);
  const [showMovingAvg, setShowMovingAvg] = useState(true);

  const { pts, mean, sd } = block;
  const W = 860;
  const H = 350;
  const padL = 62;
  const padR = 64;
  const padT = 26;
  const padB = 42;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const safeSd = sd > 0 ? sd : Math.max(0.01, Math.abs(mean) * 0.02);
  const minY = mean - 3.65 * safeSd;
  const maxY = mean + 3.65 * safeSd;
  const span = maxY - minY;

  const yOf = (val: number) => padT + plotH - ((val - minY) / span) * plotH;
  const meanY = yOf(mean);

  const westgardList = useMemo(
    () => evaluateWestgardSeries(pts, mean, safeSd),
    [pts, mean, safeSd]
  );

  const coords = useMemo(() => {
    const n = Math.max(1, pts.length);
    return pts.map((p, i) => {
      const x = n === 1 ? padL + plotW / 2 : padL + (i / (n - 1)) * plotW;
      const clampedVal = Math.max(minY + span * 0.02, Math.min(maxY - span * 0.02, p.v));
      const y = yOf(clampedVal);
      const z = safeSd > 0 ? (p.v - mean) / safeSd : 0;
      const wg = westgardList[i];
      // 3-point moving average for trend visibility
      const start = Math.max(0, i - 2);
      const slice = pts.slice(start, i + 1);
      const maVal = slice.reduce((s, item) => s + item.v, 0) / slice.length;
      const maClamped = Math.max(minY + span * 0.02, Math.min(maxY - span * 0.02, maVal));
      const maY = yOf(maClamped);
      return { x, y, maY, maVal, v: p.v, d: p.d, z, wg };
    });
  }, [pts, mean, safeSd, minY, maxY, span, plotW, plotH, westgardList]);

  const seriesPath = useMemo(() => {
    if (!coords.length) return '';
    if (smoothCurve) return buildSmoothPath(coords);
    return coords
      .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(2)} ${c.y.toFixed(2)}`)
      .join(' ');
  }, [coords, smoothCurve]);

  const movingAvgPath = useMemo(() => {
    if (coords.length < 2) return '';
    return buildSmoothPath(coords.map((c) => ({ x: c.x, y: c.maY })));
  }, [coords]);

  const ribbonPath = useMemo(() => {
    if (coords.length < 2 || !seriesPath) return '';
    const first = coords[0];
    const last = coords[coords.length - 1];
    return `${seriesPath} L ${last.x.toFixed(2)} ${meanY.toFixed(2)} L ${first.x.toFixed(2)} ${meanY.toFixed(2)} Z`;
  }, [coords, seriesPath, meanY]);

  const zoneStats = useMemo(() => {
    const total = coords.length || 1;
    let in1 = 0;
    let in2 = 0;
    let out2 = 0;
    let sum = 0;
    coords.forEach((c) => {
      sum += c.v;
      const az = Math.abs(c.z);
      if (az <= 1) in1++;
      else if (az <= 2) in2++;
      else out2++;
    });
    const actualMean = coords.length ? sum / coords.length : mean;
    const variance =
      coords.length > 1
        ? coords.reduce((acc, c) => acc + Math.pow(c.v - actualMean, 2), 0) /
          (coords.length - 1)
        : 0;
    const actualSd = Math.sqrt(variance);
    const biasPct = mean !== 0 ? ((actualMean - mean) / mean) * 100 : 0;

    return {
      actualMean,
      actualSd,
      biasPct,
      pct1: Math.round((in1 / total) * 100),
      pct2: Math.round((in2 / total) * 100),
      pctOut: Math.max(0, 100 - Math.round((in1 / total) * 100) - Math.round((in2 / total) * 100)),
      in1,
      in2,
      out2,
    };
  }, [coords, mean]);

  const zones = [
    { from: mean + 2 * safeSd, to: mean + 3 * safeSd, fill: `url(#lj-red-top-${uid})` },
    { from: mean - 3 * safeSd, to: mean - 2 * safeSd, fill: `url(#lj-red-bot-${uid})` },
    { from: mean + 1 * safeSd, to: mean + 2 * safeSd, fill: `url(#lj-amber-top-${uid})` },
    { from: mean - 2 * safeSd, to: mean - 1 * safeSd, fill: `url(#lj-amber-bot-${uid})` },
    { from: mean - 1 * safeSd, to: mean + 1 * safeSd, fill: `url(#lj-green-core-${uid})` },
  ];

  const refLines = [
    { label: '+3 SD', short: '+3s', val: mean + 3 * safeSd, color: '#e11d48', dash: '4 4' },
    { label: '+2 SD', short: '+2s', val: mean + 2 * safeSd, color: '#d97706', dash: '6 4' },
    { label: '+1 SD', short: '+1s', val: mean + 1 * safeSd, color: '#10b981', dash: '3 4' },
    { label: 'Mean', short: 'Mean', val: mean, color: '#1668e3', dash: undefined },
    { label: '-1 SD', short: '-1s', val: mean - 1 * safeSd, color: '#10b981', dash: '3 4' },
    { label: '-2 SD', short: '-2s', val: mean - 2 * safeSd, color: '#d97706', dash: '6 4' },
    { label: '-3 SD', short: '-3s', val: mean - 3 * safeSd, color: '#e11d48', dash: '4 4' },
  ];

  const digits = Math.abs(mean) < 20 ? 2 : Math.abs(mean) < 100 ? 1 : 0;
  const activeIdx = hoverIdx ?? selectedIndex;
  const activeCoord = activeIdx !== null ? coords[activeIdx] : null;

  const handleDownloadPng = () => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const styles = getComputedStyle(document.documentElement);
    const surfaceBg = styles.getPropertyValue('--surface').trim() || '#ffffff';
    const inkPrimary = styles.getPropertyValue('--ink-primary').trim() || '#0f172a';
    const inkMuted = styles.getPropertyValue('--ink-muted').trim() || '#64748b';
    const accentColor = styles.getPropertyValue('--accent').trim() || '#1668e3';
    const hairline = styles.getPropertyValue('--border-hairline').trim() || '#e2e8f0';

    const clone = svgEl.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', String(W));
    clone.setAttribute('height', String(H));

    let raw = new XMLSerializer().serializeToString(clone);
    raw = raw
      .replace(/var\(--surface\)/g, surfaceBg)
      .replace(/var\(--ink-primary\)/g, inkPrimary)
      .replace(/var\(--ink-muted\)/g, inkMuted)
      .replace(/var\(--accent\)/g, accentColor)
      .replace(/var\(--border-hairline\)/g, hairline);

    const blob = new Blob([raw], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const scale = 2;
      const canvas = document.createElement('canvas');
      canvas.width = W * scale;
      canvas.height = (H + 48) * scale;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.scale(scale, scale);
        ctx.fillStyle = surfaceBg;
        ctx.fillRect(0, 0, W, H + 48);
        ctx.fillStyle = inkPrimary;
        ctx.font = 'bold 14px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(`Grafik Levey-Jennings QC · ${block.param} (${block.label})`, 20, 24);
        ctx.fillStyle = inkMuted;
        ctx.font = '11px "JetBrains Mono", monospace';
        ctx.fillText(
          `Target Mean: ${fmtID(mean, digits)} | SD: ${fmtID(safeSd, 2)} | Aktual Mean: ${fmtID(zoneStats.actualMean, digits)} | n=${pts.length}`,
          20,
          40
        );
        ctx.drawImage(img, 0, 44, W, H);

        const pngUrl = canvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.href = pngUrl;
        const safeName = `${block.param}_${block.label}`.replace(/[^a-zA-Z0-9_-]+/g, '_');
        link.download = `QC_Levey_Jennings_${safeName}.png`;
        link.click();
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  return (
    <div className="w-full select-none space-y-3">
      {/* Modern Control & Legend Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-1">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[var(--ink-secondary)]">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-emerald-500/20" />
            <span>Terkendali (±2 SD)</span>
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span className="w-2.5 h-2.5 rounded-sm rotate-45 bg-amber-500 ring-2 ring-amber-500/20" />
            <span>Peringatan (1-2s / 4-1s / 10-x)</span>
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-600 ring-2 ring-rose-500/25" />
            <span>Tolak (1-3s / 2-2s / R-4s)</span>
          </span>
          {showMovingAvg && (
            <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ink-muted)]">
              <span className="w-4 h-0.5 border-t-2 border-dashed border-cyan-500" />
              <span>Tren Rata-rata 3 Titik</span>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSmoothCurve((s) => !s)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
              smoothCurve
                ? 'border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--border-hairline)] bg-[var(--surface-muted)] text-[var(--ink-secondary)]'
            }`}
            title="Ubah gaya garis grafik (kurva halus atau garis lurus)"
          >
            <Spline className="w-3.5 h-3.5" />
            <span>{smoothCurve ? 'Kurva Halus' : 'Garis Lurus'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowMovingAvg((m) => !m)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
              showMovingAvg
                ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-600 dark:text-cyan-400'
                : 'border-[var(--border-hairline)] bg-[var(--surface-muted)] text-[var(--ink-secondary)]'
            }`}
            title="Tampilkan atau sembunyikan garis tren rata-rata berjalan 3 titik"
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Tren MA-3</span>
          </button>

          <button
            type="button"
            onClick={() => setShowZones((z) => !z)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
              showZones
                ? 'border-[var(--border-hairline)] bg-[var(--surface-muted)] text-[var(--ink-primary)]'
                : 'border-[var(--border-hairline)] bg-transparent text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
            }`}
          >
            {showZones ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>Zona SD</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadPng}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border border-[var(--border-hairline)] bg-[var(--surface-muted)] text-[var(--ink-primary)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)] transition-colors cursor-pointer"
            title="Unduh grafik sebagai gambar PNG resolusi tinggi"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>Unduh PNG</span>
          </button>
        </div>
      </div>

      {/* Main SVG Plot Frame */}
      <div className="relative w-full rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-muted)]/35 p-2 sm:p-3">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-auto overflow-visible block"
          onMouseLeave={() => setHoverIdx(null)}
        >
          <defs>
            <linearGradient id={`lj-green-core-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.11" />
              <stop offset="50%" stopColor="#10b981" stopOpacity="0.05" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0.11" />
            </linearGradient>
            <linearGradient id={`lj-amber-top-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.14" />
              <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.06" />
            </linearGradient>
            <linearGradient id={`lj-amber-bot-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.14" />
            </linearGradient>
            <linearGradient id={`lj-red-top-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#e11d48" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#e11d48" stopOpacity="0.07" />
            </linearGradient>
            <linearGradient id={`lj-red-bot-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#e11d48" stopOpacity="0.07" />
              <stop offset="100%" stopColor="#e11d48" stopOpacity="0.16" />
            </linearGradient>
            <linearGradient id={`lj-area-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1668e3" stopOpacity="0.18" />
              <stop offset="50%" stopColor="#1668e3" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#1668e3" stopOpacity="0.18" />
            </linearGradient>
            <filter id={`lj-glow-${uid}`} x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="0" dy="2" stdDeviation="2.5" floodColor="#1668e3" floodOpacity="0.22" />
            </filter>
            <clipPath id={`lj-clip-${uid}`}>
              <rect x={padL} y={padT - 4} width={plotW} height={plotH + 8} rx="8" />
            </clipPath>
          </defs>

          {/* Outer Plot Background */}
          <rect
            x={padL}
            y={padT}
            width={plotW}
            height={plotH}
            rx="10"
            fill="var(--surface)"
            stroke="var(--border-hairline)"
            strokeWidth={1}
          />

          {/* Subtle Vertical Day Gridlines */}
          <g opacity={0.4}>
            {coords.map((c, i) => {
              const step = coords.length > 24 ? 3 : coords.length > 14 ? 2 : 1;
              if (i % step !== 0 && i !== coords.length - 1) return null;
              return (
                <line
                  key={`vg-${i}`}
                  x1={c.x}
                  x2={c.x}
                  y1={padT + 4}
                  y2={padT + plotH - 4}
                  stroke="var(--border-hairline)"
                  strokeWidth={0.8}
                  strokeDasharray="2 4"
                />
              );
            })}
          </g>

          {/* Shaded SD Zone Bands */}
          <g clipPath={`url(#lj-clip-${uid})`}>
            {showZones &&
              zones.map((z, idx) => {
                const y1 = yOf(z.to);
                const y2 = yOf(z.from);
                return (
                  <rect
                    key={`z-${idx}`}
                    x={padL}
                    y={Math.min(y1, y2)}
                    width={plotW}
                    height={Math.abs(y2 - y1)}
                    fill={z.fill}
                  />
                );
              })}

            {/* Deviation Ribbon around Mean */}
            {ribbonPath && (
              <motion.path
                d={ribbonPath}
                fill={`url(#lj-area-${uid})`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.5 }}
              />
            )}
          </g>

          {/* Reference Lines & Dual Axis Labels */}
          {refLines.map((rl) => {
            const y = yOf(rl.val);
            const isMean = rl.label === 'Mean';
            return (
              <g key={rl.label}>
                <line
                  x1={padL}
                  x2={W - padR}
                  y1={y}
                  y2={y}
                  stroke={rl.color}
                  strokeWidth={isMean ? 2.1 : 1.05}
                  strokeDasharray={rl.dash}
                  opacity={isMean ? 0.95 : 0.72}
                />
                {/* Left Measured Value */}
                <text
                  x={padL - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  fill={isMean ? rl.color : undefined}
                  className={`text-[10.5px] font-mono-num ${
                    isMean ? 'font-bold' : 'fill-[var(--ink-secondary)] font-semibold'
                  }`}
                >
                  {fmtID(rl.val, digits)}
                </text>
                {/* Right SD Badge */}
                <g transform={`translate(${W - padR + 7}, ${y})`}>
                  <rect
                    x={0}
                    y={-9}
                    width={46}
                    height={18}
                    rx={5}
                    fill={isMean ? rl.color : 'var(--surface)'}
                    stroke={rl.color}
                    strokeOpacity={isMean ? 1 : 0.4}
                    strokeWidth={1}
                  />
                  <text
                    x={23}
                    y={3.5}
                    textAnchor="middle"
                    fill={isMean ? '#ffffff' : rl.color}
                    className="text-[9.5px] font-bold font-mono-num"
                  >
                    {rl.label}
                  </text>
                </g>
              </g>
            );
          })}

          {/* Active Crosshair (Hover or Selected) */}
          {activeCoord && (
            <g>
              <line
                x1={activeCoord.x}
                x2={activeCoord.x}
                y1={padT}
                y2={padT + plotH}
                stroke="var(--accent)"
                strokeWidth={1.2}
                strokeDasharray="3 3"
                opacity={0.75}
              />
              <line
                x1={padL}
                x2={activeCoord.x}
                y1={activeCoord.y}
                y2={activeCoord.y}
                stroke="var(--accent)"
                strokeWidth={1}
                strokeDasharray="2 3"
                opacity={0.55}
              />
            </g>
          )}

          {/* 3-Point Moving Average Trend Overlay */}
          {showMovingAvg && movingAvgPath && (
            <path
              d={movingAvgPath}
              fill="none"
              stroke="#06b6d4"
              strokeWidth={1.6}
              strokeDasharray="5 4"
              strokeLinecap="round"
              opacity={0.85}
            />
          )}

          {/* Primary QC Trace */}
          {seriesPath && (
            <motion.path
              d={seriesPath}
              fill="none"
              stroke="var(--ink-primary)"
              strokeWidth={2.75}
              strokeLinejoin="round"
              strokeLinecap="round"
              filter={`url(#lj-glow-${uid})`}
              initial={{ pathLength: 0, opacity: 0.35 }}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            />
          )}

          {/* Data Points & Multi-Rule Westgard Callouts */}
          {coords.map((c, i) => {
            const isSel = selectedIndex === i;
            const isHov = hoverIdx === i;
            const fill =
              c.wg.level === 'reject'
                ? '#e11d48'
                : c.wg.level === 'warn'
                ? '#d97706'
                : '#10b981';

            return (
              <g key={`qc-${i}`} className="cursor-pointer" onClick={() => onSelectPoint(i)}>
                {(isSel || isHov || c.wg.level === 'reject') && (
                  <circle
                    cx={c.x}
                    cy={c.y}
                    r={isSel || isHov ? 11 : 8.5}
                    fill={fill}
                    opacity={isSel || isHov ? 0.22 : 0.14}
                  />
                )}

                {c.wg.level === 'warn' ? (
                  <rect
                    x={c.x - (isSel || isHov ? 5.2 : 4.2)}
                    y={c.y - (isSel || isHov ? 5.2 : 4.2)}
                    width={isSel || isHov ? 10.4 : 8.4}
                    height={isSel || isHov ? 10.4 : 8.4}
                    rx={1.5}
                    transform={`rotate(45 ${c.x} ${c.y})`}
                    fill={fill}
                    stroke="var(--surface)"
                    strokeWidth={2}
                  />
                ) : (
                  <circle
                    cx={c.x}
                    cy={c.y}
                    r={isSel || isHov ? 6.2 : c.wg.level === 'reject' ? 5.5 : 4.3}
                    fill={fill}
                    stroke="var(--surface)"
                    strokeWidth={2}
                  />
                )}

                {c.wg.level !== 'ok' && (
                  <g transform={`translate(${c.x}, ${c.y - 14})`}>
                    <rect
                      x={-18}
                      y={-9}
                      width={36}
                      height={15}
                      rx={4}
                      fill={fill}
                    />
                    <text
                      x={0}
                      y={1.5}
                      textAnchor="middle"
                      fill="#ffffff"
                      className="text-[8.5px] font-bold font-mono-num"
                    >
                      {c.wg.tag}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* X-Axis Labels */}
          {coords.map((c, i) => {
            const step = coords.length > 22 ? 3 : coords.length > 13 ? 2 : 1;
            if (
              i % step !== 0 &&
              i !== coords.length - 1 &&
              hoverIdx !== i &&
              selectedIndex !== i
            )
              return null;
            return (
              <text
                key={`qxl-${i}`}
                x={c.x}
                y={H - 12}
                textAnchor="middle"
                className={`text-[10px] font-mono-num ${
                  selectedIndex === i || hoverIdx === i
                    ? 'fill-[var(--accent)] font-bold'
                    : 'fill-[var(--ink-secondary)] font-medium'
                }`}
              >
                {c.d}
              </text>
            );
          })}

          {/* Interactive Hit Columns */}
          {coords.map((c, i) => {
            const w = plotW / Math.max(1, coords.length);
            return (
              <rect
                key={`qhit-${i}`}
                x={c.x - w / 2}
                y={padT}
                width={w}
                height={plotH + padB}
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHoverIdx(i)}
                onClick={() => onSelectPoint(i)}
              />
            );
          })}
        </svg>

        {/* Floating Glass HUD Tooltip */}
        <AnimatePresence>
          {hoverIdx !== null && coords[hoverIdx] && (
            <motion.div
              key={`qctip-${hoverIdx}`}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14 }}
              style={{
                left: `${Math.min(78, Math.max(22, (coords[hoverIdx].x / W) * 100))}%`,
              }}
              className="pointer-events-none absolute top-3 -translate-x-1/2 z-20 min-w-[200px] rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-solid)]/95 backdrop-blur-md px-3.5 py-2.5 shadow-xl text-xs"
            >
              <div className="font-bold text-[var(--ink-primary)] mb-1.5 flex items-center justify-between gap-3">
                <span>Titik #{hoverIdx + 1} · {coords[hoverIdx].d}</span>
                <span
                  className={`px-1.5 py-0.5 rounded font-mono-num text-[10px] font-bold text-white ${
                    coords[hoverIdx].wg.level === 'reject'
                      ? 'bg-rose-600'
                      : coords[hoverIdx].wg.level === 'warn'
                      ? 'bg-amber-500'
                      : 'bg-emerald-600'
                  }`}
                >
                  {coords[hoverIdx].wg.tag}
                </span>
              </div>
              <div className="space-y-0.5 text-[11.5px]">
                <div className="flex justify-between gap-4 text-[var(--ink-secondary)]">
                  <span>Nilai QC</span>
                  <span className="font-mono-num font-bold text-[var(--ink-primary)]">
                    {fmtID(coords[hoverIdx].v, digits)}
                  </span>
                </div>
                <div className="flex justify-between gap-4 text-[var(--ink-secondary)]">
                  <span>Z-Score</span>
                  <span className="font-mono-num font-semibold text-[var(--ink-primary)]">
                    {coords[hoverIdx].z >= 0 ? '+' : ''}
                    {fmtID(coords[hoverIdx].z, 2)} SD
                  </span>
                </div>
                <div className="flex justify-between gap-4 text-[var(--ink-secondary)]">
                  <span>Rata-rata 3 Titik</span>
                  <span className="font-mono-num font-medium text-cyan-600 dark:text-cyan-400">
                    {fmtID(coords[hoverIdx].maVal, digits)}
                  </span>
                </div>
              </div>
              <div className="text-[10.5px] text-[var(--ink-muted)] mt-1.5 pt-1.5 border-t border-[var(--border-hairline)]">
                {coords[hoverIdx].wg.rules.length > 1
                  ? `Aturan: ${coords[hoverIdx].wg.rules.join(', ')}`
                  : coords[hoverIdx].wg.desc}{' '}
                · Klik untuk sorot tabel
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Bottom Statistical Distribution & Shift Telemetry Bar */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)]/55 px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Activity className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <div className="min-w-0">
              <p className="text-[11px] text-[var(--ink-muted)]">Mean Aktual vs Target</p>
              <p className="text-xs font-bold font-mono-num text-[var(--ink-primary)] truncate">
                {fmtID(zoneStats.actualMean, digits)} <span className="font-normal text-[var(--ink-muted)]">/ {fmtID(mean, digits)}</span>
              </p>
            </div>
          </div>
          <span
            className={`text-[11px] font-mono-num font-semibold px-2 py-0.5 rounded-md ${
              Math.abs(zoneStats.biasPct) <= 2
                ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                : 'bg-amber-500/12 text-amber-600 dark:text-amber-400'
            }`}
          >
            Bias {zoneStats.biasPct >= 0 ? '+' : ''}
            {fmtID(zoneStats.biasPct, 2)}%
          </span>
        </div>

        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)]/55 px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div>
            <p className="text-[11px] text-[var(--ink-muted)]">SD Aktual vs Target</p>
            <p className="text-xs font-bold font-mono-num text-[var(--ink-primary)]">
              {fmtID(zoneStats.actualSd, 2)}{' '}
              <span className="font-normal text-[var(--ink-muted)]">/ {fmtID(safeSd, 2)}</span>
            </p>
          </div>
          <span className="text-[11px] font-mono-num text-[var(--ink-secondary)]">
            CV Aktual {zoneStats.actualMean > 0 ? fmtID((zoneStats.actualSd / zoneStats.actualMean) * 100, 2) : '0'}%
          </span>
        </div>

        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)]/55 px-3.5 py-2.5 space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-[var(--ink-muted)]">Distribusi Zona SD</span>
            <span className="font-mono-num font-semibold text-[var(--ink-primary)]">
              ±1 SD: {zoneStats.pct1}% · ±2 SD: {zoneStats.pct2}% · &gt;2 SD: {zoneStats.pctOut}%
            </span>
          </div>
          <div className="h-2 w-full rounded-full overflow-hidden bg-[var(--border-hairline)] flex">
            <div
              style={{ width: `${zoneStats.pct1}%` }}
              className="bg-emerald-500 transition-all duration-300"
              title={`Dalam ±1 SD: ${zoneStats.in1} titik (${zoneStats.pct1}%)`}
            />
            <div
              style={{ width: `${zoneStats.pct2}%` }}
              className="bg-amber-500 transition-all duration-300"
              title={`Dalam ±1–2 SD: ${zoneStats.in2} titik (${zoneStats.pct2}%)`}
            />
            <div
              style={{ width: `${zoneStats.pctOut}%` }}
              className="bg-rose-500 transition-all duration-300"
              title={`Di luar ±2 SD: ${zoneStats.out2} titik (${zoneStats.pctOut}%)`}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

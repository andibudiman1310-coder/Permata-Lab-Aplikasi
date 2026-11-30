import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  Filter,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { QcBlock } from '../../types/lab';
import { fmtID, QC_SHEET_URL } from '../../data/labData';
import {
  evaluateWestgardSeries,
  LeveyJenningsChart,
} from '../charts/LeveyJenningsChart';

interface SdQcViewProps {
  blocks: QcBlock[];
  live: boolean;
  onRefresh?: () => void;
}

type StatusFilter = 'all' | 'flagged' | 'ok';

function getBlockYear(b: QcBlock): string {
  const fromLabel = b.label.match(/\b(20\d{2})\b/);
  if (fromLabel) return fromLabel[1];
  for (let i = b.pts.length - 1; i >= 0; i--) {
    const m = b.pts[i]?.d?.match(/\b(20\d{2})\b/);
    if (m) return m[1];
  }
  return '';
}

function getBlockCodeDisplay(b: QcBlock, showYearSuffix = false): string {
  const stripped = b.label
    .replace(/\b20\d{2}\b\s*[·\-–|]?\s*/g, '')
    .trim();
  const base = stripped || (b.lot ? `Kode ${b.lot}` : b.label);
  if (!showYearSuffix) return base;
  const yr = getBlockYear(b);
  return yr && !base.includes(yr) ? `${base} (${yr})` : base;
}

export function SdQcView({ blocks, live, onRefresh }: SdQcViewProps) {
  const [group, setGroup] = useState<'hematologi' | 'kimia'>('hematologi');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [summaryScope, setSummaryScope] = useState<'group' | 'all'>('group');

  const groupBlocks = useMemo(
    () => blocks.filter((b) => b.group === group),
    [blocks, group]
  );

  const availableYears = useMemo(
    () =>
      Array.from(new Set(groupBlocks.map(getBlockYear).filter(Boolean))).sort(
        (a, b) => Number(b) - Number(a)
      ),
    [groupBlocks]
  );

  const [selectedYear, setSelectedYear] = useState<string>('');
  const activeYear =
    selectedYear === 'all'
      ? 'all'
      : availableYears.includes(selectedYear)
      ? selectedYear
      : availableYears[0] || 'all';

  const yearBlocks = useMemo(
    () =>
      activeYear === 'all'
        ? groupBlocks
        : groupBlocks.filter((b) => getBlockYear(b) === activeYear),
    [groupBlocks, activeYear]
  );

  const params = useMemo(
    () => Array.from(new Set(yearBlocks.map((b) => b.param))),
    [yearBlocks]
  );

  const [selectedParam, setSelectedParam] = useState<string>(params[0] || '');
  const activeParam = params.includes(selectedParam) ? selectedParam : params[0] || '';

  const paramBlocks = useMemo(
    () => yearBlocks.filter((b) => b.param === activeParam),
    [yearBlocks, activeParam]
  );

  const [selectedBlockLabel, setSelectedBlockLabel] = useState<string>(
    paramBlocks[0]?.label || ''
  );
  const activeBlock =
    paramBlocks.find((b) => b.label === selectedBlockLabel) || paramBlocks[0];

  const [selectedPointIdx, setSelectedPointIdx] = useState<number | null>(null);
  const rowRefs = useRef<Record<number, HTMLTableRowElement | null>>({});

  useEffect(() => {
    if (selectedPointIdx !== null && rowRefs.current[selectedPointIdx]) {
      rowRefs.current[selectedPointIdx]?.scrollIntoView({
        block: 'nearest',
        behavior: 'smooth',
      });
    }
  }, [selectedPointIdx]);

  const metrics = useMemo(() => {
    if (!activeBlock) return null;
    const { mean, sd, pts } = activeBlock;
    const safeSd = sd > 0 ? sd : Math.max(0.01, Math.abs(mean) * 0.02);
    const cv = mean > 0 ? (safeSd / mean) * 100 : 0;
    const digits = Math.abs(mean) < 20 ? 2 : Math.abs(mean) < 100 ? 1 : 0;

    const wgSeries = evaluateWestgardSeries(pts, mean, safeSd);
    let warnCount = 0;
    let rejectCount = 0;
    let okCount = 0;

    const rows = pts.map((p, i) => {
      const z = safeSd > 0 ? (p.v - mean) / safeSd : 0;
      const wg = wgSeries[i];
      if (wg.level === 'warn') warnCount++;
      else if (wg.level === 'reject') rejectCount++;
      else okCount++;
      return { ...p, i, z, wg };
    });

    const passRate = pts.length > 0 ? Math.round((okCount / pts.length) * 100) : 100;

    return {
      mean,
      sd: safeSd,
      cv,
      digits,
      warnCount,
      rejectCount,
      okCount,
      passRate,
      rows,
    };
  }, [activeBlock]);

  const filteredRows = useMemo(() => {
    if (!metrics) return [];
    if (statusFilter === 'flagged') {
      return metrics.rows.filter((r) => r.wg.level !== 'ok');
    }
    if (statusFilter === 'ok') {
      return metrics.rows.filter((r) => r.wg.level === 'ok');
    }
    return metrics.rows;
  }, [metrics, statusFilter]);

  const summaryRows = useMemo(() => {
    const baseBlocks =
      summaryScope === 'all'
        ? blocks
        : blocks.filter((b) => b.group === group);
    const sourceBlocks =
      activeYear === 'all'
        ? baseBlocks
        : baseBlocks.filter((b) => getBlockYear(b) === activeYear);

    return sourceBlocks.map((b) => {
      const safeSd = b.sd > 0 ? b.sd : Math.max(0.01, Math.abs(b.mean) * 0.02);
      const cv = b.mean > 0 ? (safeSd / b.mean) * 100 : 0;
      const digits = Math.abs(b.mean) < 20 ? 2 : Math.abs(b.mean) < 100 ? 1 : 0;
      const wg = evaluateWestgardSeries(b.pts, b.mean, safeSd);
      let warnCount = 0;
      let rejectCount = 0;
      wg.forEach((w) => {
        if (w.level === 'reject') rejectCount++;
        else if (w.level === 'warn') warnCount++;
      });
      const status: 'Tolak' | 'Peringatan' | 'Terkendali' =
        rejectCount > 0 ? 'Tolak' : warnCount > 0 ? 'Peringatan' : 'Terkendali';

      return {
        block: b,
        sd: safeSd,
        cv,
        digits,
        warnCount,
        rejectCount,
        status,
      };
    });
  }, [blocks, summaryScope, group, activeYear]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[var(--ink-primary)]">
            Standar Deviasi QC (Levey-Jennings Modern)
          </h1>
          <p className="text-xs text-[var(--ink-muted)] mt-0.5">
            {live ? 'Terhubung Google Sheets QC Live' : 'Data Kontrol Cadangan'} · Evaluasi Westgard Multi-Rule (1-3s, 2-2s, R-4s, 4-1s, 10-x, 1-2s)
          </p>
        </div>
        <div className="flex items-center gap-2">
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface)] text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--surface-muted)] cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Muat Ulang</span>
            </button>
          )}
          <a
            href={QC_SHEET_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface)] text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--surface-muted)]"
          >
            <span>Buka Sheet QC</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface)] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)] p-0.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setGroup('hematologi');
                setSelectedPointIdx(null);
              }}
              className={`px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                group === 'hematologi'
                  ? 'bg-[var(--surface)] text-[var(--ink-primary)] shadow-xs'
                  : 'text-[var(--ink-muted)]'
              }`}
            >
              Hematologi
            </button>
            <button
              type="button"
              onClick={() => {
                setGroup('kimia');
                setSelectedPointIdx(null);
              }}
              className={`px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                group === 'kimia'
                  ? 'bg-[var(--surface)] text-[var(--ink-primary)] shadow-xs'
                  : 'text-[var(--ink-muted)]'
              }`}
            >
              Kimia Klinik
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-semibold text-[var(--ink-muted)]">Tahun:</span>
            <select
              aria-label="Pilih Tahun QC"
              value={activeYear}
              onChange={(e) => {
                setSelectedYear(e.target.value);
                setSelectedPointIdx(null);
              }}
              className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)]"
            >
              <option value="all">Semua Tahun</option>
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-semibold text-[var(--ink-muted)]">Parameter:</span>
            <select
              aria-label="Pilih Parameter QC"
              value={activeParam}
              onChange={(e) => {
                setSelectedParam(e.target.value);
                setSelectedPointIdx(null);
              }}
              className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)]"
            >
              {params.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-semibold text-[var(--ink-muted)]">
              {group === 'hematologi' ? 'Kode:' : 'Lot:'}
            </span>
            <select
              aria-label="Pilih Kode atau Lot Standar Deviasi QC"
              value={activeBlock?.label || ''}
              onChange={(e) => {
                setSelectedBlockLabel(e.target.value);
                setSelectedPointIdx(null);
              }}
              className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)]"
            >
              {paramBlocks.map((b, idx) => (
                <option key={`${b.label}-${idx}`} value={b.label}>
                  {getBlockCodeDisplay(b, activeYear === 'all')}
                </option>
              ))}
            </select>
          </div>
        </div>

        {metrics && (
          <div className="flex items-center gap-2 text-xs">
            <span className="text-[var(--ink-muted)]">Kepatuhan QC:</span>
            <span className="inline-flex items-center gap-1 font-mono-num font-bold text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {metrics.passRate}% ({metrics.okCount}/{activeBlock?.pts.length || 0})
            </span>
          </div>
        )}
      </div>

      {activeBlock && metrics && (
        <>
          {/* Telemetry Strip */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3.5">
            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface)] p-4">
              <p className="text-xs text-[var(--ink-muted)]">Mean Target</p>
              <p className="text-xl font-bold font-mono-num text-[var(--ink-primary)] mt-1">
                {fmtID(metrics.mean, metrics.digits)}
              </p>
            </div>
            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface)] p-4">
              <p className="text-xs text-[var(--ink-muted)]">Standar Deviasi (SD)</p>
              <p className="text-xl font-bold font-mono-num text-[var(--ink-primary)] mt-1">
                {fmtID(metrics.sd, 2)}
              </p>
            </div>
            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface)] p-4">
              <p className="text-xs text-[var(--ink-muted)]">Koefisien Variasi (CV%)</p>
              <p className="text-xl font-bold font-mono-num text-[var(--accent)] mt-1">
                {fmtID(metrics.cv, 2)}%
              </p>
            </div>
            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface)] p-4">
              <p className="text-xs text-[var(--ink-muted)]">Jumlah Titik Kontrol</p>
              <p className="text-xl font-bold font-mono-num text-[var(--ink-primary)] mt-1">
                {activeBlock.pts.length}
              </p>
            </div>
            <div className="col-span-2 md:col-span-1 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface)] p-4">
              <p className="text-xs text-[var(--ink-muted)]">Westgard Multi-Rule</p>
              <div className="flex items-center gap-1.5 mt-1">
                {metrics.rejectCount > 0 ? (
                  <>
                    <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                    <span className="text-sm font-bold text-rose-600">
                      {metrics.rejectCount} Tolak · {metrics.warnCount} Peringatan
                    </span>
                  </>
                ) : metrics.warnCount > 0 ? (
                  <>
                    <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
                    <span className="text-sm font-bold text-amber-600">
                      {metrics.warnCount} Peringatan
                    </span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="text-sm font-bold text-emerald-600">Terkendali</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Modern Levey-Jennings Chart + Side Line Guide */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
            <div className="xl:col-span-8 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface)] p-5 flex flex-col justify-between h-full">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <h2 className="text-base font-bold text-[var(--ink-primary)]">
                    Grafik Kontrol {activeBlock.param} · {activeBlock.label}
                  </h2>
                  <p className="text-xs text-[var(--ink-muted)]">
                    {activeBlock.source} · Klik titik pada grafik untuk menyorot rincian hasil kontrol di tabel bawah
                  </p>
                </div>
              </div>
              <LeveyJenningsChart
                block={activeBlock}
                selectedIndex={selectedPointIdx}
                onSelectPoint={(idx) =>
                  setSelectedPointIdx((cur) => (cur === idx ? null : idx))
                }
              />
            </div>

            {/* Side Panel: Arti Garis & Tindakan yang Harus Dilakukan */}
            <aside className="xl:col-span-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface)] p-4 sm:p-5 flex flex-col justify-between gap-3 h-full">
              <div className="space-y-3">
                <div className="flex items-center gap-2.5 pb-2.5 border-b border-[var(--border-hairline)]">
                  <div className="p-1.5 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] shrink-0">
                    <BookOpen className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-[var(--ink-primary)] leading-tight">
                      Arti Garis &amp; Tindakan QC
                    </h3>
                    <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                      Panduan cepat pembacaan garis &amp; tindak lanjut petugas
                    </p>
                  </div>
                </div>

                {/* Dynamic Status Recommendation Banner */}
                <div
                  className={`rounded-xl border px-3 py-2.5 text-xs space-y-1 ${
                    metrics.rejectCount > 0
                      ? 'border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                      : metrics.warnCount > 0
                      ? 'border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                      : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-bold text-[11.5px]">
                    {metrics.rejectCount > 0 ? (
                      <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                    ) : metrics.warnCount > 0 ? (
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>
                      {metrics.rejectCount > 0
                        ? 'Status: Perlu Tindak Lanjut Segera'
                        : metrics.warnCount > 0
                        ? 'Status: Peringatan Kendali Mutu'
                        : 'Status: QC Dalam Kendali'}
                    </span>
                  </div>
                  <p className="text-[11px] leading-snug opacity-95">
                    {metrics.rejectCount > 0
                      ? 'Pelanggaran tolak (1-3s / 2-2s / R-4s): tunda rilis hasil pasien, cek reagen & kalibrasi, lalu ulangi QC.'
                      : metrics.warnCount > 0
                      ? 'Ada titik peringatan atau tren pergeseran (1-2s / 4-1s / 10-x): periksa reagen & ulangi kontrol bila perlu.'
                      : 'Seluruh titik berada dalam kendali ±2 SD. Pelayanan sampel pasien dapat dilanjutkan normal.'}
                  </p>
                </div>
              </div>

              {/* Compact Structured Line Guide */}
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)]/45 divide-y divide-[var(--border-hairline)] overflow-hidden">
                {[
                  {
                    name: 'Garis Utama (Nilai QC)',
                    swatch: (
                      <span className="w-6 h-0.5 bg-[var(--ink-primary)] inline-block shrink-0 rounded-full" />
                    ),
                    text: 'Nilai kontrol harian · ',
                    action: 'klik titik untuk cek Z-Score.',
                  },
                  {
                    name: 'Biru Muda Putus-putus (MA-3)',
                    swatch: (
                      <span className="w-6 h-0 border-t-2 border-dashed border-cyan-500 inline-block shrink-0" />
                    ),
                    text: 'Rata-rata 3 titik (deteksi shift/drift) · ',
                    action: 'cek reagen & suhu bila menjauhi Mean.',
                  },
                  {
                    name: 'Biru Solid (Mean Target)',
                    swatch: (
                      <span className="w-6 h-0.5 bg-[#1668e3] inline-block shrink-0 rounded-full" />
                    ),
                    text: 'Nilai acuan rata-rata · ',
                    action: 'sebaran ideal seimbang di atas & bawah garis.',
                  },
                  {
                    name: 'Hijau Putus-putus (±1 SD)',
                    swatch: (
                      <span className="w-6 h-0 border-t-2 border-dashed border-emerald-500 inline-block shrink-0" />
                    ),
                    text: 'Zona normal (~68%) · ',
                    action: 'aman; cek bias bila 4 titik beruntun > ±1 SD (4-1s).',
                  },
                  {
                    name: 'Kuning Putus-putus (±2 SD)',
                    swatch: (
                      <span className="w-6 h-0 border-t-2 border-dashed border-amber-500 inline-block shrink-0" />
                    ),
                    text: 'Batas peringatan (1-2s) · ',
                    action: 'cek 2-2s / R-4s; bila tunggal, ulangi QC konfirmasi.',
                  },
                  {
                    name: 'Merah Putus-putus (±3 SD)',
                    swatch: (
                      <span className="w-6 h-0 border-t-2 border-dashed border-rose-600 inline-block shrink-0" />
                    ),
                    text: 'Batas penolakan (1-3s) · ',
                    action: 'tunda rilis hasil pasien, kalibrasi & uji QC ulang.',
                  },
                ].map((guide) => (
                  <div key={guide.name} className="px-3 py-2 space-y-0.5">
                    <div className="flex items-center gap-2">
                      {guide.swatch}
                      <p className="text-[11.5px] font-bold text-[var(--ink-primary)]">
                        {guide.name}
                      </p>
                    </div>
                    <p className="text-[11px] text-[var(--ink-secondary)] leading-snug pl-8">
                      {guide.text}
                      <span className="font-semibold text-[var(--accent)]">Tindakan: </span>
                      <span className="text-[var(--ink-primary)]">{guide.action}</span>
                    </p>
                  </div>
                ))}
              </div>
            </aside>
          </div>

          {/* Detail Table Synced with Chart */}
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface)] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h2 className="text-sm font-bold text-[var(--ink-primary)]">
                Rincian Nilai Kontrol Harian
              </h2>
              <div className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)] p-0.5 text-[11px] font-semibold">
                <Filter className="w-3 h-3 text-[var(--ink-muted)] ml-1.5 mr-0.5" />
                {[
                  { id: 'all' as StatusFilter, label: `Semua (${metrics.rows.length})` },
                  {
                    id: 'flagged' as StatusFilter,
                    label: `Peringatan/Tolak (${metrics.warnCount + metrics.rejectCount})`,
                  },
                  { id: 'ok' as StatusFilter, label: `Terkendali (${metrics.okCount})` },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStatusFilter(f.id)}
                    className={`px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${
                      statusFilter === f.id
                        ? 'bg-[var(--surface)] text-[var(--ink-primary)] shadow-xs'
                        : 'text-[var(--ink-muted)]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto max-h-[360px] overflow-y-auto">
              <table className="w-full border-collapse text-xs">
                <thead className="sticky top-0 bg-[var(--surface)] z-10">
                  <tr className="border-b border-[var(--border-hairline)] text-[var(--ink-muted)]">
                    <th className="py-2 px-2 text-left font-semibold">#</th>
                    <th className="py-2 px-2 text-left font-semibold">Tanggal / Hari</th>
                    <th className="py-2 px-2 text-right font-semibold">Nilai QC</th>
                    <th className="py-2 px-2 text-right font-semibold">Z-Score</th>
                    <th className="py-2 px-2 text-left font-semibold">Evaluasi Westgard</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRows.map((r) => {
                    const isSel = selectedPointIdx === r.i;
                    return (
                      <tr
                        key={`${r.d}-${r.i}`}
                        ref={(el) => {
                          rowRefs.current[r.i] = el;
                        }}
                        onClick={() => setSelectedPointIdx(isSel ? null : r.i)}
                        className={`border-b border-[var(--border-hairline)] last:border-b-0 cursor-pointer transition-colors ${
                          isSel
                            ? 'bg-[var(--accent-soft)]'
                            : 'hover:bg-[var(--surface-muted)]/60'
                        }`}
                      >
                        <td className="py-2 px-2 font-mono-num text-[var(--ink-muted)]">
                          {r.i + 1}
                        </td>
                        <td className="py-2 px-2 font-medium text-[var(--ink-primary)]">
                          {r.d}
                        </td>
                        <td className="py-2 px-2 text-right font-mono-num font-bold text-[var(--ink-primary)]">
                          {fmtID(r.v, metrics.digits)}
                        </td>
                        <td className="py-2 px-2 text-right font-mono-num">
                          {r.z >= 0 ? '+' : ''}
                          {fmtID(r.z, 2)} SD
                        </td>
                        <td
                          className={`py-2 px-2 font-semibold ${
                            r.wg.level === 'reject'
                              ? 'text-rose-600'
                              : r.wg.level === 'warn'
                              ? 'text-amber-600'
                              : 'text-emerald-600'
                          }`}
                        >
                          {r.wg.rules.length > 1 ? r.wg.rules.join(' · ') : r.wg.tag} — {r.wg.desc}
                        </td>
                      </tr>
                    );
                  })}
                  {filteredRows.length === 0 && (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-8 text-center text-xs text-[var(--ink-muted)]"
                      >
                        Tidak ada titik kontrol pada kategori filter ini.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Ringkasan Semua Parameter & Periode */}
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface)] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h2 className="text-sm font-bold text-[var(--ink-primary)]">
                  Ringkasan Semua Parameter &amp; Kode / Lot QC{' '}
                  {activeYear === 'all' ? '(Semua Tahun)' : `(Tahun ${activeYear})`} ·{' '}
                  {summaryRows.length}
                </h2>
                <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                  Klik salah satu baris untuk memuat grafik Levey-Jennings parameter &amp; kode tersebut
                </p>
              </div>
              <div className="inline-flex rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)] p-0.5 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setSummaryScope('group')}
                  className={`px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${
                    summaryScope === 'group'
                      ? 'bg-[var(--surface)] text-[var(--ink-primary)] shadow-xs'
                      : 'text-[var(--ink-muted)]'
                  }`}
                >
                  {group === 'hematologi' ? 'Hematologi Saja' : 'Kimia Klinik Saja'}
                </button>
                <button
                  type="button"
                  onClick={() => setSummaryScope('all')}
                  className={`px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${
                    summaryScope === 'all'
                      ? 'bg-[var(--surface)] text-[var(--ink-primary)] shadow-xs'
                      : 'text-[var(--ink-muted)]'
                  }`}
                >
                  Semua Kelompok
                </button>
              </div>
            </div>

            <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
              <table className="w-full border-collapse text-xs">
                <thead className="sticky top-0 bg-[var(--surface)] z-10">
                  <tr className="border-b border-[var(--border-hairline)] text-[var(--ink-muted)]">
                    <th className="py-2 px-2 text-left font-semibold">Kelompok</th>
                    <th className="py-2 px-2 text-left font-semibold">Parameter</th>
                    <th className="py-2 px-2 text-left font-semibold">Tahun</th>
                    <th className="py-2 px-2 text-left font-semibold">Kode / Lot</th>
                    <th className="py-2 px-2 text-right font-semibold">Data</th>
                    <th className="py-2 px-2 text-right font-semibold">Mean</th>
                    <th className="py-2 px-2 text-right font-semibold">SD</th>
                    <th className="py-2 px-2 text-right font-semibold">CV (%)</th>
                    <th className="py-2 px-2 text-left font-semibold">Status Westgard</th>
                  </tr>
                </thead>
                <tbody>
                  {summaryRows.map((row, idx) => {
                    const rowYear = getBlockYear(row.block);
                    const isCurrent =
                      row.block.group === activeBlock.group &&
                      row.block.param === activeBlock.param &&
                      row.block.label === activeBlock.label;

                    return (
                      <tr
                        key={`${row.block.group}-${row.block.param}-${row.block.label}-${idx}`}
                        onClick={() => {
                          setGroup(row.block.group);
                          if (rowYear && activeYear !== 'all') {
                            setSelectedYear(rowYear);
                          }
                          setSelectedParam(row.block.param);
                          setSelectedBlockLabel(row.block.label);
                          setSelectedPointIdx(null);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className={`border-b border-[var(--border-hairline)] last:border-b-0 cursor-pointer transition-colors ${
                          isCurrent
                            ? 'bg-[var(--accent-soft)]/55'
                            : 'hover:bg-[var(--surface-muted)]/60'
                        }`}
                      >
                        <td className="py-2 px-2 text-[var(--ink-muted)] whitespace-nowrap">
                          {row.block.group === 'hematologi' ? 'Hematologi' : 'Kimia Klinik'}
                        </td>
                        <td className="py-2 px-2 font-bold text-[var(--ink-primary)]">
                          {row.block.param}
                        </td>
                        <td className="py-2 px-2 font-mono-num text-[var(--ink-muted)] whitespace-nowrap">
                          {rowYear || '—'}
                        </td>
                        <td className="py-2 px-2 text-[var(--ink-secondary)]">
                          {getBlockCodeDisplay(row.block, false)}
                        </td>
                        <td className="py-2 px-2 text-right font-mono-num text-[var(--ink-secondary)]">
                          {row.block.pts.length}
                        </td>
                        <td className="py-2 px-2 text-right font-mono-num font-semibold text-[var(--ink-primary)]">
                          {fmtID(row.block.mean, row.digits)}
                        </td>
                        <td className="py-2 px-2 text-right font-mono-num text-[var(--ink-secondary)]">
                          {fmtID(row.sd, 2)}
                        </td>
                        <td className="py-2 px-2 text-right font-mono-num font-bold text-[var(--accent)]">
                          {fmtID(row.cv, 2)}%
                        </td>
                        <td className="py-2 px-2 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold ${
                              row.status === 'Tolak'
                                ? 'bg-rose-500/12 text-rose-600'
                                : row.status === 'Peringatan'
                                ? 'bg-amber-500/12 text-amber-700 dark:text-amber-400'
                                : 'bg-emerald-500/12 text-emerald-600'
                            }`}
                          >
                            {row.status === 'Tolak'
                              ? `Tolak (${row.rejectCount})`
                              : row.status === 'Peringatan'
                              ? `Peringatan (${row.warnCount})`
                              : 'Terkendali'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  ExternalLink,
  FlaskConical,
  Search,
  Sparkles,
  TestTube2,
  X,
} from 'lucide-react';
import {
  AnnualReportData,
  PortalLink,
  QcBlock,
  ReagentMonth,
  ViewId,
} from '../types/lab';
import { getReagentStatus, PUSKESMAS_SOCIALS } from '../data/labData';

interface SearchResultItem {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  kind: 'view' | 'reagent' | 'exam' | 'qc' | 'link';
  view?: ViewId;
  href?: string;
  keywords: string;
}

interface GlobalQuickSearchProps {
  staffMode: boolean;
  annual: AnnualReportData;
  stokMonths: ReagentMonth[];
  qcBlocks: QcBlock[];
  portalLinks: PortalLink[];
  onNavigate: (view: ViewId) => void;
  onNotify: (msg: string) => void;
}

const MENU_ENTRIES: Array<{
  view: ViewId;
  title: string;
  subtitle: string;
  keywords: string;
  staffOnly?: boolean;
}> = [
  {
    view: 'home',
    title: 'Beranda Utama',
    subtitle: 'Ringkasan KPI, pengumuman, dan navigasi cepat',
    keywords: 'beranda home dashboard awal kpi pengumuman',
  },
  {
    view: 'ringkasan',
    title: 'Ringkasan Laporan & Analitik',
    subtitle: 'Data tahunan, harian 2026, dan rekap bulanan 2026',
    keywords: 'ringkasan laporan tahunan bulanan harian 2026 rata-rata kunjungan',
  },
  {
    view: 'stok',
    title: 'Stok Reagensia & BMHP',
    subtitle: 'Kecukupan stok, perkiraan habis, kedaluwarsa & ekspor Excel',
    keywords: 'stok reagen bmhp order habis kritis aman kecukupan kedaluwarsa excel',
  },
  {
    view: 'mutu',
    title: 'Indikator Mutu Laboratorium',
    subtitle: 'Capaian waktu tunggu pelayanan & target mutu',
    keywords: 'mutu indikator tat waktu tunggu target pelayanan',
  },
  {
    view: 'kelurahan',
    title: 'Tren Kunjungan per Kelurahan',
    subtitle: 'Sebaran pasien lintas kelurahan wilayah Sanga-Sanga',
    keywords: 'kelurahan wilayah sebaran peta tren pasien sanga-sanga',
  },
  {
    view: 'sdqc',
    title: 'Standar Deviasi QC (Levey-Jennings)',
    subtitle: 'Grafik kontrol hematologi, kimia klinik & Westgard',
    keywords: 'qc levey jennings westgard standar deviasi sd cv hematologi kimia klinik',
  },
  {
    view: 'tasks',
    title: 'Tasks & Jadwal Laboratorium',
    subtitle: 'Daftar tugas harian & jadwal kalibrasi (Mode Petugas)',
    keywords: 'tasks tugas jadwal kalibrasi checklist petugas',
    staffOnly: true,
  },
  {
    view: 'links',
    title: 'Portal & Tautan Laboratorium',
    subtitle: 'Direktori tautan Kemenkes, spreadsheet, stok, pegawai & medsos',
    keywords: 'portal tautan link kemenkes sitb siha sihepi epuskesmas logbook praktis sdmk',
  },
  {
    view: 'pengaturan',
    title: 'Pengaturan & Sumber Google Sheets',
    subtitle: 'Kelola link spreadsheet, tema, keamanan & cadangan JSON',
    keywords: 'pengaturan settings sumber google sheets password tema backup json',
  },
  {
    view: 'panduan',
    title: 'Panduan & FAQ Portal',
    subtitle: 'Petunjuk penggunaan fitur dan grafik interaktif',
    keywords: 'panduan faq bantuan petunjuk cara pakai',
  },
  {
    view: 'tentang',
    title: 'Tentang Laboratorium & Medsos',
    subtitle: 'Profil Puskesmas, jam layanan & media sosial resmi',
    keywords: 'tentang profil jam layanan media sosial andi budiman',
  },
];

export function GlobalQuickSearch({
  staffMode,
  annual,
  stokMonths,
  qcBlocks,
  portalLinks,
  onNavigate,
  onNotify,
}: GlobalQuickSearchProps) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const searchIndex = useMemo<SearchResultItem[]>(() => {
    const items: SearchResultItem[] = [];

    MENU_ENTRIES.forEach((m) => {
      if (m.staffOnly && !staffMode) return;
      items.push({
        id: `view-${m.view}`,
        title: m.title,
        subtitle: m.subtitle,
        badge: 'Menu',
        kind: 'view',
        view: m.view,
        keywords: `${m.title} ${m.subtitle} ${m.keywords}`.toLowerCase(),
      });
    });

    const latestStok = stokMonths[stokMonths.length - 1];
    (latestStok?.items || []).forEach((it) => {
      const st = getReagentStatus(it);
      items.push({
        id: `reagent-${it.n}`,
        title: it.n,
        subtitle: `Stok akhir: ${it.e} ${it.sa || ''} · Status: ${st}${it.s ? ` · ${it.s}` : ''}`,
        badge: 'Reagen',
        kind: 'reagent',
        view: 'stok',
        keywords: `${it.n} ${it.kd || ''} ${it.s || ''} ${st} reagen stok`.toLowerCase(),
      });
    });

    annual.exams.forEach(([name]) => {
      items.push({
        id: `exam-${name}`,
        title: name,
        subtitle: 'Lihat tren pemeriksaan pada Ringkasan Laporan',
        badge: 'Pemeriksaan',
        kind: 'exam',
        view: 'ringkasan',
        keywords: `${name} pemeriksaan laporan tahunan bulanan`.toLowerCase(),
      });
    });

    const seenQc = new Set<string>();
    qcBlocks.forEach((b) => {
      const key = `${b.group}-${b.param}`;
      if (seenQc.has(key)) return;
      seenQc.add(key);
      items.push({
        id: `qc-${key}`,
        title: `QC ${b.param}`,
        subtitle: `${b.group === 'hematologi' ? 'Hematologi' : 'Kimia Klinik'} · Mean ${b.mean}`,
        badge: 'QC',
        kind: 'qc',
        view: 'sdqc',
        keywords: `qc ${b.param} ${b.group} ${b.label} westgard levey jennings`.toLowerCase(),
      });
    });

    PUSKESMAS_SOCIALS.forEach((s) => {
      items.push({
        id: `social-${s.id}`,
        title: `${s.name} Puskesmas Sanga-Sanga`,
        subtitle: s.handle,
        badge: 'Medsos',
        kind: 'link',
        href: s.href,
        keywords: `${s.name} ${s.handle} media sosial medsos puskesmas`.toLowerCase(),
      });
    });

    portalLinks.forEach((lnk) => {
      if (/instagram|youtube|facebook/i.test(lnk.href)) return;
      items.push({
        id: `link-${lnk.title}-${lnk.href}`,
        title: lnk.title,
        subtitle: lnk.subtitle,
        badge: 'Tautan',
        kind: 'link',
        href: lnk.href,
        keywords: `${lnk.title} ${lnk.subtitle} ${lnk.category} tautan link`.toLowerCase(),
      });
    });

    return items;
  }, [staffMode, stokMonths, annual.exams, qcBlocks, portalLinks]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return searchIndex.filter((it) => it.kind === 'view').slice(0, 7);
    }
    const tokens = q.split(/\s+/).filter(Boolean);
    return searchIndex
      .filter((it) => tokens.every((tk) => it.keywords.includes(tk)))
      .sort((a, b) => {
        const aStart = a.title.toLowerCase().startsWith(q) ? 0 : 1;
        const bStart = b.title.toLowerCase().startsWith(q) ? 0 : 1;
        if (aStart !== bStart) return aStart - bStart;
        const rank = { view: 0, reagent: 1, exam: 2, qc: 3, link: 4 };
        return rank[a.kind] - rank[b.kind];
      })
      .slice(0, 10);
  }, [query, searchIndex]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const activateItem = (item: SearchResultItem) => {
    setOpen(false);
    setQuery('');
    if (item.kind === 'link' && item.href) {
      const a = document.createElement('a');
      a.href = item.href;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
      return;
    }
    if (item.view) {
      onNavigate(item.view);
      if (item.kind !== 'view') {
        onNotify(`Menampilkan ${item.title}.`);
      }
    }
  };

  const renderIcon = (kind: SearchResultItem['kind']) => {
    if (kind === 'reagent') return <FlaskConical className="w-3.5 h-3.5 text-amber-600 shrink-0" />;
    if (kind === 'exam') return <BarChart3 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />;
    if (kind === 'qc') return <TestTube2 className="w-3.5 h-3.5 text-violet-600 shrink-0" />;
    if (kind === 'link') return <ExternalLink className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />;
    return <Sparkles className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />;
  };

  return (
    <div ref={containerRef} className="relative flex-1 min-w-[200px] max-w-md">
      <div className="relative flex items-center">
        <Search className="w-3.5 h-3.5 text-[var(--ink-muted)] absolute left-3 pointer-events-none" />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-label="Pencarian cepat aplikasi"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (!open && (e.key === 'ArrowDown' || e.key === 'Enter')) {
              setOpen(true);
              return;
            }
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActiveIdx((i) => Math.min(results.length - 1, i + 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActiveIdx((i) => Math.max(0, i - 1));
            } else if (e.key === 'Enter' && results[activeIdx]) {
              e.preventDefault();
              activateItem(results[activeIdx]);
            } else if (e.key === 'Escape') {
              setOpen(false);
              inputRef.current?.blur();
            }
          }}
          placeholder="Cari cepat menu, reagen, pemeriksaan, QC..."
          className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)] pl-8.5 pr-16 py-1.5 text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] focus:bg-[var(--surface)] transition-colors"
        />
        {query ? (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              inputRef.current?.focus();
            }}
            aria-label="Bersihkan pencarian cepat"
            className="absolute right-2.5 p-0.5 rounded-md text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        ) : (
          <kbd className="hidden xl:inline-flex items-center px-1.5 py-0.5 rounded border border-[var(--border-hairline)] bg-[var(--surface)] text-[10px] font-mono-num text-[var(--ink-muted)] absolute right-2 pointer-events-none">
            Ctrl K
          </kbd>
        )}
      </div>

      {open && (
        <div className="absolute left-0 right-0 top-full mt-1.5 z-50 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-solid)] shadow-2xl overflow-hidden">
          <div className="px-3 py-2 border-b border-[var(--border-hairline)] flex items-center justify-between text-[10.5px] font-semibold text-[var(--ink-muted)]">
            <span>{query.trim() ? `Hasil Pencarian (${results.length})` : 'Navigasi Cepat Menu'}</span>
            <span>Enter untuk buka · Esc tutup</span>
          </div>
          {results.length > 0 ? (
            <div className="max-h-72 overflow-y-auto divide-y divide-[var(--border-hairline)]/60">
              {results.map((item, idx) => {
                const isActive = idx === activeIdx;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onMouseEnter={() => setActiveIdx(idx)}
                    onClick={() => activateItem(item)}
                    className={`w-full text-left px-3 py-2.5 flex items-center justify-between gap-2.5 transition-colors cursor-pointer ${
                      isActive ? 'bg-[var(--accent-soft)]/60' : 'hover:bg-[var(--surface-muted)]/60'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {renderIcon(item.kind)}
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[var(--ink-primary)] truncate">
                          {item.title}
                        </p>
                        <p className="text-[11px] text-[var(--ink-muted)] truncate">
                          {item.subtitle}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="px-2 py-0.5 rounded-md bg-[var(--surface-muted)] text-[10px] font-semibold text-[var(--ink-secondary)]">
                        {item.badge}
                      </span>
                      <ArrowRight className="w-3 h-3 text-[var(--ink-muted)]" />
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="px-4 py-6 text-center text-xs text-[var(--ink-muted)]">
              Tidak ditemukan hasil untuk &ldquo;{query}&rdquo;.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

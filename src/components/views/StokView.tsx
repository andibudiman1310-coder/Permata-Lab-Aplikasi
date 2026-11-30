import { Fragment, useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import * as XLSX from 'xlsx';
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  Package,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { ReagentItem, ReagentMonth } from '../../types/lab';
import {
  fmtID,
  getReagentCatIdx,
  getReagentStatus,
  MONTHS_FULL,
  REAGENT_CATS,
  STOK_SHEET_URL,
} from '../../data/labData';
import { AnimatedNumber } from '../charts/AnimatedNumber';
import { InteractiveDonutChart } from '../charts/InteractiveDonutChart';
import { HorizontalRankChart } from '../charts/HorizontalRankChart';
import { ComboTrendChart } from '../charts/ComboTrendChart';

interface StokViewProps {
  months: ReagentMonth[];
  live: boolean;
  onNotify: (msg: string) => void;
}

function parseExpiredDays(exStr: string): number | null {
  const m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/.exec((exStr || '').trim());
  if (!m) return null;
  const d = new Date(+m[3], +m[2] - 1, +m[1]);
  if (isNaN(d.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((d.getTime() - today.getTime()) / 86400000);
}

function isExpiredAndOutOfStock(it: ReagentItem, days: number | null): boolean {
  if (it.e > 0) return false;
  if (days !== null) return days < 0;
  return /KEDALUWARSA/i.test(it.w);
}

function estimateBaseDate(month: ReagentMonth | undefined): Date {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (!month) return today;
  const mIdx = MONTHS_FULL.findIndex(
    (m) => m.toLowerCase() === String(month.name || '').trim().toLowerCase()
  );
  if (mIdx < 0 || !month.yr) return today;
  const monthEnd = new Date(month.yr, mIdx + 1, 0);
  monthEnd.setHours(0, 0, 0, 0);
  return monthEnd > today ? today : monthEnd;
}

export function StokView({ months, live, onNotify }: StokViewProps) {
  const [monthIdx, setMonthIdx] = useState(Math.max(0, months.length - 1));
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Aman' | 'Kritis' | 'Order' | 'Habis'>('ALL');
  const [catFilter, setCatFilter] = useState<string>('ALL');
  const [sourceFilter, setSourceFilter] = useState<string>('ALL');
  const [expandedRow, setExpandedRow] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [adeqSearch, setAdeqSearch] = useState('');
  const [adeqFilter, setAdeqFilter] = useState<
    'ALL' | 'Kritis' | 'Waspada' | 'Aman' | 'Tanpa Pemakaian'
  >('ALL');
  const [adeqCatFilter, setAdeqCatFilter] = useState<string>('ALL');
  const [adeqPage, setAdeqPage] = useState(1);
  const [adeqPageSize, setAdeqPageSize] = useState(8);
  const [showAllExp, setShowAllExp] = useState(false);
  const [showAllUsage, setShowAllUsage] = useState(false);
  const [copyMode, setCopyMode] = useState<'both' | 'Habis' | 'Order'>('both');
  const [copiedOrderText, setCopiedOrderText] = useState(false);
  const [selectedReagent, setSelectedReagent] = useState<string>(
    months[months.length - 1]?.items[0]?.n || ''
  );

  useEffect(() => {
    setMonthIdx(Math.max(0, months.length - 1));
    if (months[months.length - 1]?.items[0]?.n) {
      setSelectedReagent((prev) => prev || months[months.length - 1].items[0].n);
    }
  }, [months]);

  const safeIdx = Math.min(monthIdx, Math.max(0, months.length - 1));
  const activeMonth = months[safeIdx] || months[0];
  const prevMonth = safeIdx > 0 ? months[safeIdx - 1] : undefined;

  const uniqueSources = useMemo(() => {
    const set = new Set<string>();
    (activeMonth?.items || []).forEach((it) => {
      const s = (it.s || '').trim();
      if (s) set.add(s);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [activeMonth]);

  const stats = useMemo(() => {
    const items = activeMonth?.items || [];
    let aman = 0;
    let order = 0;
    let habis = 0;
    const catCount = Array(REAGENT_CATS.length).fill(0);
    const expiredAlready: { item: ReagentItem; days: number | null }[] = [];
    const expiringSoon: { item: ReagentItem; days: number | null }[] = [];
    const orderList: ReagentItem[] = [];

    items.forEach((it) => {
      const st = getReagentStatus(it);
      if (st === 'Aman') aman++;
      else if (st === 'Order') {
        order++;
        orderList.push(it);
      } else if (st === 'Habis') {
        habis++;
        orderList.push(it);
      }
      catCount[getReagentCatIdx(it)]++;

      if (it.e > 0) {
        const days = parseExpiredDays(it.ex);
        const wUpper = String(it.w || '').toUpperCase();
        if (days !== null) {
          if (days < 0) expiredAlready.push({ item: it, days });
          else if (days <= 90) expiringSoon.push({ item: it, days });
        } else if (/SEGERA|AKAN|HAMPIR/.test(wUpper)) {
          expiringSoon.push({ item: it, days: null });
        } else if (/KEDALUWARSA|EXPIRED|\bEXP\b|SUDAH|LEWAT/.test(wUpper)) {
          expiredAlready.push({ item: it, days: null });
        }
      }
    });

    expiredAlready.sort((a, b) => (a.days ?? -9999) - (b.days ?? -9999));
    expiringSoon.sort((a, b) => (a.days ?? 9999) - (b.days ?? 9999));

    return {
      total: items.length,
      aman,
      order,
      habis,
      catCount,
      expiredAlready,
      expiringSoon,
      expTotal: expiredAlready.length + expiringSoon.length,
      orderList,
    };
  }, [activeMonth]);

  const monthlyUsageSummary = useMemo(() => {
    const items = activeMonth?.items || [];
    let totalKeluar = 0;
    let totalMasuk = 0;
    const usedItems: ReagentItem[] = [];
    items.forEach((it) => {
      totalKeluar += it.o;
      totalMasuk += it.i;
      if (it.o > 0) usedItems.push(it);
    });
    usedItems.sort((a, b) => b.o - a.o);

    let prevKeluar = 0;
    if (prevMonth) {
      prevMonth.items.forEach((it) => {
        prevKeluar += it.o;
      });
    }
    const deltaPct =
      prevMonth && prevKeluar > 0
        ? Math.round(((totalKeluar - prevKeluar) / prevKeluar) * 100)
        : null;

    return {
      totalKeluar,
      totalMasuk,
      usedCount: usedItems.length,
      usedItems,
      maxUsed: usedItems[0]?.o || 1,
      prevName: prevMonth?.name || null,
      deltaPct,
    };
  }, [activeMonth, prevMonth]);

  const filteredItems = useMemo(() => {
    const items = activeMonth?.items || [];
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      const st = getReagentStatus(it);
      if (statusFilter === 'Kritis') {
        if (st !== 'Order' && st !== 'Habis') return false;
      } else if (statusFilter !== 'ALL' && st !== statusFilter) {
        return false;
      }
      const catName = REAGENT_CATS[getReagentCatIdx(it)];
      if (catFilter !== 'ALL' && catName !== catFilter) return false;
      if (sourceFilter !== 'ALL' && (it.s || '').trim() !== sourceFilter) return false;
      const statusText = st === 'Aman' ? 'aman' : `${st} kritis`;
      if (q && !`${it.n} ${it.kd} ${it.s} ${catName} ${statusText}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [activeMonth, search, statusFilter, catFilter, sourceFilter]);

  useEffect(() => {
    setPage(1);
    setExpandedRow(null);
  }, [safeIdx, search, statusFilter, catFilter, sourceFilter, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedItems = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredItems.slice(start, start + pageSize);
  }, [filteredItems, safePage, pageSize]);

  const pageNumbers = useMemo(() => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const nums: (number | 'ellipsis')[] = [1];
    if (safePage > 3) nums.push('ellipsis');
    const start = Math.max(2, safePage - 1);
    const end = Math.min(totalPages - 1, safePage + 1);
    for (let p = start; p <= end; p++) nums.push(p);
    if (safePage < totalPages - 2) nums.push('ellipsis');
    nums.push(totalPages);
    return nums;
  }, [totalPages, safePage]);

  // Usage trend across months for selected reagent
  const reagentTrend = useMemo(() => {
    const name = selectedReagent || activeMonth?.items[0]?.n || '';
    const labels = months.map((m) => m.name);
    const outVals = months.map((m) => m.items.find((it) => it.n === name)?.o ?? 0);
    const endVals = months.map((m) => m.items.find((it) => it.n === name)?.e ?? 0);
    return { name, labels, outVals, endVals };
  }, [months, selectedReagent, activeMonth]);

  // Dashboard Kecukupan Stok per Reagensia (basis 3 bulan terakhir pada periode terpilih)
  const adequacyData = useMemo(() => {
    const items = activeMonth?.items || [];
    const windowMonths = months.slice(Math.max(0, safeIdx - 2), safeIdx + 1);
    const windowCount = Math.max(1, windowMonths.length);
    const windowLabel =
      windowMonths.length > 1
        ? `${windowMonths[0].name} – ${windowMonths[windowMonths.length - 1].name}`
        : windowMonths[0]?.name || '–';
    const baseDate = estimateBaseDate(activeMonth);

    const rows = items.map((it) => {
      const monthlyUsages = windowMonths.map((wm) => {
        const match = wm.items.find(
          (x) => x.n === it.n || (it.kd && x.kd && x.kd === it.kd)
        );
        return { name: wm.name, out: match?.o ?? 0 };
      });
      const sumWindowOut = monthlyUsages.reduce((s, x) => s + x.out, 0);
      const avg3 = sumWindowOut / windowCount;
      const usage3Months = windowCount === 3 ? sumWindowOut : Math.round(avg3 * 3 * 10) / 10;
      const kecukupanBln = avg3 > 0 ? it.e / avg3 : null;

      let status: 'Kritis' | 'Waspada' | 'Aman' | 'Tanpa Pemakaian';
      if (it.e <= 0 || (kecukupanBln !== null && kecukupanBln < 1)) {
        status = 'Kritis';
      } else if (kecukupanBln === null) {
        status = 'Tanpa Pemakaian';
      } else if (kecukupanBln < 3) {
        status = 'Waspada';
      } else {
        status = 'Aman';
      }

      const rawSaran = usage3Months - it.e;
      const saranOrder = avg3 > 0 && rawSaran > 0 ? Math.ceil(rawSaran) : 0;

      let estimatedDepletionLabel = '–';
      if (it.e <= 0) {
        estimatedDepletionLabel = 'Sudah habis';
      } else if (kecukupanBln !== null && avg3 > 0) {
        const estDate = new Date(
          baseDate.getTime() + kecukupanBln * 30.4375 * 86400000
        );
        estimatedDepletionLabel = estDate.toLocaleDateString('id-ID', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        });
      }

      return {
        item: it,
        cat: REAGENT_CATS[getReagentCatIdx(it)],
        monthlyUsages,
        usage3Months,
        avg3,
        kecukupanBln,
        status,
        saranOrder,
        estimatedDepletionLabel,
      };
    });

    // Urutkan: Kritis dahulu, lalu Waspada, Aman, Tanpa Pemakaian
    rows.sort((a, b) => {
      const rank = { Kritis: 0, Waspada: 1, Aman: 2, 'Tanpa Pemakaian': 3 };
      if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status];
      const ka = a.kecukupanBln ?? 9999;
      const kb = b.kecukupanBln ?? 9999;
      if (ka !== kb) return ka - kb;
      return b.saranOrder - a.saranOrder;
    });

    const kritisCount = rows.filter((r) => r.status === 'Kritis').length;
    const waspadaCount = rows.filter((r) => r.status === 'Waspada').length;
    const amanCount = rows.filter((r) => r.status === 'Aman').length;
    const tanpaPakaiCount = rows.filter((r) => r.status === 'Tanpa Pemakaian').length;
    const orderNeededCount = rows.filter((r) => r.saranOrder > 0).length;

    return {
      rows,
      windowCount,
      windowLabel,
      kritisCount,
      waspadaCount,
      amanCount,
      tanpaPakaiCount,
      orderNeededCount,
    };
  }, [activeMonth, months, safeIdx]);

  const filteredAdequacyRows = useMemo(() => {
    const q = adeqSearch.trim().toLowerCase();
    return adequacyData.rows.filter((r) => {
      if (statusFilter !== 'ALL') {
        const st = getReagentStatus(r.item);
        if (statusFilter === 'Kritis') {
          if ((st !== 'Order' && st !== 'Habis') || r.status === 'Aman' || r.status === 'Tanpa Pemakaian') {
            return false;
          }
        } else if (statusFilter === 'Order') {
          if (st !== 'Order' || r.status === 'Aman' || r.status === 'Tanpa Pemakaian') {
            return false;
          }
        } else if (statusFilter === 'Aman') {
          if (st !== 'Aman' || r.status !== 'Aman') {
            return false;
          }
        } else if (st !== statusFilter) {
          return false;
        }
      }
      if (adeqFilter !== 'ALL' && r.status !== adeqFilter) return false;
      if (adeqCatFilter !== 'ALL' && r.cat !== adeqCatFilter) return false;
      if (sourceFilter !== 'ALL' && (r.item.s || '').trim() !== sourceFilter) return false;
      if (
        q &&
        !`${r.item.n} ${r.item.kd} ${r.item.s} ${r.cat} ${r.status}`.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [adequacyData.rows, statusFilter, adeqFilter, adeqCatFilter, sourceFilter, adeqSearch]);

  const handleQuickSearchChange = (val: string) => {
    setSearch(val);
    setAdeqSearch(val);
  };

  const handleQuickStatusChange = (val: 'ALL' | 'Kritis' | 'Aman' | 'Order' | 'Habis') => {
    setStatusFilter(val);
    setAdeqFilter('ALL');
  };

  const handleCategoryChange = (cat: string) => {
    setCatFilter(cat);
    setAdeqCatFilter(cat);
  };

  const resetAllFilters = () => {
    setSearch('');
    setAdeqSearch('');
    setStatusFilter('ALL');
    setAdeqFilter('ALL');
    setCatFilter('ALL');
    setAdeqCatFilter('ALL');
    setSourceFilter('ALL');
  };

  const hasAnyFilter =
    search.trim() !== '' ||
    adeqSearch.trim() !== '' ||
    statusFilter !== 'ALL' ||
    adeqFilter !== 'ALL' ||
    catFilter !== 'ALL' ||
    adeqCatFilter !== 'ALL' ||
    sourceFilter !== 'ALL';

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  useEffect(() => {
    setAdeqPage(1);
  }, [safeIdx, statusFilter, adeqFilter, adeqCatFilter, sourceFilter, adeqSearch, adeqPageSize]);

  const adeqTotalPages = Math.max(1, Math.ceil(filteredAdequacyRows.length / adeqPageSize));
  const adeqSafePage = Math.min(adeqPage, adeqTotalPages);
  const paginatedAdequacyRows = useMemo(() => {
    const start = (adeqSafePage - 1) * adeqPageSize;
    return filteredAdequacyRows.slice(start, start + adeqPageSize);
  }, [filteredAdequacyRows, adeqSafePage, adeqPageSize]);

  const exportAdequacyExcel = () => {
    if (!adequacyData.rows.length) {
      onNotify('Belum ada data kecukupan stok untuk diekspor.');
      return;
    }
    const periodLabel = `${activeMonth?.name || ''} ${activeMonth?.yr || ''}`.trim();
    const header = [
      'No',
      'Kode',
      'Nama Reagen / BMHP',
      'Kategori',
      'Sumber',
      'Stok Akhir',
      'Satuan',
      'Pemakaian 3 Bln',
      'Rata-rata / Bln',
      'Kecukupan (Bln)',
      'Perkiraan Habis',
      'Status Kecukupan',
      'Saran Order (3 Bln - Stok Akhir)',
    ];
    const dataRows = filteredAdequacyRows.map((r, idx) => [
      idx + 1,
      r.item.kd || '-',
      r.item.n,
      r.cat,
      r.item.s || '-',
      r.item.e,
      r.item.sa || '-',
      Math.round(r.usage3Months * 10) / 10,
      Math.round(r.avg3 * 10) / 10,
      r.kecukupanBln !== null ? Math.round(r.kecukupanBln * 100) / 100 : 'Tanpa Pemakaian',
      r.estimatedDepletionLabel,
      r.status,
      r.saranOrder,
    ]);
    const aoa = [
      ['DASHBOARD KECUKUPAN STOK & SARAN ORDER REAGENSIA'],
      [
        `UPTD Puskesmas Sanga-Sanga · Periode: ${periodLabel} · Basis: ${adequacyData.windowLabel}`,
      ],
      [],
      header,
      ...dataRows,
    ];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [
      { wch: 5 },
      { wch: 12 },
      { wch: 32 },
      { wch: 16 },
      { wch: 14 },
      { wch: 12 },
      { wch: 10 },
      { wch: 16 },
      { wch: 15 },
      { wch: 16 },
      { wch: 16 },
      { wch: 18 },
      { wch: 26 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Kecukupan Stok');
    const safePeriod = periodLabel.replace(/[^a-zA-Z0-9_-]+/g, '_') || 'Reagensia';
    XLSX.writeFile(wb, `Kecukupan_Stok_Reagensia_${safePeriod}.xlsx`);
    onNotify(
      `File Excel Kecukupan Stok (${filteredAdequacyRows.length} item) berhasil diunduh.`
    );
  };

  const copyReagentTextList = async (mode: 'both' | 'Habis' | 'Order') => {
    const items = activeMonth?.items || [];
    const per = `${activeMonth?.name || ''}${activeMonth?.yr ? ` ${activeMonth.yr}` : ''}`.trim();
    const formatLine = (it: ReagentItem, idx: number) => {
      const unit = it.sa ? ` ${it.sa}` : '';
      const kur =
        it.b != null && it.b > it.e ? ` (kurang ${it.b - it.e}${unit})` : '';
      return `${idx + 1}. ${it.n} - stok akhir ${it.e}${unit}${
        it.b != null ? `, buffer ${it.b}${unit}${kur}` : ''
      }`;
    };

    const hb = items.filter((it) => getReagentStatus(it) === 'Habis');
    const od = items.filter((it) => getReagentStatus(it) === 'Order');

    let text = '';
    let count = 0;
    if (mode === 'Habis') {
      count = hb.length;
      text = `Reagen HABIS - ${per}:\n${
        count ? hb.map(formatLine).join('\n') : 'Tidak ada reagen yang habis.'
      }`;
    } else if (mode === 'Order') {
      count = od.length;
      text = `Reagen PERLU ORDER - ${per}:\n${
        count ? od.map(formatLine).join('\n') : 'Tidak ada reagen yang perlu order.'
      }`;
    } else {
      count = hb.length + od.length;
      text =
        count > 0
          ? `Daftar Reagen HABIS & PERLU ORDER - ${per}:\n${
              hb.length ? `\nHABIS (${hb.length}):\n${hb.map(formatLine).join('\n')}\n` : ''
            }${od.length ? `\nPERLU ORDER (${od.length}):\n${od.map(formatLine).join('\n')}` : ''}`.trim()
          : `Daftar Reagen HABIS & PERLU ORDER - ${per}:\nSemua stok aman.`;
    }

    try {
      await navigator.clipboard.writeText(text);
      setCopiedOrderText(true);
      window.setTimeout(() => setCopiedOrderText(false), 2000);
      onNotify(`${count} daftar reagen berhasil disalin ke papan klip.`);
    } catch {
      onNotify('Tidak dapat menyalin otomatis ke clipboard browser.');
    }
  };

  const exportOrderExcel = () => {
    if (!stats.orderList.length) {
      onNotify('Semua stok reagensia dalam status aman.');
      return;
    }

    const periodLabel = `${activeMonth?.name || ''} ${activeMonth?.yr || ''}`.trim();
    const header = [
      'No',
      'Kode',
      'Nama Reagen / BMHP',
      'Kategori',
      'Sumber',
      'Stok Akhir',
      'Satuan',
      'Buffer Minimal',
      'Status',
      'Saran Order',
      'Tanggal Kedaluwarsa',
    ];

    const dataRows = stats.orderList.map((it, idx) => {
      const need = Math.max(1, (it.b || 2) * 2 - it.e);
      return [
        idx + 1,
        it.kd || '-',
        it.n,
        REAGENT_CATS[getReagentCatIdx(it)],
        it.s || '-',
        it.e,
        it.sa || '-',
        it.b ?? '-',
        getReagentStatus(it),
        need,
        it.ex || '-',
      ];
    });

    const aoa = [
      ['DAFTAR ORDER REAGENSIA & BMHP LABORATORIUM'],
      [`UPTD Puskesmas Sanga-Sanga · Periode: ${periodLabel}`],
      [],
      header,
      ...dataRows,
    ];

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [
      { wch: 5 },
      { wch: 12 },
      { wch: 32 },
      { wch: 16 },
      { wch: 12 },
      { wch: 12 },
      { wch: 10 },
      { wch: 14 },
      { wch: 10 },
      { wch: 13 },
      { wch: 18 },
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Daftar Order');
    const safePeriod = periodLabel.replace(/[^a-zA-Z0-9_-]+/g, '_') || 'Reagensia';
    XLSX.writeFile(wb, `Daftar_Order_Reagensia_${safePeriod}.xlsx`);

    // Also copy plain-text summary silently if clipboard permission is available
    const lines = stats.orderList.map((it, idx) => {
      const need = Math.max(1, (it.b || 2) * 2 - it.e);
      return `${idx + 1}. ${it.n} (${it.kd || '-'}) — Stok: ${it.e} ${it.sa}, Buffer: ${it.b ?? '-'}, Saran Order: ${need} ${it.sa}`;
    });
    const text = `DAFTAR ORDER REAGENSIA (${periodLabel}):\n${lines.join('\n')}`;
    navigator.clipboard?.writeText(text).catch(() => {});

    onNotify(`File Excel Daftar Order (${stats.orderList.length} item) berhasil diunduh.`);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[var(--ink-primary)]">
            Monitoring Stok Reagensia &amp; BMHP
          </h1>
          <p className="text-xs text-[var(--ink-muted)] mt-0.5">
            {live ? 'Terhubung Google Sheets Live' : 'Data Cadangan Tervalidasi'} · Klik kartu KPI untuk memfilter tabel
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface)] px-3 py-1.5 text-xs">
            <span className="text-[var(--ink-muted)]">Periode:</span>
            <select
              aria-label="Pilih Periode Bulan Stok Reagensia"
              value={safeIdx}
              onChange={(e) => setMonthIdx(Number(e.target.value))}
              className="font-semibold text-[var(--ink-primary)] bg-transparent focus:outline-none cursor-pointer"
            >
              {months.map((m, i) => (
                <option key={`${m.name}-${i}`} value={i}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={exportOrderExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--accent)] text-white text-xs font-semibold hover:opacity-90 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Ekspor Daftar Order Excel ({stats.orderList.length})</span>
          </button>

          <a
            href={STOK_SHEET_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface)] text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--surface-muted)]"
          >
            <span>Buka Sheet</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* 4 Interactive Status KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {[
          { key: 'ALL' as const, label: 'Total Reagen Aktif', val: stats.total, color: 'text-[var(--ink-primary)]', icon: Package },
          { key: 'Aman' as const, label: 'Status Aman', val: stats.aman, color: 'text-emerald-600', icon: CheckCircle2 },
          { key: 'Order' as const, label: 'Perlu Order (≤ Buffer)', val: stats.order, color: 'text-amber-600', icon: AlertTriangle },
          { key: 'Habis' as const, label: 'Stok Habis (0)', val: stats.habis, color: 'text-rose-600', icon: AlertTriangle },
        ].map((card) => {
          const Icon = card.icon;
          const active = statusFilter === card.key;
          return (
            <motion.button
              key={card.key}
              type="button"
              whileHover={{ y: -2 }}
              onClick={() =>
                handleQuickStatusChange(active && card.key !== 'ALL' ? 'ALL' : card.key)
              }
              className={`text-left rounded-2xl border p-4 transition-all cursor-pointer ${
                active
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]/45'
                  : 'border-[var(--border-hairline)] bg-[var(--surface)] hover:border-[var(--accent)]/40'
              }`}
            >
              <div className="flex items-center justify-between text-xs text-[var(--ink-muted)] font-medium">
                <span>{card.label}</span>
                <Icon className={`w-4 h-4 ${card.color}`} />
              </div>
              <div className={`text-2xl font-bold mt-1.5 ${card.color}`}>
                <AnimatedNumber value={card.val} />
              </div>
            </motion.button>
          );
        })}
      </div>

      {/* Quick Search & Status Filter Bar */}
      <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                aria-label="Cari reagen berdasarkan nama, kode, atau sumber"
                value={search}
                onChange={(e) => handleQuickSearchChange(e.target.value)}
                placeholder="Cari cepat nama reagen, kode, kategori, atau sumber..."
                className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)] pl-9 pr-8 py-2 text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => handleQuickSearchChange('')}
                  aria-label="Hapus kata kunci pencarian"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-md text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--surface)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)] px-3 py-2 text-xs">
              <span className="text-[var(--ink-muted)]">Status:</span>
              <select
                aria-label="Filter cepat status reagen kritis atau aman"
                value={statusFilter}
                onChange={(e) =>
                  handleQuickStatusChange(
                    e.target.value as 'ALL' | 'Kritis' | 'Aman' | 'Order' | 'Habis'
                  )
                }
                className="font-semibold text-[var(--ink-primary)] bg-transparent focus:outline-none cursor-pointer"
              >
                <option value="ALL">Semua Status</option>
                <option value="Kritis">Kritis (Order / Habis)</option>
                <option value="Aman">Aman</option>
                <option value="Order">Perlu Order (≤ Buffer)</option>
                <option value="Habis">Stok Habis (0)</option>
              </select>
            </div>

            <div className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)] px-3 py-2 text-xs">
              <span className="text-[var(--ink-muted)]">Sumber:</span>
              <select
                aria-label="Filter sumber reagen"
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value)}
                className="font-semibold text-[var(--ink-primary)] bg-transparent focus:outline-none cursor-pointer"
              >
                <option value="ALL">Semua Sumber</option>
                {uniqueSources.map((src) => (
                  <option key={src} value={src}>
                    {src}
                  </option>
                ))}
              </select>
            </div>

            {hasAnyFilter && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)] text-xs font-semibold text-[var(--accent)] hover:bg-[var(--accent-soft)] transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => scrollToSection('bagian-kecukupan')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)]/70 text-[var(--ink-secondary)] hover:text-[var(--accent)] hover:border-[var(--accent)]/40 transition-colors cursor-pointer"
            >
              <span>
                Kecukupan: <strong className="font-mono-num text-[var(--ink-primary)]">{filteredAdequacyRows.length}</strong>
              </span>
              <ArrowDown className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('bagian-daftar-reagensia')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)]/70 text-[var(--ink-secondary)] hover:text-[var(--accent)] hover:border-[var(--accent)]/40 transition-colors cursor-pointer"
            >
              <span>
                Daftar Stok: <strong className="font-mono-num text-[var(--ink-primary)]">{filteredItems.length}</strong>
              </span>
              <ArrowDown className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>

      {/* Split Expired Alert Banner: Sudah Kedaluwarsa vs Segera Kedaluwarsa */}
      {stats.expTotal > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {stats.expiredAlready.length > 0 && (
            <div className="rounded-2xl border border-rose-500/35 bg-rose-500/8 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-rose-700 dark:text-rose-400">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>
                    Sudah Kedaluwarsa ({stats.expiredAlready.length} item berstok)
                  </span>
                </div>
                {stats.expiredAlready.length > 6 && (
                  <button
                    type="button"
                    onClick={() => setShowAllExp((v) => !v)}
                    className="text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:underline cursor-pointer"
                  >
                    {showAllExp
                      ? 'Ringkas'
                      : `Lihat Semua (${stats.expiredAlready.length})`}
                  </button>
                )}
              </div>
              <div className="space-y-1.5">
                {(showAllExp
                  ? stats.expiredAlready
                  : stats.expiredAlready.slice(0, 6)
                ).map(({ item, days }) => (
                  <div
                    key={`exp-${item.n}`}
                    className="flex items-center justify-between gap-2 rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)] px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[var(--ink-primary)] truncate">
                        {item.n}
                      </p>
                      <p className="text-[10.5px] text-[var(--ink-muted)]">
                        Stok: {fmtID(item.e)} {item.sa}
                        {item.s ? ` · ${item.s}` : ''}
                      </p>
                    </div>
                    <span className="font-mono-num shrink-0 font-bold text-rose-600 dark:text-rose-400 text-[11px]">
                      {item.ex || '–'}
                      {days !== null && ` (Lewat ${Math.abs(days)}h)`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {stats.expiringSoon.length > 0 && (
            <div
              className={`rounded-2xl border border-amber-500/35 bg-amber-500/8 p-4 space-y-2.5 ${
                stats.expiredAlready.length === 0 ? 'lg:col-span-2' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-700 dark:text-amber-400">
                  <CalendarClock className="w-4 h-4 shrink-0" />
                  <span>
                    Segera Kedaluwarsa ≤ 90 Hari ({stats.expiringSoon.length} item)
                  </span>
                </div>
                {stats.expiringSoon.length > 6 && (
                  <button
                    type="button"
                    onClick={() => setShowAllExp((v) => !v)}
                    className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 hover:underline cursor-pointer"
                  >
                    {showAllExp
                      ? 'Ringkas'
                      : `Lihat Semua (${stats.expiringSoon.length})`}
                  </button>
                )}
              </div>
              <div
                className={`grid gap-1.5 ${
                  stats.expiredAlready.length === 0
                    ? 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3'
                    : 'grid-cols-1'
                }`}
              >
                {(showAllExp
                  ? stats.expiringSoon
                  : stats.expiringSoon.slice(0, 6)
                ).map(({ item, days }) => (
                  <div
                    key={`soon-${item.n}`}
                    className="flex items-center justify-between gap-2 rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)] px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[var(--ink-primary)] truncate">
                        {item.n}
                      </p>
                      <p className="text-[10.5px] text-[var(--ink-muted)]">
                        Stok: {fmtID(item.e)} {item.sa}
                        {item.s ? ` · ${item.s}` : ''}
                      </p>
                    </div>
                    <span className="font-mono-num shrink-0 font-bold text-amber-700 dark:text-amber-400 text-[11px]">
                      {item.ex || '–'}
                      {days !== null &&
                        (days === 0 ? ' (Hari ini)' : ` (${days}h lagi)`)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface)] p-5">
          <h2 className="text-sm font-bold text-[var(--ink-primary)] mb-3">
            Komposisi Status Stok
          </h2>
          <InteractiveDonutChart
            slices={[
              { label: 'Aman', value: stats.aman, color: '#10b981' },
              { label: 'Order', value: stats.order, color: '#f59e0b' },
              { label: 'Habis', value: stats.habis, color: '#e11d48' },
            ]}
            centerLabel={activeMonth?.name}
            size={185}
            selectedLabel={statusFilter === 'ALL' || statusFilter === 'Kritis' ? null : statusFilter}
            onSelectSlice={(lbl) =>
              handleQuickStatusChange(
                lbl === statusFilter ? 'ALL' : (lbl as 'Aman' | 'Order' | 'Habis')
              )
            }
          />
        </div>

        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface)] p-5">
          <h2 className="text-sm font-bold text-[var(--ink-primary)] mb-3">
            Sebaran Reagen per Kategori
          </h2>
          <HorizontalRankChart
            items={REAGENT_CATS.map((cat, idx) => ({
              id: cat,
              label: cat,
              value: stats.catCount[idx] || 0,
            }))}
            selectedId={catFilter === 'ALL' ? null : catFilter}
            onSelectItem={(cat) => handleCategoryChange(cat === catFilter ? 'ALL' : cat)}
          />
        </div>

        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface)] p-5">
          <div className="flex items-center justify-between gap-2 mb-2">
            <h2 className="text-sm font-bold text-[var(--ink-primary)]">
              Pemakaian vs Sisa Stok
            </h2>
            <select
              aria-label="Pilih Reagen Tren"
              value={reagentTrend.name}
              onChange={(e) => setSelectedReagent(e.target.value)}
              className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-muted)] px-2 py-1 text-[11px] font-semibold text-[var(--ink-primary)] max-w-[140px]"
            >
              {(activeMonth?.items || []).map((it) => (
                <option key={it.n} value={it.n}>
                  {it.n}
                </option>
              ))}
            </select>
          </div>
          <ComboTrendChart
            labels={reagentTrend.labels}
            barValues={reagentTrend.outVals}
            lineValues={reagentTrend.endVals}
            barLabel="Keluar"
            lineLabel="Sisa Akhir"
            barColor="#d97706"
            lineColor="#1668e3"
            height={195}
          />
        </div>
      </div>

      {/* Ringkasan Pemakaian Bulanan */}
      <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-[var(--accent)]" />
            <div>
              <h2 className="text-sm font-bold text-[var(--ink-primary)]">
                Ringkasan Pemakaian Bulanan ({activeMonth?.name || '–'})
              </h2>
              <p className="text-[11px] text-[var(--ink-muted)]">
                Klik reagen teratas untuk langsung menampilkan kurva pemakaian vs sisa stok
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {monthlyUsageSummary.deltaPct !== null && (
              <span
                className={`inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-mono-num font-bold ${
                  monthlyUsageSummary.deltaPct > 0
                    ? 'bg-amber-500/12 text-amber-700 dark:text-amber-400'
                    : monthlyUsageSummary.deltaPct < 0
                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400'
                    : 'bg-[var(--surface-muted)] text-[var(--ink-secondary)]'
                }`}
              >
                {monthlyUsageSummary.deltaPct > 0
                  ? `+${monthlyUsageSummary.deltaPct}%`
                  : `${monthlyUsageSummary.deltaPct}%`}{' '}
                vs {monthlyUsageSummary.prevName}
              </span>
            )}
            {monthlyUsageSummary.usedItems.length > 3 && (
              <button
                type="button"
                onClick={() => setShowAllUsage((v) => !v)}
                className="text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
              >
                {showAllUsage ? 'Tampilkan Top 3' : `Lihat Top ${Math.min(10, monthlyUsageSummary.usedItems.length)}`}
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)]/55 px-3.5 py-2.5">
            <p className="text-[11px] text-[var(--ink-muted)]">Total Pemakaian (Keluar)</p>
            <p className="text-lg font-bold font-mono-num text-amber-600 mt-0.5">
              {fmtID(monthlyUsageSummary.totalKeluar)}
            </p>
          </div>
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)]/55 px-3.5 py-2.5">
            <p className="text-[11px] text-[var(--ink-muted)]">Total Penerimaan (Masuk)</p>
            <p className="text-lg font-bold font-mono-num text-emerald-600 mt-0.5">
              +{fmtID(monthlyUsageSummary.totalMasuk)}
            </p>
          </div>
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)]/55 px-3.5 py-2.5">
            <p className="text-[11px] text-[var(--ink-muted)]">Reagen Terpakai Bulan Ini</p>
            <p className="text-lg font-bold font-mono-num text-[var(--ink-primary)] mt-0.5">
              {fmtID(monthlyUsageSummary.usedCount)}{' '}
              <span className="text-xs font-normal text-[var(--ink-muted)]">
                / {fmtID(stats.total)} item
              </span>
            </p>
          </div>
        </div>

        {monthlyUsageSummary.usedItems.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {(showAllUsage
              ? monthlyUsageSummary.usedItems.slice(0, 10)
              : monthlyUsageSummary.usedItems.slice(0, 3)
            ).map((it, idx) => {
              const barPct = Math.max(
                6,
                Math.round((it.o / monthlyUsageSummary.maxUsed) * 100)
              );
              const isSelected = selectedReagent === it.n;
              return (
                <button
                  key={`usage-${it.n}`}
                  type="button"
                  onClick={() => setSelectedReagent(it.n)}
                  className={`text-left rounded-xl border px-3 py-2 transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]/40'
                      : 'border-[var(--border-hairline)] bg-[var(--surface-muted)]/35 hover:border-[var(--accent)]/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs mb-1">
                    <span className="font-semibold text-[var(--ink-primary)] truncate">
                      {idx + 1}. {it.n}
                    </span>
                    <span className="font-mono-num font-bold text-amber-600 shrink-0">
                      -{fmtID(it.o)} {it.sa}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[var(--surface-muted)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-amber-500 transition-all duration-300"
                      style={{ width: `${barPct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-[var(--ink-muted)]">
            Belum ada pemakaian reagen tercatat pada periode ini.
          </p>
        )}
      </div>

      {/* Dashboard Kecukupan Stok per Reagensia */}
      <div
        id="bagian-kecukupan"
        className="scroll-mt-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface)] p-5 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-[var(--ink-primary)]">
                Dashboard Kecukupan Stok per Reagensia ({filteredAdequacyRows.length})
              </h2>
              {statusFilter !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => handleQuickStatusChange('ALL')}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--accent-soft)] text-[var(--accent)] text-[11px] font-semibold hover:opacity-85 cursor-pointer"
                  title="Klik untuk melepas filter KPI status atas"
                >
                  <span>
                    Filter KPI:{' '}
                    {statusFilter === 'Order'
                      ? 'Perlu Order (Kritis & Waspada)'
                      : statusFilter === 'Habis'
                      ? 'Stok Habis (0)'
                      : statusFilter === 'Kritis'
                      ? 'Kritis & Waspada (Order/Habis)'
                      : 'Status Aman (≥ 3 Bln)'}
                  </span>
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
            <p className="text-xs text-[var(--ink-muted)] mt-0.5">
              Periode <strong className="text-[var(--ink-primary)]">{activeMonth?.name || '–'}</strong> · Basis 3 bulan terakhir (
              <span className="font-semibold text-[var(--accent)]">{adequacyData.windowLabel}</span>) · Kecukupan = Stok Akhir ÷ Rata-rata Pemakaian 3 Bln · Saran Order = Pemakaian 3 Bln − Stok Akhir
            </p>
          </div>
          <button
            type="button"
            onClick={exportAdequacyExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)] text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)] transition-colors cursor-pointer shrink-0"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>Ekspor Excel Kecukupan ({filteredAdequacyRows.length})</span>
          </button>
        </div>

        {/* 5 Summary Filter Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {[
            {
              key: 'ALL' as const,
              label: 'Total Reagensia',
              val: adequacyData.rows.length,
              sub: `${adequacyData.orderNeededCount} perlu saran order`,
              cls: 'text-[var(--ink-primary)]',
            },
            {
              key: 'Kritis' as const,
              label: 'Kritis (< 1 Bulan)',
              val: adequacyData.kritisCount,
              sub: 'Segera lakukan pemesanan',
              cls: 'text-rose-600',
            },
            {
              key: 'Waspada' as const,
              label: 'Waspada (1 – < 3 Bln)',
              val: adequacyData.waspadaCount,
              sub: 'Siapkan rencana order',
              cls: 'text-amber-600',
            },
            {
              key: 'Aman' as const,
              label: 'Aman (≥ 3 Bulan)',
              val: adequacyData.amanCount,
              sub: 'Stok mencukupi 3 bulan',
              cls: 'text-emerald-600',
            },
            {
              key: 'Tanpa Pemakaian' as const,
              label: 'Tanpa Pemakaian',
              val: adequacyData.tanpaPakaiCount,
              sub: 'Stok ada · 0 pemakaian 3 bln',
              cls: 'text-[var(--ink-secondary)]',
            },
          ].map((c) => {
            const active = adeqFilter === c.key && (c.key !== 'ALL' || statusFilter === 'ALL');
            return (
              <button
                key={c.key}
                type="button"
                onClick={() => {
                  setStatusFilter('ALL');
                  setAdeqFilter(active && c.key !== 'ALL' ? 'ALL' : c.key);
                }}
                className={`text-left rounded-xl border p-3.5 transition-colors cursor-pointer ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]/45'
                    : 'border-[var(--border-hairline)] bg-[var(--surface-muted)]/55 hover:border-[var(--accent)]/40'
                }`}
              >
                <p className="text-[11px] font-medium text-[var(--ink-muted)]">{c.label}</p>
                <p className={`text-xl font-bold font-mono-num mt-0.5 ${c.cls}`}>
                  {fmtID(c.val)}
                </p>
                <p className="text-[10.5px] text-[var(--ink-muted)] mt-0.5">{c.sub}</p>
              </button>
            );
          })}
        </div>

        {/* Filter & Page Size Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
            <div className="relative flex-1 min-w-[180px] max-w-xs">
              <Search className="w-3.5 h-3.5 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                aria-label="Cari reagen pada dashboard kecukupan"
                value={adeqSearch}
                onChange={(e) => setAdeqSearch(e.target.value)}
                placeholder="Cari reagen pada dashboard kecukupan..."
                className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)] pl-8 pr-7 py-1.5 text-xs text-[var(--ink-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
              {adeqSearch && (
                <button
                  type="button"
                  onClick={() => setAdeqSearch('')}
                  aria-label="Hapus pencarian kecukupan"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded-md text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <select
              aria-label="Filter Status Kecukupan"
              value={adeqFilter}
              onChange={(e) => {
                setStatusFilter('ALL');
                setAdeqFilter(
                  e.target.value as
                    | 'ALL'
                    | 'Kritis'
                    | 'Waspada'
                    | 'Aman'
                    | 'Tanpa Pemakaian'
                );
              }}
              className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)] px-2.5 py-1.5 text-xs font-semibold text-[var(--ink-primary)] cursor-pointer"
            >
              <option value="ALL">Semua Status</option>
              <option value="Kritis">Kritis (&lt; 1 Bln)</option>
              <option value="Waspada">Waspada (1–3 Bln)</option>
              <option value="Aman">Aman (≥ 3 Bln)</option>
              <option value="Tanpa Pemakaian">Tanpa Pemakaian</option>
            </select>

            <select
              aria-label="Filter Kategori Kecukupan"
              value={adeqCatFilter}
              onChange={(e) => handleCategoryChange(e.target.value)}
              className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)] px-2.5 py-1.5 text-xs font-semibold text-[var(--ink-primary)] cursor-pointer"
            >
              <option value="ALL">Semua Kategori</option>
              {REAGENT_CATS.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter Sumber Kecukupan"
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)] px-2.5 py-1.5 text-xs font-semibold text-[var(--ink-primary)] cursor-pointer"
            >
              <option value="ALL">Semua Sumber</option>
              {uniqueSources.map((src) => (
                <option key={src} value={src}>
                  {src}
                </option>
              ))}
            </select>

            {(adeqSearch.trim() !== '' ||
              statusFilter !== 'ALL' ||
              adeqFilter !== 'ALL' ||
              adeqCatFilter !== 'ALL' ||
              sourceFilter !== 'ALL') && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="text-xs text-[var(--accent)] font-semibold hover:underline cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)] px-2.5 py-1.5 text-xs">
            <span className="text-[11px] text-[var(--ink-muted)]">Tampilkan:</span>
            <select
              aria-label="Jumlah item kecukupan per halaman"
              value={adeqPageSize}
              onChange={(e) => setAdeqPageSize(Number(e.target.value))}
              className="text-xs font-semibold text-[var(--ink-primary)] bg-transparent focus:outline-none cursor-pointer"
            >
              <option value={8}>8 / hal</option>
              <option value={12}>12 / hal</option>
              <option value={20}>20 / hal</option>
            </select>
          </div>
        </div>

        {/* Adequacy Table with Visual Runway Gauge */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] text-[var(--ink-muted)]">
                <th className="py-2 px-2 text-left font-semibold">Reagen / BMHP</th>
                <th className="py-2 px-2 text-right font-semibold">Stok Akhir</th>
                <th className="py-2 px-2 text-right font-semibold">Pakai 3 Bln</th>
                <th className="py-2 px-2 text-right font-semibold">Rata-rata / Bln</th>
                <th className="py-2 px-2 text-left font-semibold min-w-[160px]">Kecukupan (Batas 1 Bln)</th>
                <th className="py-2 px-2 text-left font-semibold">Perkiraan Habis</th>
                <th className="py-2 px-2 text-left font-semibold">Status</th>
                <th className="py-2 px-2 text-right font-semibold">Saran Order</th>
              </tr>
            </thead>
            <tbody>
              {paginatedAdequacyRows.map((r) => {
                const barColor =
                  r.status === 'Kritis'
                    ? '#e11d48'
                    : r.status === 'Waspada'
                    ? '#f59e0b'
                    : r.status === 'Tanpa Pemakaian'
                    ? '#64748b'
                    : '#10b981';
                const pct =
                  r.kecukupanBln === null
                    ? 100
                    : Math.min(100, Math.max(0, (r.kecukupanBln / 3) * 100));

                return (
                  <tr
                    key={`adeq-${r.item.n}`}
                    className="border-b border-[var(--border-hairline)] last:border-b-0 hover:bg-[var(--surface-muted)]/55 transition-colors"
                  >
                    <td className="py-2.5 px-2">
                      <p className="font-semibold text-[var(--ink-primary)]">{r.item.n}</p>
                      <p className="text-[11px] text-[var(--ink-muted)]">
                        {r.cat} · {r.item.kd || '–'}{r.item.s ? ` · ${r.item.s}` : ''}
                      </p>
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono-num font-bold text-[var(--ink-primary)]">
                      {fmtID(r.item.e)} {r.item.sa}
                    </td>
                    <td
                      className="py-2.5 px-2 text-right font-mono-num text-[var(--ink-secondary)]"
                      title={r.monthlyUsages.map((u) => `${u.name}: ${u.out}`).join(' | ')}
                    >
                      {fmtID(r.usage3Months, r.usage3Months % 1 === 0 ? 0 : 1)} {r.item.sa}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono-num text-[var(--ink-secondary)]">
                      {fmtID(r.avg3, 1)} {r.item.sa}
                    </td>
                    <td className="py-2.5 px-2">
                      <div className="flex items-center justify-between text-[11px] font-mono-num mb-1">
                        <span className="font-bold" style={{ color: barColor }}>
                          {r.kecukupanBln !== null ? `${fmtID(r.kecukupanBln, 1)} bln` : '0 pakai'}
                        </span>
                        <span className="text-[10px] text-[var(--ink-muted)]">
                          {r.status === 'Tanpa Pemakaian' ? 'Tidak ada keluar' : 'Target 3 bln'}
                        </span>
                      </div>
                      <div className="relative h-2 rounded-full bg-[var(--surface-muted)] overflow-hidden">
                        <div
                          className="absolute top-0 bottom-0 w-0.5 bg-[var(--ink-primary)]/45 z-10"
                          style={{ left: '33.3%' }}
                          title="Batas kritis 1,0 bulan"
                        />
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${r.status === 'Tanpa Pemakaian' ? 0 : pct}%`,
                            backgroundColor: barColor,
                          }}
                        />
                      </div>
                    </td>
                    <td className="py-2.5 px-2 text-left font-mono-num whitespace-nowrap">
                      <span
                        className={
                          r.item.e <= 0
                            ? 'font-semibold text-rose-600'
                            : r.status === 'Kritis'
                            ? 'font-semibold text-amber-700 dark:text-amber-400'
                            : 'text-[var(--ink-secondary)]'
                        }
                      >
                        {r.estimatedDepletionLabel}
                      </span>
                    </td>
                    <td className="py-2.5 px-2">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold whitespace-nowrap ${
                          r.status === 'Kritis'
                            ? 'bg-rose-500/12 text-rose-600'
                            : r.status === 'Waspada'
                            ? 'bg-amber-500/12 text-amber-700 dark:text-amber-400'
                            : r.status === 'Tanpa Pemakaian'
                            ? 'bg-[var(--surface-muted)] text-[var(--ink-secondary)]'
                            : 'bg-emerald-500/12 text-emerald-600'
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono-num">
                      {r.saranOrder > 0 ? (
                        <span className="font-bold text-rose-600">
                          +{fmtID(r.saranOrder)} {r.item.sa}
                        </span>
                      ) : (
                        <span className="text-[var(--ink-muted)]">
                          {r.status === 'Tanpa Pemakaian' ? '–' : '0 (Cukup)'}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {paginatedAdequacyRows.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-xs text-[var(--ink-muted)]">
                    Tidak ada reagensia pada filter status kecukupan ini.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Adequacy Pagination */}
        {filteredAdequacyRows.length > 0 && (
          <div className="pt-3 border-t border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-2 text-xs">
            <p className="text-[var(--ink-muted)]">
              Menampilkan{' '}
              <span className="font-mono-num font-semibold text-[var(--ink-primary)]">
                {(adeqSafePage - 1) * adeqPageSize + 1}–
                {Math.min(adeqSafePage * adeqPageSize, filteredAdequacyRows.length)}
              </span>{' '}
              dari{' '}
              <span className="font-mono-num font-semibold text-[var(--ink-primary)]">
                {filteredAdequacyRows.length}
              </span>{' '}
              reagensia · Halaman{' '}
              <span className="font-mono-num font-semibold text-[var(--ink-primary)]">
                {adeqSafePage}/{adeqTotalPages}
              </span>
            </p>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={adeqSafePage <= 1}
                onClick={() => setAdeqPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-muted)] text-[var(--ink-primary)] font-semibold hover:bg-[var(--accent-soft)] disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Sebelumnya</span>
              </button>
              <button
                type="button"
                disabled={adeqSafePage >= adeqTotalPages}
                onClick={() => setAdeqPage((p) => Math.min(adeqTotalPages, p + 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-muted)] text-[var(--ink-primary)] font-semibold hover:bg-[var(--accent-soft)] disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
              >
                <span>Berikutnya</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Searchable Paginated Table */}
      <div
        id="bagian-daftar-reagensia"
        className="scroll-mt-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface)] p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
            <h2 className="text-sm font-bold text-[var(--ink-primary)] shrink-0">
              Daftar Reagensia ({filteredItems.length})
            </h2>
            <div className="relative flex-1 min-w-[190px] max-w-xs">
              <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                aria-label="Cari reagen pada daftar reagensia"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama reagen, kode, sumber..."
                className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)] pl-9 pr-8 py-2 text-xs text-[var(--ink-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Hapus pencarian daftar reagensia"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-md text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <select
              aria-label="Filter Status Daftar Reagensia"
              value={statusFilter}
              onChange={(e) =>
                handleQuickStatusChange(
                  e.target.value as 'ALL' | 'Aman' | 'Kritis' | 'Order' | 'Habis'
                )
              }
              className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)] px-2.5 py-2 text-xs font-semibold text-[var(--ink-primary)] cursor-pointer"
            >
              <option value="ALL">Semua Status</option>
              <option value="Kritis">Kritis (Order &amp; Habis)</option>
              <option value="Aman">Aman</option>
              <option value="Order">Perlu Order (≤ Buffer)</option>
              <option value="Habis">Stok Habis (0)</option>
            </select>

            <select
              aria-label="Filter Kategori Daftar Reagensia"
              value={catFilter}
              onChange={(e) => handleCategoryChange(e.target.value)}
              className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)] px-2.5 py-2 text-xs font-semibold text-[var(--ink-primary)] cursor-pointer"
            >
              <option value="ALL">Semua Kategori</option>
              {REAGENT_CATS.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter Sumber Daftar Reagensia"
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)] px-2.5 py-2 text-xs font-semibold text-[var(--ink-primary)] cursor-pointer"
            >
              <option value="ALL">Semua Sumber</option>
              {uniqueSources.map((src) => (
                <option key={src} value={src}>
                  {src}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {(search.trim() !== '' ||
              statusFilter !== 'ALL' ||
              catFilter !== 'ALL' ||
              sourceFilter !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setStatusFilter('ALL');
                  setCatFilter('ALL');
                  setSourceFilter('ALL');
                }}
                className="text-[var(--accent)] font-semibold hover:underline cursor-pointer"
              >
                Reset Filter ({filteredItems.length} tampil)
              </button>
            )}

            <div className="inline-flex items-center rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)] overflow-hidden">
              <select
                aria-label="Mode salin daftar reagen"
                value={copyMode}
                onChange={(e) =>
                  setCopyMode(e.target.value as 'both' | 'Habis' | 'Order')
                }
                className="bg-transparent px-2.5 py-1.5 text-xs font-semibold text-[var(--ink-primary)] focus:outline-none cursor-pointer"
              >
                <option value="both">Salin: Habis &amp; Order</option>
                <option value="Habis">Salin: Habis Saja</option>
                <option value="Order">Salin: Perlu Order</option>
              </select>
              <button
                type="button"
                onClick={() => copyReagentTextList(copyMode)}
                className="inline-flex items-center gap-1 border-l border-[var(--border-hairline)] px-2.5 py-1.5 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--accent-soft)] transition-colors cursor-pointer"
              >
                {copiedOrderText ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="text-emerald-600">Tersalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Salin Teks</span>
                  </>
                )}
              </button>
            </div>

            <div className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)] px-2.5 py-1.5">
              <span className="text-[11px] text-[var(--ink-muted)]">Tampilkan:</span>
              <select
                aria-label="Jumlah baris reagensia per halaman"
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
                className="text-xs font-semibold text-[var(--ink-primary)] bg-transparent focus:outline-none cursor-pointer"
              >
                <option value={10}>10 / hal</option>
                <option value={15}>15 / hal</option>
                <option value={25}>25 / hal</option>
                <option value={50}>50 / hal</option>
              </select>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] text-[var(--ink-muted)]">
                <th className="py-2.5 px-2 text-left font-semibold">Reagen</th>
                <th className="py-2.5 px-2 text-left font-semibold">Kategori</th>
                <th className="py-2.5 px-2 text-right font-semibold">Awal</th>
                <th className="py-2.5 px-2 text-right font-semibold">Masuk</th>
                <th className="py-2.5 px-2 text-right font-semibold">Keluar</th>
                <th className="py-2.5 px-2 text-right font-semibold">Akhir</th>
                <th className="py-2.5 px-2 text-right font-semibold">Buffer</th>
                <th className="py-2.5 px-2 text-left font-semibold">Status</th>
                <th className="py-2.5 px-2 w-8"></th>
              </tr>
            </thead>
            <tbody>
              {paginatedItems.map((it) => {
                const st = getReagentStatus(it);
                const cat = REAGENT_CATS[getReagentCatIdx(it)];
                const isOpen = expandedRow === it.n;
                const stColor =
                  st === 'Habis'
                    ? 'text-rose-600'
                    : st === 'Order'
                    ? 'text-amber-600'
                    : 'text-emerald-600';

                return (
                  <Fragment key={it.n}>
                    <tr
                      onClick={() => setExpandedRow(isOpen ? null : it.n)}
                      className="border-b border-[var(--border-hairline)] hover:bg-[var(--surface-muted)]/60 cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 px-2 font-medium text-[var(--ink-primary)]">
                        {it.n}
                        <span className="block text-[11px] text-[var(--ink-muted)]">
                          {it.kd || '–'} · {it.s || '–'}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 text-[var(--ink-secondary)]">{cat}</td>
                      <td className="py-2.5 px-2 text-right font-mono-num">{fmtID(it.a)}</td>
                      <td className="py-2.5 px-2 text-right font-mono-num text-emerald-600">
                        +{fmtID(it.i)}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-num text-amber-600">
                        -{fmtID(it.o)}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-num font-bold text-[var(--ink-primary)]">
                        {fmtID(it.e)} {it.sa}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-num text-[var(--ink-muted)]">
                        {it.b ?? '–'}
                      </td>
                      <td className={`py-2.5 px-2 font-bold ${stColor}`}>{st}</td>
                      <td className="py-2.5 px-2 text-right">
                        <ChevronDown
                          className={`w-4 h-4 text-[var(--ink-muted)] transition-transform ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </td>
                    </tr>
                    <AnimatePresence>
                      {isOpen && (
                        <tr>
                          <td colSpan={9} className="bg-[var(--surface-muted)]/40 px-4 py-3">
                            <motion.div
                              initial={{ opacity: 0, height: 0 }}
                              animate={{ opacity: 1, height: 'auto' }}
                              exit={{ opacity: 0, height: 0 }}
                              className="flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--ink-secondary)]"
                            >
                              <span>
                                Kedaluwarsa: <strong className="text-[var(--ink-primary)]">{it.ex || 'Tidak tercatat'}</strong>
                                {it.w && !isExpiredAndOutOfStock(it, parseExpiredDays(it.ex)) ? ` · ${it.w}` : ''}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedReagent(it.n);
                                }}
                                className="text-[var(--accent)] font-semibold hover:underline cursor-pointer"
                              >
                                Tampilkan pada Grafik Pemakaian
                              </button>
                            </motion.div>
                          </td>
                        </tr>
                      )}
                    </AnimatePresence>
                  </Fragment>
                );
              })}
              {paginatedItems.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-xs text-[var(--ink-muted)] space-y-2">
                    <p>Tidak ada reagensia yang sesuai dengan filter atau kata kunci pencarian.</p>
                    <button
                      type="button"
                      onClick={() => {
                        setSearch('');
                        setStatusFilter('ALL');
                        setCatFilter('ALL');
                        setSourceFilter('ALL');
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--accent)] text-white text-xs font-semibold hover:opacity-90 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset Filter</span>
                    </button>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        {filteredItems.length > 0 && (
          <div className="mt-4 pt-3.5 border-t border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-3 text-xs">
            <p className="text-[var(--ink-muted)]">
              Menampilkan{' '}
              <span className="font-mono-num font-semibold text-[var(--ink-primary)]">
                {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, filteredItems.length)}
              </span>{' '}
              dari{' '}
              <span className="font-mono-num font-semibold text-[var(--ink-primary)]">
                {filteredItems.length}
              </span>{' '}
              item · Halaman{' '}
              <span className="font-mono-num font-semibold text-[var(--ink-primary)]">
                {safePage}/{totalPages}
              </span>
            </p>

            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                aria-label="Halaman sebelumnya"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-muted)] text-[var(--ink-primary)] font-semibold hover:bg-[var(--accent-soft)] disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Sebelumnya</span>
              </button>

              {pageNumbers.map((num, i) =>
                num === 'ellipsis' ? (
                  <span key={`el-${i}`} className="px-1.5 text-[var(--ink-muted)]">
                    …
                  </span>
                ) : (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setPage(num)}
                    className={`min-w-[30px] h-8 px-2 rounded-lg text-xs font-mono-num font-semibold transition-colors cursor-pointer ${
                      safePage === num
                        ? 'bg-[var(--accent)] text-white shadow-xs'
                        : 'border border-[var(--border-hairline)] bg-[var(--surface-muted)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {num}
                  </button>
                )
              )}

              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                aria-label="Halaman berikutnya"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-muted)] text-[var(--ink-primary)] font-semibold hover:bg-[var(--accent-soft)] disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
              >
                <span className="hidden sm:inline">Berikutnya</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

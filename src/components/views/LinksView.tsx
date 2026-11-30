import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  CalendarDays,
  Check,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  FolderKanban,
  Globe,
  Layers,
  PackageCheck,
  Search,
  Settings,
  Share2,
  Star,
} from 'lucide-react';
import { LINK_CATEGORY_META, LinkCategoryMeta } from '../../data/labData';
import { LinkCategory, PortalLink } from '../../types/lab';

const FAV_KEY = 'permata_lab_favs_v1';

interface LinksViewProps {
  links: PortalLink[];
  onOpenSettings?: () => void;
  onNotify?: (msg: string) => void;
}

const CAT_ICONS: Record<LinkCategory, typeof FileSpreadsheet> = {
  laporan: FileSpreadsheet,
  aplikasi: Globe,
  stok: PackageCheck,
  link: FolderKanban,
  catatan: CalendarDays,
  medsos: Share2,
};

function getSourceBadge(href: string): string {
  const u = href.toLowerCase();
  if (u.includes('docs.google.com/spreadsheets')) return 'Google Sheets';
  if (u.includes('drive.google.com')) return 'Google Drive';
  if (u.includes('docs.google.com/forms')) return 'Google Form';
  if (u.includes('script.google.com')) return 'Apps Script';
  if (u.includes('calendar.google.com') || u.includes('tasks.google.com')) return 'Google Workspace';
  if (u.includes('instagram.com') || u.includes('youtube.com') || u.includes('facebook.com')) {
    return 'Media Sosial';
  }
  return 'Web Portal';
}

export function LinksView({ links, onOpenSettings, onNotify }: LinksViewProps) {
  const [category, setCategory] = useState<'ALL' | LinkCategory>('ALL');
  const [scopeFilter, setScopeFilter] = useState<'all' | 'public' | 'internal'>('all');
  const [search, setSearch] = useState('');
  const [onlyFav, setOnlyFav] = useState(false);
  const [copiedHref, setCopiedHref] = useState<string | null>(null);
  const [favs, setFavs] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(FAV_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(FAV_KEY, JSON.stringify(favs));
    } catch {
      // ignore
    }
  }, [favs]);

  const toggleFav = (title: string) => {
    setFavs((prev) =>
      prev.includes(title) ? prev.filter((x) => x !== title) : [...prev, title]
    );
  };

  const handleCopyUrl = async (item: PortalLink) => {
    try {
      await navigator.clipboard.writeText(item.href);
      setCopiedHref(item.href);
      onNotify?.(`Tautan "${item.title}" disalin.`);
      window.setTimeout(() => {
        setCopiedHref((curr) => (curr === item.href ? null : curr));
      }, 1800);
    } catch {
      onNotify?.('Gagal menyalin tautan ke clipboard.');
    }
  };

  const categoryCounts = useMemo(() => {
    const counts: Record<LinkCategory, number> = {
      laporan: 0,
      aplikasi: 0,
      stok: 0,
      link: 0,
      catatan: 0,
      medsos: 0,
    };
    links.forEach((l) => {
      if (counts[l.category] !== undefined) counts[l.category]++;
    });
    return counts;
  }, [links]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return links
      .filter((l) => {
        if (category !== 'ALL' && l.category !== category) return false;
        if (scopeFilter === 'public' && l.internal) return false;
        if (scopeFilter === 'internal' && !l.internal) return false;
        if (onlyFav && !favs.includes(l.title)) return false;
        if (q && !`${l.title} ${l.subtitle} ${l.href}`.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => {
        const fa = favs.includes(a.title) ? 1 : 0;
        const fb = favs.includes(b.title) ? 1 : 0;
        return fb - fa;
      });
  }, [links, category, scopeFilter, search, onlyFav, favs]);

  const groupedSections = useMemo(() => {
    const targetMetas: LinkCategoryMeta[] =
      category === 'ALL'
        ? LINK_CATEGORY_META
        : LINK_CATEGORY_META.filter((m) => m.id === category);

    return targetMetas
      .map((meta) => ({
        meta,
        items: filtered.filter((item) => item.category === meta.id),
      }))
      .filter((group) => group.items.length > 0);
  }, [category, filtered]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[var(--ink-primary)]">
            Portal &amp; Tautan Laboratorium
          </h1>
          <p className="text-xs text-[var(--ink-muted)] mt-0.5">
            Direktori tautan terkelompok untuk laporan, aplikasi Kemenkes, stok &amp; QC, portal pegawai, hingga media sosial ({links.length} tautan)
          </p>
        </div>
        {onOpenSettings && (
          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface)] text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--surface-muted)] cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>Kelola / Kategorikan Link</span>
          </button>
        )}
      </div>

      {/* Category Summary & Filter Bar */}
      <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface)] p-4 space-y-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama aplikasi, spreadsheet, atau alamat URL..."
              className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)] pl-9 pr-3 py-2 text-xs text-[var(--ink-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            />
          </div>

          <div
            className="inline-flex rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)] p-0.5 text-xs font-semibold"
            role="group"
            aria-label="Filter sifat tautan"
          >
            {[
              { id: 'all', label: 'Semua' },
              { id: 'public', label: 'Publik' },
              { id: 'internal', label: 'Internal' },
            ].map((sc) => (
              <button
                key={sc.id}
                type="button"
                onClick={() => setScopeFilter(sc.id as 'all' | 'public' | 'internal')}
                className={`px-2.5 py-1.5 rounded-lg cursor-pointer transition-colors ${
                  scopeFilter === sc.id
                    ? 'bg-[var(--surface)] text-[var(--ink-primary)] shadow-xs'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {sc.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setOnlyFav((f) => !f)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
              onlyFav
                ? 'border-amber-500/50 bg-amber-500/12 text-amber-600'
                : 'border-[var(--border-hairline)] bg-[var(--surface-muted)] text-[var(--ink-secondary)]'
            }`}
          >
            <Star className={`w-3.5 h-3.5 ${onlyFav ? 'fill-amber-500 text-amber-500' : ''}`} />
            <span>Favorit ({favs.length})</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setCategory('ALL')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
              category === 'ALL'
                ? 'bg-[var(--accent)] text-white'
                : 'bg-[var(--surface-muted)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Semua Kategori</span>
            <span className="font-mono-num opacity-80">({links.length})</span>
          </button>

          {LINK_CATEGORY_META.map((cat) => {
            const Icon = CAT_ICONS[cat.id];
            const count = categoryCounts[cat.id] || 0;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  category === cat.id
                    ? 'bg-[var(--accent)] text-white'
                    : 'bg-[var(--surface-muted)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{cat.shortLabel}</span>
                <span className="font-mono-num opacity-80">({count})</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Categorized Sections */}
      {groupedSections.length > 0 ? (
        <div className="space-y-5">
          {groupedSections.map(({ meta, items }) => {
            const CatIcon = CAT_ICONS[meta.id];
            return (
              <section
                key={meta.id}
                className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface)] p-4 sm:p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-hairline)]">
                  <div className="flex items-start sm:items-center gap-3">
                    <span
                      className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${meta.accentClass}`}
                    >
                      <CatIcon className="w-4 h-4" />
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-sm font-bold text-[var(--ink-primary)]">
                          {meta.label}
                        </h2>
                        <span className="px-2 py-0.5 rounded-md bg-[var(--surface-muted)] text-[10.5px] font-semibold font-mono-num text-[var(--ink-secondary)]">
                          {items.length} tautan
                        </span>
                      </div>
                      <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                        {meta.description}
                      </p>
                    </div>
                  </div>

                  {category === 'ALL' && (
                    <button
                      type="button"
                      onClick={() => setCategory(meta.id)}
                      className="text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      Fokus kategori ini →
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {items.map((item, idx) => {
                    const isFav = favs.includes(item.title);
                    const isCopied = copiedHref === item.href;
                    const sourceBadge = getSourceBadge(item.href);

                    return (
                      <motion.div
                        key={`${item.title}-${item.href}-${idx}`}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: Math.min(idx * 0.02, 0.2) }}
                        className="group rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)]/35 p-3.5 flex flex-col justify-between gap-3 hover:border-[var(--accent)]/50 hover:bg-[var(--surface)] transition-colors"
                      >
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <span
                              className="w-9 h-9 rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)] flex items-center justify-center text-lg leading-none shrink-0"
                              aria-hidden="true"
                            >
                              {item.icon}
                            </span>
                            <div className="min-w-0">
                              <h3 className="text-xs font-bold text-[var(--ink-primary)] leading-snug">
                                {item.title}
                              </h3>
                              <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                                {item.subtitle}
                              </p>
                              <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                                <span className="px-1.5 py-0.5 rounded bg-[var(--surface)] border border-[var(--border-hairline)] text-[10px] font-medium text-[var(--ink-secondary)]">
                                  {sourceBadge}
                                </span>
                                {item.internal && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-500/12 text-amber-700 dark:text-amber-400 text-[10px] font-semibold">
                                    Internal Lab
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => toggleFav(item.title)}
                            aria-label="Tandai favorit"
                            title={isFav ? 'Hapus dari favorit' : 'Simpan ke favorit'}
                            className="p-1.5 rounded-lg hover:bg-[var(--surface)] cursor-pointer shrink-0"
                          >
                            <Star
                              className={`w-4 h-4 ${
                                isFav ? 'fill-amber-400 text-amber-500' : 'text-[var(--ink-muted)]'
                              }`}
                            />
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          <a
                            href={item.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex-1 inline-flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[var(--surface)] border border-[var(--border-hairline)] text-xs font-semibold text-[var(--accent)] hover:bg-[var(--accent-soft)] transition-colors"
                          >
                            <span>Buka Tautan</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                          <button
                            type="button"
                            onClick={() => handleCopyUrl(item)}
                            title="Salin alamat URL"
                            aria-label={`Salin URL ${item.title}`}
                            className="p-2 rounded-lg bg-[var(--surface)] border border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:text-[var(--accent)] hover:border-[var(--accent)]/40 cursor-pointer transition-colors"
                          >
                            {isCopied ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface)] p-8 text-center space-y-2.5">
          <p className="text-sm font-bold text-[var(--ink-primary)]">
            Tidak ada tautan yang cocok dengan filter saat ini
          </p>
          <p className="text-xs text-[var(--ink-muted)]">
            Ubah kata kunci pencarian atau pilih semua kategori untuk menampilkan seluruh daftar tautan.
          </p>
          <button
            type="button"
            onClick={() => {
              setCategory('ALL');
              setScopeFilter('all');
              setSearch('');
              setOnlyFav(false);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--accent)] text-white text-xs font-semibold hover:opacity-90 cursor-pointer"
          >
            Reset Filter Tautan
          </button>
        </div>
      )}
    </div>
  );
}

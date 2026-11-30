import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  BarChart3,
  CheckSquare,
  FileSpreadsheet,
  FlaskConical,
  HelpCircle,
  Home,
  Info,
  Link2,
  LogOut,
  MapPin,
  Menu,
  Moon,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sun,
  TestTube2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  AnnualReportData,
  AppSettings,
  DailyMonth,
  KelurahanData,
  Monthly2026Data,
  MutuYearMap,
  PortalLink,
  QcBlock,
  ReagentMonth,
  SpreadsheetSource,
  ThemeMode,
  ViewId,
} from './types/lab';
import {
  ADMIN_EMAIL,
  APP_DESIGNER_CREDIT,
  DEFAULT_APP_SETTINGS,
  DEFAULT_SPREADSHEET_SOURCES,
  DEFAULT_USERNAME,
  FALLBACK_ANNUAL,
  FALLBACK_DAILY_2026,
  FALLBACK_KELURAHAN,
  FALLBACK_MONTHLY_2026,
  FALLBACK_MUTU,
  FALLBACK_QC,
  FALLBACK_STOK,
  PORTAL_LINKS,
  sha256,
  syncAllSpreadsheetSources,
} from './data/labData';
import { HomeView } from './components/views/HomeView';
import { RingkasanView } from './components/views/RingkasanView';
import { StokView } from './components/views/StokView';
import { MutuView } from './components/views/MutuView';
import { KelurahanView } from './components/views/KelurahanView';
import { SdQcView } from './components/views/SdQcView';
import { TasksView } from './components/views/TasksView';
import { LinksView } from './components/views/LinksView';
import { PengaturanView, SettingsTab } from './components/views/PengaturanView';
import { PanduanView } from './components/views/PanduanView';
import { LoginModal } from './components/views/LoginModal';
import { SettingsLockModal } from './components/views/SettingsLockModal';
import { AmbientBackdrop } from './components/AmbientBackdrop';
import { PuskesmasLogo } from './components/PuskesmasLogo';
import { SocialLinksRow } from './components/SocialLinksRow';
import { GlobalQuickSearch } from './components/GlobalQuickSearch';

const THEME_KEY = 'permata_lab_theme_v1';
const SETTINGS_KEY = 'permata_lab_settings_v1';
const SOURCES_KEY = 'permata_lab_sources_v1';
const LINKS_KEY = 'permata_lab_links_v1';
const AUTH_SESSION_KEY = 'permata_lab_session_v1';
const AUTH_REMEMBER_KEY = 'permata_lab_remember_v1';
const SIDEBAR_COLLAPSED_KEY = 'permata_lab_sidebar_collapsed_v1';
const SURFACE_STYLE_KEY = 'permata_lab_surface_style_v1';

interface NavItem {
  id: ViewId;
  label: string;
  icon: typeof Home;
  staffOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'home', label: 'Beranda', icon: Home },
  { id: 'ringkasan', label: 'Ringkasan Laporan', icon: BarChart3 },
  { id: 'stok', label: 'Stok Reagensia', icon: FlaskConical },
  { id: 'mutu', label: 'Indikator Mutu', icon: ShieldCheck },
  { id: 'kelurahan', label: 'Tren Kelurahan', icon: MapPin },
  { id: 'sdqc', label: 'Standar Deviasi QC', icon: TestTube2 },
  { id: 'tasks', label: 'Tasks & Jadwal', icon: CheckSquare, staffOnly: true },
  { id: 'links', label: 'Portal & Tautan', icon: Link2 },
  { id: 'pengaturan', label: 'Pengaturan & Sumber', icon: Settings },
  { id: 'panduan', label: 'Panduan', icon: HelpCircle },
  { id: 'tentang', label: 'Tentang', icon: Info },
];

export default function App() {
  const [view, setView] = useState<ViewId>('home');
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY) as ThemeMode | null;
      if (saved === 'biru' || saved === 'keramik' || saved === 'malam') return saved;
    } catch {
      // ignore
    }
    return 'biru';
  });
  const [savedSurfaceStyle, setSavedSurfaceStyle] = useState<'solid' | 'blend'>(() => {
    try {
      const saved = localStorage.getItem(SURFACE_STYLE_KEY);
      if (saved === 'blend') return 'blend';
    } catch {
      // ignore
    }
    return 'solid';
  });
  const effectiveSurfaceStyle: 'solid' | 'blend' = savedSurfaceStyle;
  const applySurfaceDecision = useCallback((choice: 'solid' | 'blend') => {
    setSavedSurfaceStyle(choice);
    try {
      localStorage.setItem(SURFACE_STYLE_KEY, choice);
    } catch {
      // ignore
    }
  }, []);
  const [authenticated, setAuthenticated] = useState<boolean>(() => {
    try {
      return (
        sessionStorage.getItem(AUTH_SESSION_KEY) === '1' ||
        localStorage.getItem(AUTH_REMEMBER_KEY) === '1'
      );
    } catch {
      return false;
    }
  });
  const [staffMode, setStaffMode] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const toggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  }, []);
  const [loginOpen, setLoginOpen] = useState(false);
  const [lockedScreen, setLockedScreen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string>(() =>
    new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
  );

  const [settings, setSettings] = useState<AppSettings>(() => {
    const normalizeLabText = (val: unknown, fallback: string): string => {
      if (typeof val !== 'string' || !val.trim()) return fallback;
      return val.replace(/laboratorium\s+klinis/gi, 'Laboratorium Kesehatan Masyarakat');
    };

    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const rawSec = parsed.security || {};
        return {
          ...DEFAULT_APP_SETTINGS,
          ...parsed,
          portalName: normalizeLabText(parsed.portalName, DEFAULT_APP_SETTINGS.portalName),
          unitSubtitle: normalizeLabText(parsed.unitSubtitle, DEFAULT_APP_SETTINGS.unitSubtitle),
          heroKicker: normalizeLabText(parsed.heroKicker, DEFAULT_APP_SETTINGS.heroKicker),
          heroTitle: normalizeLabText(parsed.heroTitle, DEFAULT_APP_SETTINGS.heroTitle),
          heroDesc: normalizeLabText(parsed.heroDesc, DEFAULT_APP_SETTINGS.heroDesc),
          serviceHours:
            typeof parsed.serviceHours === 'string' && parsed.serviceHours.trim()
              ? parsed.serviceHours
              : DEFAULT_APP_SETTINGS.serviceHours,
          security: {
            ...DEFAULT_APP_SETTINGS.security,
            ...rawSec,
            username: rawSec.username || DEFAULT_USERNAME,
            recoveryEmail: rawSec.recoveryEmail || ADMIN_EMAIL,
            emailWebhookUrl: rawSec.emailWebhookUrl || '',
          },
          announcements: Array.isArray(parsed.announcements)
            ? parsed.announcements.map((a: Record<string, unknown>) => ({
                kicker: normalizeLabText(a?.kicker, ''),
                title: normalizeLabText(a?.title, ''),
                desc: normalizeLabText(a?.desc, ''),
                meta: normalizeLabText(a?.meta, ''),
              }))
            : DEFAULT_APP_SETTINGS.announcements,
        };
      }
    } catch {
      // ignore
    }
    return DEFAULT_APP_SETTINGS;
  });

  const [settingsInitialTab, setSettingsInitialTab] = useState<SettingsTab>('spreadsheet');
  const [settingsUnlocked, setSettingsUnlocked] = useState(false);
  const [settingsGateOpen, setSettingsGateOpen] = useState(false);
  const [pendingSettingsTab, setPendingSettingsTab] = useState<SettingsTab>('spreadsheet');

  const [sources, setSources] = useState<SpreadsheetSource[]>(() => {
    try {
      const raw = localStorage.getItem(SOURCES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          // Pastikan seluruh sumber utama tetap tersedia dan konfigurasi primary-monthly memiliki gid/sheetName valid
          const existingMap = new Map<string, SpreadsheetSource>();
          parsed.forEach((s: SpreadsheetSource) => {
            if (s && s.id) existingMap.set(s.id, s);
          });
          const merged: SpreadsheetSource[] = DEFAULT_SPREADSHEET_SOURCES.map((def) => {
            const saved = existingMap.get(def.id);
            if (!saved) return def;
            if (def.id === 'primary-monthly' && saved.sheetId === def.sheetId) {
              return {
                ...saved,
                sheetName: saved.sheetName || def.sheetName,
                gid: saved.gid || def.gid,
                enabled: true,
              };
            }
            if (
              (def.id === 'primary-qc-hem' || def.id === 'primary-qc-kim') &&
              saved.sheetId === def.sheetId
            ) {
              return {
                ...saved,
                gid: def.gid,
                sheetName: undefined,
                enabled: true,
              };
            }
            return saved;
          });
          parsed.forEach((s: SpreadsheetSource) => {
            if (s && s.id && !DEFAULT_SPREADSHEET_SOURCES.some((d) => d.id === s.id)) {
              merged.push(s);
            }
          });
          return merged;
        }
      }
    } catch {
      // ignore
    }
    return DEFAULT_SPREADSHEET_SOURCES;
  });

  const [portalLinks, setPortalLinks] = useState<PortalLink[]>(() => {
    try {
      const raw = localStorage.getItem(LINKS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const normalized = parsed.map((l: PortalLink) =>
            /instagram|youtube|facebook/i.test(l.href) && l.category === 'link'
              ? { ...l, category: 'medsos' as const }
              : l
          );
          const existingHrefs = new Set(normalized.map((l: PortalLink) => l.href));
          const missingSocials = PORTAL_LINKS.filter(
            (l) => !existingHrefs.has(l.href) && /instagram|youtube|facebook/i.test(l.href)
          );
          return missingSocials.length > 0 ? [...normalized, ...missingSocials] : normalized;
        }
      }
    } catch {
      // ignore
    }
    return PORTAL_LINKS;
  });

  const sourcesRef = useRef<SpreadsheetSource[]>(sources);
  sourcesRef.current = sources;

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(SOURCES_KEY, JSON.stringify(sources));
    } catch {
      // ignore
    }
  }, [sources]);

  useEffect(() => {
    try {
      localStorage.setItem(LINKS_KEY, JSON.stringify(portalLinks));
    } catch {
      // ignore
    }
  }, [portalLinks]);

  // Live / fallback datasets
  const [annual, setAnnual] = useState<AnnualReportData>(FALLBACK_ANNUAL);
  const [stokState, setStokState] = useState<{ months: ReagentMonth[]; live: boolean }>({
    months: FALLBACK_STOK,
    live: false,
  });
  const [mutuState, setMutuState] = useState<{ data: MutuYearMap; live: boolean }>({
    data: FALLBACK_MUTU,
    live: false,
  });
  const [kelurahan, setKelurahan] = useState<KelurahanData>(FALLBACK_KELURAHAN);
  const [daily2026, setDaily2026] = useState<DailyMonth[]>(FALLBACK_DAILY_2026);
  const [monthly2026, setMonthly2026] = useState<Monthly2026Data>(FALLBACK_MONTHLY_2026);
  const [qcState, setQcState] = useState<{ blocks: QcBlock[]; live: boolean }>({
    blocks: FALLBACK_QC,
    live: false,
  });

  const notify = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(id);
  }, [toast]);

  // Apply theme attributes to documentElement
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'malam') {
      root.classList.add('dark');
      delete root.dataset.theme;
    } else if (theme === 'keramik') {
      root.classList.remove('dark');
      root.dataset.theme = 'keramik';
    } else {
      root.classList.remove('dark');
      delete root.dataset.theme;
    }
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    const root = document.documentElement;
    if (effectiveSurfaceStyle === 'blend') {
      root.dataset.surface = 'blend';
    } else {
      delete root.dataset.surface;
    }
  }, [effectiveSurfaceStyle]);

  const syncingRef = useRef(false);
  const lastSyncAtRef = useRef(0);

  const loadAllLive = useCallback(
    async (showFeedback = false, customSources?: SpreadsheetSource[]) => {
      if (syncingRef.current && !customSources) return;
      syncingRef.current = true;
      setSyncing(true);
      try {
        const targetSources = customSources ?? sourcesRef.current;
        const result = await syncAllSpreadsheetSources(targetSources);
        setAnnual(result.annual);
        setStokState(result.stok);
        setMutuState(result.mutu);
        setKelurahan(result.kelurahan);
        setDaily2026(result.daily2026);
        setMonthly2026(result.monthly2026);
        setQcState(result.qc);
        setSources(result.updatedSources);
        lastSyncAtRef.current = Date.now();
        setLastUpdated(
          new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
        );
        if (showFeedback) {
          notify(
            result.liveSourceCount > 0
              ? `${result.liveSourceCount} sumber Google Sheets berhasil disinkronkan ke semua grafik.`
              : 'Menggunakan data cadangan tervalidasi (offline/sandbox).'
          );
        }
      } catch {
        if (showFeedback) {
          notify('Gagal menghubungi Google Sheets, menggunakan data cadangan.');
        }
      } finally {
        syncingRef.current = false;
        setSyncing(false);
      }
    },
    [notify]
  );

  useEffect(() => {
    if (!settings.autoSync) return;
    const THIRTY_MINUTES_MS = 30 * 60 * 1000;
    loadAllLive(false);

    const intervalId = window.setInterval(() => {
      loadAllLive(false);
    }, THIRTY_MINUTES_MS);

    const onVisibilityChange = () => {
      if (
        document.visibilityState === 'visible' &&
        Date.now() - lastSyncAtRef.current >= THIRTY_MINUTES_MS
      ) {
        loadAllLive(false);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [loadAllLive, settings.autoSync]);

  const requestOpenSettings = useCallback(
    (tab: SettingsTab = 'spreadsheet') => {
      if (settingsUnlocked && view === 'pengaturan') {
        setSettingsInitialTab(tab);
        setSidebarOpen(false);
        return;
      }
      setPendingSettingsTab(tab);
      setSettingsGateOpen(true);
      setSidebarOpen(false);
    },
    [settingsUnlocked, view]
  );

  const handleNavigate = (target: ViewId) => {
    if (target === 'pengaturan') {
      requestOpenSettings('spreadsheet');
      return;
    }
    setSettingsUnlocked(false);
    setView(target);
    setSidebarOpen(false);
  };

  const handleLockOrLogout = useCallback(() => {
    try {
      sessionStorage.removeItem(AUTH_SESSION_KEY);
      localStorage.removeItem(AUTH_REMEMBER_KEY);
    } catch {
      // ignore
    }
    setAuthenticated(false);
    setStaffMode(false);
    setSettingsUnlocked(false);
    setSettingsGateOpen(false);
    setView((prev) =>
      prev === 'tasks' || prev === 'pengaturan' ? 'home' : prev
    );
    setLockedScreen(true);
    setLoginOpen(true);
  }, []);

  const visibleNav = NAV_ITEMS.filter((item) => !item.staffOnly || staffMode);

  return (
    <div className="relative min-h-screen flex text-[var(--ink-primary)]">
      {/* Modern Lab Interior Theme-Aware Backdrop Layer */}
      <AmbientBackdrop />

      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/45 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-64 ${
          sidebarCollapsed ? 'lg:w-[74px]' : 'lg:w-64'
        } shrink-0 flex flex-col justify-between border-r border-[var(--border-hairline)] shadow-[6px_0_28px_rgba(11,31,68,0.22)] transition-[transform,width] duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
        style={{
          backgroundColor: 'var(--sidebar-bg)',
          backgroundImage:
            'radial-gradient(circle at 20% 0%, rgba(56, 189, 248, 0.14), transparent 55%)',
          color: 'var(--sidebar-ink)',
        }}
      >
        <div className={`${sidebarCollapsed ? 'p-4 lg:p-3' : 'p-4'} overflow-y-auto`}>
          {/* Brand Header */}
          <div
            className={`flex items-center ${
              sidebarCollapsed ? 'justify-between lg:justify-center' : 'justify-between'
            } gap-2 pb-4 mb-4 border-b border-[var(--sidebar-divider)]`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <PuskesmasLogo sizeClass="w-10 h-10" />
              <div className={`min-w-0 ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
                <p className="text-sm font-extrabold tracking-tight leading-none truncate">
                  {settings.portalName}
                </p>
                <p className="text-[10.5px] opacity-75 mt-1 truncate">
                  {settings.unitSubtitle}
                </p>
              </div>
            </div>
            {!sidebarCollapsed && (
              <button
                type="button"
                onClick={toggleSidebarCollapsed}
                className="hidden lg:inline-flex p-1.5 rounded-lg opacity-75 hover:opacity-100 hover:bg-[var(--sidebar-control-hover)] transition-colors cursor-pointer shrink-0"
                aria-label="Kecilkan menu kiri"
                title="Kecilkan menu kiri"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="lg:hidden p-1.5 rounded-lg hover:bg-[var(--sidebar-control-hover)]"
              aria-label="Tutup menu"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {sidebarCollapsed && (
            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              className="hidden lg:flex w-full items-center justify-center py-2 mb-2 rounded-xl bg-[var(--sidebar-control-bg)] hover:bg-[var(--sidebar-control-hover)] opacity-90 hover:opacity-100 transition-colors cursor-pointer"
              aria-label="Perluas menu kiri"
              title="Perluas menu kiri"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          )}

          {/* Nav Links */}
          <nav className="space-y-1">
            {visibleNav.map((item) => {
              const Icon = item.icon;
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  title={sidebarCollapsed ? item.label : undefined}
                  aria-label={item.label}
                  className={`w-full flex items-center ${
                    sidebarCollapsed ? 'gap-2.5 lg:justify-center lg:gap-0 lg:px-2' : 'gap-2.5'
                  } px-3 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    active
                      ? 'bg-[var(--accent)] text-white shadow-sm'
                      : 'opacity-80 hover:opacity-100 hover:bg-[var(--sidebar-control-hover)]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className={`truncate ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
                    {item.label}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Footer */}
        <div
          className={`${
            sidebarCollapsed ? 'p-4 lg:p-3' : 'p-4'
          } border-t border-[var(--sidebar-divider)] space-y-2 text-[11px]`}
        >
          <div
            className={`flex items-center justify-between opacity-80 ${
              sidebarCollapsed ? 'lg:hidden' : ''
            }`}
          >
            <span>Pembaruan</span>
            <span className="font-mono-num">{lastUpdated} WITA</span>
          </div>
          <button
            type="button"
            onClick={handleLockOrLogout}
            title={sidebarCollapsed ? 'Keluar / Kunci Portal' : undefined}
            aria-label="Keluar / Kunci Portal"
            className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl bg-[var(--sidebar-control-bg)] hover:bg-[var(--sidebar-control-hover)] font-semibold transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            <span className={sidebarCollapsed ? 'lg:hidden' : ''}>Keluar / Kunci Portal</span>
          </button>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="relative z-10 flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 border-b border-[var(--border-hairline)] bg-[var(--surface)] shadow-sm px-4 sm:px-6 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="lg:hidden p-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)] text-[var(--ink-primary)]"
                aria-label="Buka navigasi"
              >
                <Menu className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={toggleSidebarCollapsed}
                className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)] text-[var(--ink-primary)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)] transition-colors cursor-pointer"
                aria-label={sidebarCollapsed ? 'Perluas menu kiri' : 'Kecilkan menu kiri'}
                title={sidebarCollapsed ? 'Perluas menu kiri' : 'Kecilkan menu kiri agar tampilan lebih luas'}
              >
                {sidebarCollapsed ? (
                  <PanelLeftOpen className="w-4 h-4" />
                ) : (
                  <PanelLeftClose className="w-4 h-4" />
                )}
                <span className="text-[11px] font-semibold">
                  {sidebarCollapsed ? 'Luaskan Menu' : 'Kecilkan Menu'}
                </span>
              </button>
              <div>
                <p className="text-xs font-bold text-[var(--ink-primary)]">
                  {NAV_ITEMS.find((n) => n.id === view)?.label || 'Beranda'}
                </p>
                <p className="text-[11px] text-[var(--ink-muted)] hidden sm:block">
                  UPTD Puskesmas Sanga-Sanga · Sinkron {lastUpdated} WITA
                </p>
              </div>
            </div>

            <GlobalQuickSearch
              staffMode={staffMode}
              annual={annual}
              stokMonths={stokState.months}
              qcBlocks={qcState.blocks}
              portalLinks={portalLinks}
              onNavigate={handleNavigate}
              onNotify={notify}
            />

            <div className="flex flex-wrap items-center gap-2">
              {/* Theme Switcher */}
              <div
                className="inline-flex rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)] p-0.5 text-[11px] font-semibold"
                role="group"
                aria-label="Pilih Tema Tampilan"
              >
                <button
                  type="button"
                  onClick={() => setTheme('biru')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${
                    theme === 'biru'
                      ? 'bg-[var(--surface)] text-[var(--ink-primary)] shadow-xs'
                      : 'text-[var(--ink-muted)]'
                  }`}
                >
                  <Sun className="w-3 h-3" />
                  <span className="hidden sm:inline">Biru</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTheme('keramik')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${
                    theme === 'keramik'
                      ? 'bg-[var(--surface)] text-[var(--ink-primary)] shadow-xs'
                      : 'text-[var(--ink-muted)]'
                  }`}
                >
                  <Palette className="w-3 h-3" />
                  <span className="hidden sm:inline">Keramik</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTheme('malam')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${
                    theme === 'malam'
                      ? 'bg-[var(--surface)] text-[var(--ink-primary)] shadow-xs'
                      : 'text-[var(--ink-muted)]'
                  }`}
                >
                  <Moon className="w-3 h-3" />
                  <span className="hidden sm:inline">Malam</span>
                </button>
              </div>

              {/* Staff Mode Toggle */}
              <button
                type="button"
                onClick={() => {
                  const next = !staffMode;
                  setStaffMode(next);
                  if (!next && view === 'tasks') {
                    setView('home');
                  }
                  notify(next ? 'Mode Petugas aktif.' : 'Mode Publik aktif.');
                }}
                title={
                  staffMode
                    ? 'Mode Petugas aktif — klik untuk beralih ke Mode Publik'
                    : 'Mode Petugas nonaktif — klik untuk mengaktifkan Mode Petugas'
                }
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                  staffMode
                    ? 'border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border-hairline)] bg-[var(--surface)] text-[var(--ink-secondary)]'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span className="hidden md:inline">
                  {staffMode ? 'Mode Petugas' : 'Mode Publik'}
                </span>
              </button>

              {/* Quick Link to Add Spreadsheet Source */}
              <button
                type="button"
                onClick={() => requestOpenSettings('spreadsheet')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface)] text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--accent-soft)] cursor-pointer"
                title="Tambah atau kelola sumber Google Sheets"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span className="hidden md:inline">Sumber Sheet</span>
              </button>

              {/* Sync Button */}
              <button
                type="button"
                onClick={() => loadAllLive(true)}
                disabled={syncing}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface)] text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--surface-muted)] cursor-pointer disabled:opacity-50"
                title={
                  settings.autoSync
                    ? 'Sinkronkan sekarang (otomatis setiap 30 menit)'
                    : 'Sinkronkan ulang dari Google Sheets'
                }
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Sinkron</span>
              </button>
            </div>
          </div>
        </header>

        {/* Active View Content */}
        <main
          className={`flex-1 p-4 sm:p-6 w-full mx-auto transition-[max-width] duration-200 ${
            sidebarCollapsed ? 'max-w-[1680px]' : 'max-w-[1440px]'
          }`}
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={view}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
            >
              {view === 'home' && (
                <HomeView
                  annual={annual}
                  stokMonths={stokState.months}
                  mutuData={mutuState.data}
                  staffMode={staffMode}
                  settings={settings}
                  onNavigate={handleNavigate}
                />
              )}
              {view === 'ringkasan' && (
                <RingkasanView
                  annual={annual}
                  daily2026={daily2026}
                  monthly2026={monthly2026}
                  onRefresh={() => loadAllLive(true)}
                />
              )}
              {view === 'stok' && (
                <StokView
                  months={stokState.months}
                  live={stokState.live}
                  onNotify={notify}
                />
              )}
              {view === 'mutu' && (
                <MutuView
                  data={mutuState.data}
                  live={mutuState.live}
                  defaultTarget={settings.mutuTarget}
                />
              )}
              {view === 'kelurahan' && <KelurahanView data={kelurahan} />}
              {view === 'sdqc' && (
                <SdQcView
                  blocks={qcState.blocks}
                  live={qcState.live}
                  onRefresh={() => loadAllLive(true)}
                />
              )}
              {view === 'tasks' && <TasksView onNotify={notify} />}
              {view === 'links' && (
                <LinksView
                  links={portalLinks}
                  onOpenSettings={() => requestOpenSettings('tautan')}
                  onNotify={notify}
                />
              )}
              {view === 'pengaturan' && settingsUnlocked && (
                <PengaturanView
                  initialTab={settingsInitialTab}
                  settings={settings}
                  onUpdateSettings={setSettings}
                  theme={theme}
                  onChangeTheme={setTheme}
                  surfaceStyle={effectiveSurfaceStyle}
                  onChangeSurfaceStyle={(nextStyle) => {
                    applySurfaceDecision(nextStyle);
                    notify(
                      nextStyle === 'blend'
                        ? 'Tampilan menyatu background diterapkan.'
                        : 'Tampilan solid awal diterapkan.'
                    );
                  }}
                  staffMode={staffMode}
                  onChangeStaffMode={setStaffMode}
                  sources={sources}
                  onUpdateSources={setSources}
                  onSyncSources={(custom) => loadAllLive(true, custom)}
                  syncing={syncing}
                  portalLinks={portalLinks}
                  onUpdatePortalLinks={setPortalLinks}
                  onLockPortal={handleLockOrLogout}
                  onNotify={notify}
                />
              )}
              {(view === 'panduan' || view === 'tentang') && (
                <PanduanView section={view} serviceHours={settings.serviceHours} />
              )}
            </motion.div>
          </AnimatePresence>
        </main>

        {/* Footer */}
        <footer className="border-t border-[var(--border-hairline)] bg-[var(--surface)]/85 backdrop-blur-sm px-4 sm:px-6 lg:px-8 py-3.5">
          <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[var(--ink-muted)]">
              <span className="font-semibold text-[var(--ink-primary)]">
                PERMATA LAB
              </span>
              <span>·</span>
              <span>UPTD Puskesmas Sanga-Sanga</span>
              <span>·</span>
              <span>
                Aplikasi didesain oleh{' '}
                <strong className="text-[var(--accent)]">{APP_DESIGNER_CREDIT}</strong>
              </span>
            </div>
            <SocialLinksRow variant="compact" />
          </div>
        </footer>
      </div>

      {/* Application Login Gate & Portal Lock Modal */}
      <LoginModal
        open={!authenticated || loginOpen}
        lockedMode={!authenticated || lockedScreen}
        security={settings.security}
        heroKicker={settings.heroKicker}
        onUnlock={(_asStaff, remember) => {
          setAuthenticated(true);
          setLoginOpen(false);
          setLockedScreen(false);
          try {
            sessionStorage.setItem(AUTH_SESSION_KEY, '1');
            if (remember) {
              localStorage.setItem(AUTH_REMEMBER_KEY, '1');
            } else {
              localStorage.removeItem(AUTH_REMEMBER_KEY);
            }
          } catch {
            // ignore
          }
          notify(`Selamat datang, ${settings.security.username || DEFAULT_USERNAME}.`);
        }}
        onResetPassword={(newPw) => {
          setSettings((prev) => ({
            ...prev,
            security: {
              ...prev.security,
              passwordHash: sha256(newPw.trim()),
            },
          }));
          notify('Kata sandi baru berhasil disimpan.');
        }}
        onClose={() => {
          if (authenticated) setLoginOpen(false);
        }}
      />

      {/* Password Gate for Pengaturan & Sumber */}
      <SettingsLockModal
        open={authenticated && settingsGateOpen}
        passwordHash={settings.security.passwordHash}
        onSuccess={() => {
          setSettingsUnlocked(true);
          setSettingsGateOpen(false);
          setSettingsInitialTab(pendingSettingsTab);
          setView('pengaturan');
          notify('Akses Pengaturan dibuka.');
        }}
        onCancel={() => setSettingsGateOpen(false)}
      />

      {/* Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            className="fixed bottom-5 right-5 z-50 rounded-xl border border-[var(--border-hairline)] bg-[var(--ink-primary)] text-[var(--surface-solid)] px-4 py-2.5 text-xs font-semibold shadow-xl"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

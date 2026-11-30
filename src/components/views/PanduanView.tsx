import { Fragment, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Building2, ChevronDown, Clock, HelpCircle, PhoneCall, Share2, Sparkles } from 'lucide-react';
import { APP_DESIGNER_CREDIT, DEFAULT_APP_SETTINGS, PANDUAN_ITEMS } from '../../data/labData';
import { PuskesmasLogo } from '../PuskesmasLogo';
import { SocialLinksRow } from '../SocialLinksRow';

interface PanduanViewProps {
  section: 'panduan' | 'tentang';
  serviceHours?: string;
}

export function PanduanView({ section, serviceHours }: PanduanViewProps) {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const serviceHourLines = (serviceHours?.trim() || DEFAULT_APP_SETTINGS.serviceHours || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (section === 'tentang') {
    return (
      <div className="space-y-5">
        <div>
          <h1 className="text-xl font-bold text-[var(--ink-primary)]">
            Tentang Laboratorium UPTD Puskesmas Sanga-Sanga
          </h1>
          <p className="text-xs text-[var(--ink-muted)] mt-0.5">
            Informasi Profil Layanan, Jam Operasional &amp; Dukungan Sistem Portal
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface)] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <PuskesmasLogo sizeClass="w-12 h-12" />
            <div>
              <p className="text-sm font-bold text-[var(--ink-primary)]">
                <span className="text-[var(--accent)]">PERMATA LAB</span>
                <span className="mx-1.5 font-normal text-[var(--ink-muted)]">—</span>
                <span>Permudah Mendapatkan Data Laboratorium</span>
              </p>
              <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
                UPTD Puskesmas Sanga-Sanga · Kabupaten Kutai Kartanegara, Kalimantan Timur
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface)] p-5 space-y-2.5">
            <span className="w-9 h-9 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center">
              <Building2 className="w-4 h-4" />
            </span>
            <h2 className="text-sm font-bold text-[var(--ink-primary)]">Identitas Unit</h2>
            <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
              <strong>PERMATA LAB</strong> (<em>Permudah Mendapatkan Data Laboratorium</em>) adalah portal resmi Unit Pelayanan Teknis Daerah (UPTD) Puskesmas Sanga-Sanga, Kabupaten Kutai Kartanegara, Kalimantan Timur untuk menghimpun rekap analitik, stok reagensia, mutu waktu tunggu, serta kontrol QC harian.
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface)] p-5 space-y-2.5">
            <span className="w-9 h-9 rounded-xl bg-emerald-500/12 text-emerald-600 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </span>
            <h2 className="text-sm font-bold text-[var(--ink-primary)]">Jam Pelayanan Spesimen</h2>
            <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
              {serviceHourLines.map((line, index) => (
                <Fragment key={`${index}-${line}`}>
                  {index > 0 && <br />}
                  {line}
                </Fragment>
              ))}
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface)] p-5 space-y-2.5">
            <span className="w-9 h-9 rounded-xl bg-violet-500/12 text-violet-600 flex items-center justify-center">
              <PhoneCall className="w-4 h-4" />
            </span>
            <h2 className="text-sm font-bold text-[var(--ink-primary)]">Koordinasi Internal</h2>
            <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
              Koordinator Laboratorium: <br />
              <span className="font-mono-num text-[var(--ink-primary)] font-semibold">
                labpkmsangasanga@gmail.com
              </span>
              <br />
              Gunakan Mode Petugas untuk mengakses daftar tautan internal, logbook alat, dan manajemen tugas lab.
            </p>
          </div>
        </div>

        {/* Media Sosial Resmi Puskesmas */}
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface)] p-5 space-y-3">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
              <Share2 className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-[var(--ink-primary)]">
                Media Sosial Resmi UPTD Puskesmas Sanga-Sanga
              </h2>
              <p className="text-xs text-[var(--ink-muted)]">
                Ikuti informasi layanan, edukasi kesehatan, dan kegiatan resmi Puskesmas
              </p>
            </div>
          </div>
          <SocialLinksRow variant="cards" />
        </div>

        {/* Kredit Desainer Aplikasi */}
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface)] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-xl bg-amber-500/12 text-amber-600 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </span>
            <div>
              <p className="text-xs font-bold text-[var(--ink-primary)]">
                Desain &amp; Pengembangan Portal
              </p>
              <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
                Aplikasi PERMATA LAB didesain oleh{' '}
                <strong className="text-[var(--accent)]">{APP_DESIGNER_CREDIT}</strong>
              </p>
            </div>
          </div>
          <span className="text-[11px] font-medium text-[var(--ink-muted)]">
            UPTD Puskesmas Sanga-Sanga · 2026
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-[var(--ink-primary)]">
          Panduan &amp; FAQ Portal PERMATA LAB
        </h1>
        <p className="text-xs text-[var(--ink-muted)] mt-0.5">
          Permudah Mendapatkan Data Laboratorium · Petunjuk fitur grafik interaktif, mode petugas, dan manajemen data
        </p>
      </div>

      <div className="space-y-2.5">
        {PANDUAN_ITEMS.map((item, idx) => {
          const isOpen = openIdx === idx;
          return (
            <div
              key={item.t}
              className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface)] overflow-hidden"
            >
              <button
                type="button"
                onClick={() => setOpenIdx(isOpen ? null : idx)}
                className="w-full flex items-center justify-between gap-3 px-5 py-4 text-left cursor-pointer hover:bg-[var(--surface-muted)]/50 transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  <HelpCircle className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <span className="text-sm font-bold text-[var(--ink-primary)]">{item.t}</span>
                </div>
                <ChevronDown
                  className={`w-4 h-4 text-[var(--ink-muted)] transition-transform ${
                    isOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="overflow-hidden"
                  >
                    <p className="px-5 pb-4 pt-1 text-xs text-[var(--ink-secondary)] leading-relaxed border-t border-[var(--border-hairline)]">
                      {item.b}
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>
    </div>
  );
}

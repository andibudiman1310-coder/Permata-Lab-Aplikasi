import { FormEvent, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Eye, EyeOff, Lock, ShieldCheck, X } from 'lucide-react';
import { sha256 } from '../../data/labData';

interface SettingsLockModalProps {
  open: boolean;
  passwordHash: string;
  onSuccess: () => void;
  onCancel: () => void;
}

export function SettingsLockModal({
  open,
  passwordHash,
  onSuccess,
  onCancel,
}: SettingsLockModalProps) {
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setPassword('');
      setShowPw(false);
      setError('');
      const t = window.setTimeout(() => inputRef.current?.focus(), 60);
      return () => window.clearTimeout(t);
    }
  }, [open]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = password.trim();
    if (!trimmed) {
      setError('Masukkan kata sandi terlebih dahulu.');
      return;
    }
    if (sha256(trimmed) !== passwordHash) {
      setError('Kata sandi tidak cocok. Gunakan kata sandi yang sama untuk masuk aplikasi.');
      return;
    }
    setError('');
    setPassword('');
    onSuccess();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4"
          onClick={onCancel}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.2 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-sm rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-solid)] p-6 shadow-2xl"
          >
            <button
              type="button"
              onClick={onCancel}
              aria-label="Tutup verifikasi pengaturan"
              className="absolute right-4 top-4 p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--surface-muted)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex flex-col items-center text-center mb-5">
              <div className="w-12 h-12 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center mb-3">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <h2 className="text-base font-bold text-[var(--ink-primary)]">
                Akses Menu Pengaturan
              </h2>
              <p className="text-xs text-[var(--ink-muted)] mt-1 leading-relaxed">
                Masukkan kata sandi aplikasi untuk membuka Pengaturan &amp; Sumber Data.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label
                  htmlFor="settings-gate-password"
                  className="block text-[11px] font-semibold text-[var(--ink-secondary)] mb-1"
                >
                  Kata Sandi
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={inputRef}
                    id="settings-gate-password"
                    type={showPw ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="Masukkan kata sandi masuk aplikasi"
                    autoComplete="current-password"
                    className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)] pl-9 pr-10 py-2.5 text-xs text-[var(--ink-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((s) => !s)}
                    aria-label={showPw ? 'Sembunyikan sandi' : 'Lihat sandi'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
                  >
                    {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <p className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                  {error}
                </p>
              )}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={onCancel}
                  className="flex-1 py-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)] text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-[var(--accent)] text-white text-xs font-semibold hover:opacity-90 cursor-pointer"
                >
                  Buka Pengaturan
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

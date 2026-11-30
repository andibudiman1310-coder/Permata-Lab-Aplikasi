import { FormEvent, useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Send,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import {
  ADMIN_EMAIL,
  ALT_SEC_ANSWER_HASH,
  APP_DESIGNER_CREDIT,
  DEFAULT_SECURITY_QUESTION,
  DEFAULT_USERNAME,
  RECOVERY_HASH,
  SEC_ANSWER_HASH,
  sha256,
} from '../../data/labData';
import { PortalSecuritySettings } from '../../types/lab';
import { SocialLinksRow } from '../SocialLinksRow';
import { PuskesmasLogo } from '../PuskesmasLogo';

interface LoginModalProps {
  open: boolean;
  lockedMode: boolean;
  security: PortalSecuritySettings;
  heroKicker?: string;
  onUnlock: (asStaff?: boolean, remember?: boolean) => void;
  onResetPassword: (newPassword: string) => void;
  onClose?: () => void;
}

type ModalScreen = 'login' | 'forgot';
type ForgotTab = 'email' | 'recovery';

function maskEmailHint(email: string): string {
  const parts = (email || '').split('@');
  if (parts.length !== 2) return '***';
  const [local, domain] = parts;
  const vis = local.slice(0, Math.min(2, local.length));
  return `${vis}${'*'.repeat(Math.max(2, local.length - vis.length))}@${domain}`;
}

export function LoginModal({
  open,
  lockedMode,
  security,
  heroKicker,
  onUnlock,
  onResetPassword,
  onClose,
}: LoginModalProps) {
  const expectedUsername = (security.username || DEFAULT_USERNAME).trim();
  const registeredEmail = (security.recoveryEmail || ADMIN_EMAIL).trim();

  const [screen, setScreen] = useState<ModalScreen>('login');
  const [forgotTab, setForgotTab] = useState<ForgotTab>('email');

  // Login state
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [briefcaseOpen, setBriefcaseOpen] = useState(false);

  // Forgot via Email OTP state
  const [resetEmail, setResetEmail] = useState('');
  const [sendingEmail, setSendingEmail] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [resetId, setResetId] = useState<string | null>(null);
  const [emailStatusNote, setEmailStatusNote] = useState('');
  const [emailNotConfigured, setEmailNotConfigured] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [newEmailPw, setNewEmailPw] = useState('');
  const [confirmEmailPw, setConfirmEmailPw] = useState('');
  const [showNewPw, setShowNewPw] = useState(false);

  // Forgot via Security Question / Recovery Code state
  const [secAnswer, setSecAnswer] = useState('');
  const [recCode, setRecCode] = useState('');
  const [recNewPw, setRecNewPw] = useState('');
  const [recConfirmPw, setRecConfirmPw] = useState('');

  useEffect(() => {
    if (!open) {
      setError('');
      setScreen('login');
      setResetId(null);
      setEmailNotConfigured(false);
      setEmailStatusNote('');
    }
  }, [open]);

  const handleLoginSubmit = (e: FormEvent) => {
    e.preventDefault();
    setSuccessMsg('');
    const userInput = username.trim().toLowerCase();
    const passInput = password.trim();

    if (!userInput) {
      setError('Masukkan username aplikasi terlebih dahulu.');
      return;
    }
    if (userInput !== expectedUsername.toLowerCase()) {
      setError('Username tidak terdaftar. Periksa kembali username Anda.');
      return;
    }
    if (!passInput || sha256(passInput) !== security.passwordHash) {
      setError('Kata sandi tidak cocok. Klik "Lupa kata sandi?" untuk mengatur ulang.');
      return;
    }

    setError('');
    setBriefcaseOpen(true);
    window.setTimeout(() => {
      setBriefcaseOpen(false);
      setPassword('');
      onUnlock(true, remember);
    }, 420);
  };

  const handleRequestEmailOtp = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setEmailNotConfigured(false);
    setEmailStatusNote('');

    const target = resetEmail.trim().toLowerCase();
    if (!target) {
      setError('Masukkan alamat email pemulihan terlebih dahulu.');
      return;
    }

    setSendingEmail(true);
    try {
      const res = await fetch('/api/auth/request-reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: target,
          expectedEmail: registeredEmail,
          username: expectedUsername,
          emailWebhookUrl: security.emailWebhookUrl || '',
        }),
      });
      const data = await res.json();
      if (!res.ok || data.ok === false) {
        setError(data.message || 'Gagal memproses permintaan reset email.');
        return;
      }
      if (data.sent && data.resetId) {
        setResetId(data.resetId);
        setEmailStatusNote(data.message);
      } else {
        setEmailNotConfigured(true);
        setEmailStatusNote(
          data.message ||
            'Pengiriman email otomatis belum dikonfigurasi pada server portal.'
        );
      }
    } catch {
      setEmailNotConfigured(true);
      setEmailStatusNote(
        'Layanan email server tidak dapat dijangkau saat ini. Gunakan metode alternatif di bawah.'
      );
    } finally {
      setSendingEmail(false);
    }
  };

  const handleVerifyEmailOtp = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (!resetId) return;
    if (!otpCode.trim()) {
      setError('Masukkan kode verifikasi 6 digit dari email Anda.');
      return;
    }
    if (newEmailPw.trim().length < 6) {
      setError('Kata sandi baru minimal 6 karakter.');
      return;
    }
    if (newEmailPw.trim() !== confirmEmailPw.trim()) {
      setError('Konfirmasi kata sandi baru tidak cocok.');
      return;
    }

    setVerifyingOtp(true);
    try {
      const res = await fetch('/api/auth/verify-reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resetId,
          code: otpCode.trim(),
          newPassword: newEmailPw.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.verified) {
        setError(data.message || 'Kode verifikasi tidak valid.');
        return;
      }

      onResetPassword(newEmailPw.trim());
      setUsername(expectedUsername);
      setPassword('');
      setResetId(null);
      setOtpCode('');
      setNewEmailPw('');
      setConfirmEmailPw('');
      setResetEmail('');
      setEmailStatusNote('');
      setScreen('login');
      setSuccessMsg('Kata sandi baru berhasil disimpan melalui email. Silakan masuk.');
    } catch {
      setError('Gagal menghubungi server untuk verifikasi kode OTP.');
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleRecoveryFallback = (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const ansClean = secAnswer.trim().toLowerCase();
    const aHash = ansClean ? sha256(ansClean) : '';
    const cClean = recCode.trim();
    const cHash = cClean ? sha256(cClean) : '';
    const cUpperHash = cClean ? sha256(cClean.toUpperCase()) : '';

    const answerMatch =
      Boolean(aHash) &&
      (aHash === security.securityAnswerHash ||
        (security.securityAnswerHash === SEC_ANSWER_HASH && aHash === ALT_SEC_ANSWER_HASH));

    const codeMatch =
      Boolean(cHash) &&
      (cHash === security.recoveryHash ||
        (security.recoveryHash === RECOVERY_HASH && cUpperHash === RECOVERY_HASH));

    if (!answerMatch && !codeMatch) {
      setError(`Jawaban atau kode pemulihan tidak cocok. Hubungi ${registeredEmail}.`);
      return;
    }

    const nextPw = recNewPw.trim();
    if (nextPw || recConfirmPw.trim()) {
      if (nextPw.length < 6) {
        setError('Kata sandi baru minimal 6 karakter.');
        return;
      }
      if (nextPw !== recConfirmPw.trim()) {
        setError('Konfirmasi kata sandi baru tidak cocok.');
        return;
      }
      onResetPassword(nextPw);
      setUsername(expectedUsername);
      setPassword('');
      setSecAnswer('');
      setRecCode('');
      setRecNewPw('');
      setRecConfirmPw('');
      setScreen('login');
      setSuccessMsg('Kata sandi baru berhasil diperbarui. Silakan masuk dengan sandi baru.');
      return;
    }

    setSecAnswer('');
    setRecCode('');
    setScreen('login');
    onUnlock(true, false);
  };

  const mailtoResetHref = `mailto:${encodeURIComponent(
    registeredEmail
  )}?subject=${encodeURIComponent(
    `[PERMATA LAB] Permintaan Reset Kata Sandi (${expectedUsername})`
  )}&body=${encodeURIComponent(
    `Halo Admin PERMATA LAB,\n\nSaya meminta pengaturan ulang kata sandi baru untuk akun:\nUsername: ${expectedUsername}\nUnit: UPTD Puskesmas Sanga-Sanga\n\nTerima kasih.`
  )}`;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/32 backdrop-blur-[2px] p-4 overflow-y-auto"
        >
          <motion.div
            initial={{ scale: 0.95, opacity: 0, y: 12 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.95, opacity: 0, y: 12 }}
            transition={{ duration: 0.22 }}
            className="relative w-full max-w-md rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-solid)] p-6 shadow-[0_24px_60px_-12px_rgba(11,31,68,0.45)] my-auto"
          >
            {!lockedMode && onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup dialog"
                className="absolute right-4 top-4 p-1.5 rounded-lg text-[var(--ink-muted)] hover:bg-[var(--surface-muted)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}

            {/* Puskesmas Sanga-sanga Emblem & Animated Medical Icon */}
            <div className="flex flex-col items-center text-center mb-5">
              <div className="flex items-center justify-center gap-3 mb-3">
                <PuskesmasLogo sizeClass="w-14 h-14" />
                <motion.svg
                  viewBox="0 0 120 84"
                  className="w-20 h-14"
                  animate={{ y: [0, -3, 0] }}
                  transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
                >
                  <rect
                    x="18"
                    y="34"
                    width="84"
                    height="40"
                    rx="8"
                    fill="var(--accent-soft)"
                    stroke="var(--accent)"
                    strokeWidth="2.2"
                  />
                  <motion.path
                    d="M 45 34 L 45 24 Q 45 19 50 19 L 70 19 Q 75 19 75 24 L 75 34"
                    fill="none"
                    stroke="var(--accent)"
                    strokeWidth="2.5"
                    animate={briefcaseOpen ? { y: -4 } : { y: 0 }}
                  />
                  <motion.rect
                    x="16"
                    y="32"
                    width="88"
                    height="15"
                    rx="6"
                    fill="var(--accent)"
                    animate={briefcaseOpen ? { rotate: -14, y: -6 } : { rotate: 0, y: 0 }}
                    style={{ transformOrigin: '18px 34px' }}
                  />
                  <rect x="56" y="48" width="8" height="20" rx="2" fill="var(--accent)" />
                  <rect x="50" y="54" width="20" height="8" rx="2" fill="var(--accent)" />
                </motion.svg>
              </div>

              <h2 className="text-lg font-bold text-[var(--ink-primary)]">
                {screen === 'login'
                  ? lockedMode
                    ? 'Masuk ke Portal PERMATA LAB'
                    : 'Verifikasi Akun Petugas'
                  : 'Lupa & Atur Ulang Kata Sandi'}
              </h2>
              <p className="text-xs font-semibold text-[var(--accent)] mt-0.5">
                Permudah Mendapatkan Data Laboratorium
              </p>
              <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                {heroKicker || 'UPTD Puskesmas Sanga-Sanga · Laboratorium Kesehatan Masyarakat'}
              </p>
            </div>

            {successMsg && (
              <div className="mb-3 flex items-start gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            {screen === 'login' ? (
              <form onSubmit={handleLoginSubmit} className="space-y-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--ink-secondary)] mb-1">
                    Username
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Masukkan username (permatalab2026)"
                      autoComplete="username"
                      className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)] pl-9 pr-3 py-2.5 text-xs text-[var(--ink-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[var(--ink-secondary)] mb-1">
                    Kata Sandi
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPw ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Masukkan kata sandi"
                      autoComplete="current-password"
                      className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)] pl-9 pr-10 py-2.5 text-xs text-[var(--ink-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPw((s) => !s)}
                      aria-label="Tampilkan sandi"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[var(--ink-muted)] cursor-pointer"
                    >
                      {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <label className="flex items-center gap-2 text-[11px] text-[var(--ink-secondary)] cursor-pointer select-none pt-0.5">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                    className="accent-[var(--accent)] cursor-pointer"
                  />
                  <span>Ingat login di perangkat ini</span>
                </label>

                {error && <p className="text-xs text-rose-600 font-medium">{error}</p>}

                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[var(--accent)] text-white text-xs font-semibold hover:opacity-90 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Masuk Aplikasi</span>
                </button>

                <div className="flex items-center justify-between pt-1 text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      setScreen('forgot');
                      setForgotTab('email');
                      setError('');
                      setSuccessMsg('');
                    }}
                    className="text-[var(--accent)] font-semibold hover:underline cursor-pointer"
                  >
                    Lupa kata sandi?
                  </button>
                  {!lockedMode && onClose && (
                    <button
                      type="button"
                      onClick={onClose}
                      className="text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
                    >
                      Batal
                    </button>
                  )}
                </div>
              </form>
            ) : (
              <div className="space-y-3">
                {/* Method Switcher */}
                <div className="grid grid-cols-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)] p-1 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => {
                      setForgotTab('email');
                      setError('');
                    }}
                    className={`py-1.5 rounded-lg transition-colors cursor-pointer ${
                      forgotTab === 'email'
                        ? 'bg-[var(--surface)] text-[var(--ink-primary)] shadow-xs'
                        : 'text-[var(--ink-muted)]'
                    }`}
                  >
                    Reset via Email
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setForgotTab('recovery');
                      setError('');
                    }}
                    className={`py-1.5 rounded-lg transition-colors cursor-pointer ${
                      forgotTab === 'recovery'
                        ? 'bg-[var(--surface)] text-[var(--ink-primary)] shadow-xs'
                        : 'text-[var(--ink-muted)]'
                    }`}
                  >
                    Kode Pemulihan
                  </button>
                </div>

                {forgotTab === 'email' ? (
                  !resetId ? (
                    <form onSubmit={handleRequestEmailOtp} className="space-y-3">
                      <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)]/60 p-3 text-[11px] text-[var(--ink-secondary)] space-y-1">
                        <p className="font-semibold text-[var(--ink-primary)]">
                          Kirim Kode OTP Reset Password ke Email
                        </p>
                        <p>
                          Email terdaftar:{' '}
                          <span className="font-mono-num font-bold text-[var(--ink-primary)]">
                            {maskEmailHint(registeredEmail)}
                          </span>
                        </p>
                      </div>

                      <div className="relative">
                        <Mail className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="email"
                          value={resetEmail}
                          onChange={(e) => setResetEmail(e.target.value)}
                          placeholder="Ketik alamat email pemulihan"
                          className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)] pl-9 pr-3 py-2.5 text-xs text-[var(--ink-primary)]"
                        />
                      </div>

                      {emailNotConfigured && (
                        <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-[11px] text-amber-800 dark:text-amber-300 space-y-2">
                          <p className="font-semibold">{emailStatusNote}</p>
                          <p>
                            Aktifkan pengiriman otomatis via SMTP / Resend di konfigurasi server atau Google Apps Script Webhook di{' '}
                            <strong>Pengaturan → Kunci &amp; Keamanan</strong>, atau gunakan opsi langsung:
                          </p>
                          <div className="flex flex-wrap gap-2 pt-0.5">
                            <a
                              href={mailtoResetHref}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--surface)] border border-[var(--border-hairline)] font-semibold text-[var(--ink-primary)] hover:bg-[var(--accent-soft)]"
                            >
                              <Mail className="w-3 h-3" />
                              <span>Kirim via Aplikasi Email</span>
                            </a>
                            <button
                              type="button"
                              onClick={() => {
                                setForgotTab('recovery');
                                setError('');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--accent)] text-white font-semibold cursor-pointer"
                            >
                              <KeyRound className="w-3 h-3" />
                              <span>Atur Sandi Baru Sekarang</span>
                            </button>
                          </div>
                        </div>
                      )}

                      {error && <p className="text-xs text-rose-600 font-medium">{error}</p>}

                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setScreen('login');
                            setError('');
                          }}
                          className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl border border-[var(--border-hairline)] text-xs font-semibold text-[var(--ink-secondary)] cursor-pointer"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                          <span>Kembali</span>
                        </button>
                        <button
                          type="submit"
                          disabled={sendingEmail}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-[var(--accent)] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>{sendingEmail ? 'Mengirim...' : 'Kirim Kode Reset Email'}</span>
                        </button>
                      </div>
                    </form>
                  ) : (
                    <form onSubmit={handleVerifyEmailOtp} className="space-y-3">
                      <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 text-[11px] text-emerald-800 dark:text-emerald-300">
                        {emailStatusNote}
                      </div>

                      <input
                        type="text"
                        inputMode="numeric"
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value)}
                        placeholder="Masukkan kode verifikasi 6 digit"
                        className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)] px-3 py-2 text-xs font-mono-num tracking-widest text-center text-[var(--ink-primary)]"
                      />

                      <div className="relative">
                        <Lock className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type={showNewPw ? 'text' : 'password'}
                          value={newEmailPw}
                          onChange={(e) => setNewEmailPw(e.target.value)}
                          placeholder="Kata sandi baru (min. 6 karakter)"
                          className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)] pl-9 pr-9 py-2 text-xs text-[var(--ink-primary)]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewPw((s) => !s)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[var(--ink-muted)] cursor-pointer"
                        >
                          {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>

                      <input
                        type={showNewPw ? 'text' : 'password'}
                        value={confirmEmailPw}
                        onChange={(e) => setConfirmEmailPw(e.target.value)}
                        placeholder="Ulangi kata sandi baru"
                        className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)] px-3 py-2 text-xs text-[var(--ink-primary)]"
                      />

                      {error && <p className="text-xs text-rose-600 font-medium">{error}</p>}

                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setResetId(null);
                            setError('');
                          }}
                          className="px-3 py-2 rounded-xl border border-[var(--border-hairline)] text-xs font-semibold text-[var(--ink-secondary)] cursor-pointer"
                        >
                          Kirim Ulang
                        </button>
                        <button
                          type="submit"
                          disabled={verifyingOtp}
                          className="flex-1 py-2 rounded-xl bg-[var(--accent)] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                          {verifyingOtp ? 'Memverifikasi...' : 'Simpan Password Baru'}
                        </button>
                      </div>
                    </form>
                  )
                ) : (
                  <form onSubmit={handleRecoveryFallback} className="space-y-3">
                    <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)]/70 p-3 text-xs space-y-1">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                        Pertanyaan Keamanan
                      </p>
                      <p className="font-semibold text-[var(--ink-primary)]">
                        {security.securityQuestion || DEFAULT_SECURITY_QUESTION}
                      </p>
                    </div>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={secAnswer}
                        onChange={(e) => setSecAnswer(e.target.value)}
                        placeholder="Jawaban keamanan"
                        className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)] pl-9 pr-3 py-2 text-xs text-[var(--ink-primary)]"
                      />
                    </div>
                    <input
                      type="password"
                      value={recCode}
                      onChange={(e) => setRecCode(e.target.value)}
                      placeholder="Atau kode pemulihan darurat"
                      className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)] px-3 py-2 text-xs text-[var(--ink-primary)]"
                    />

                    <div className="pt-1 border-t border-[var(--border-hairline)] space-y-2">
                      <p className="text-[11px] font-semibold text-[var(--ink-secondary)]">
                        Atur Kata Sandi Baru (Opsional — isi untuk langsung mengganti sandi)
                      </p>
                      <input
                        type="password"
                        value={recNewPw}
                        onChange={(e) => setRecNewPw(e.target.value)}
                        placeholder="Kata sandi baru (min. 6 karakter)"
                        className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)] px-3 py-2 text-xs text-[var(--ink-primary)]"
                      />
                      <input
                        type="password"
                        value={recConfirmPw}
                        onChange={(e) => setRecConfirmPw(e.target.value)}
                        placeholder="Konfirmasi kata sandi baru"
                        className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)] px-3 py-2 text-xs text-[var(--ink-primary)]"
                      />
                    </div>

                    {error && <p className="text-xs text-rose-600 font-medium">{error}</p>}

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setScreen('login');
                          setError('');
                        }}
                        className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl border border-[var(--border-hairline)] text-xs font-semibold text-[var(--ink-secondary)] cursor-pointer"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Kembali</span>
                      </button>
                      <button
                        type="submit"
                        className="flex-1 py-2 rounded-xl bg-[var(--accent)] text-white text-xs font-semibold cursor-pointer"
                      >
                        {recNewPw.trim() ? 'Pulihkan & Simpan Sandi Baru' : 'Pulihkan Akses'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            <div className="mt-4 pt-3 border-t border-[var(--border-hairline)] flex flex-col items-center gap-2 text-center">
              <SocialLinksRow variant="compact" />
              <p className="text-[11px] text-[var(--ink-muted)]">
                Aplikasi didesain oleh{' '}
                <span className="font-semibold text-[var(--ink-primary)]">
                  {APP_DESIGNER_CREDIT}
                </span>
              </p>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

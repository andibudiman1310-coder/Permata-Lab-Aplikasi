import { ExternalLink } from 'lucide-react';
import { PUSKESMAS_SOCIALS, SocialMediaLink } from '../data/labData';

interface SocialLinksRowProps {
  variant?: 'compact' | 'cards';
}

function SocialBrandIcon({ id }: { id: SocialMediaLink['id'] }) {
  if (id === 'instagram') {
    return (
      <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <rect x="2.5" y="2.5" width="19" height="19" rx="5.5" />
        <circle cx="12" cy="12" r="4.2" />
        <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (id === 'youtube') {
    return (
      <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" fill="currentColor" aria-hidden="true">
        <path d="M23 7.5a3 3 0 0 0-2.1-2.1C19 4.9 12 4.9 12 4.9s-7 0-8.9.5A3 3 0 0 0 1 7.5 31.3 31.3 0 0 0 .5 12c0 1.6.2 3.1.5 4.5a3 3 0 0 0 2.1 2.1c1.9.5 8.9.5 8.9.5s7 0 8.9-.5a3 3 0 0 0 2.1-2.1c.3-1.4.5-2.9.5-4.5 0-1.6-.2-3.1-.5-4.5ZM9.7 15.1V8.9l5.9 3.1-5.9 3.1Z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" fill="currentColor" aria-hidden="true">
      <path d="M13.5 22v-8.2h2.7l.4-3.2h-3.1V8.6c0-.9.3-1.6 1.6-1.6h1.7V4.1c-.3 0-1.3-.1-2.5-.1-2.5 0-4.1 1.5-4.1 4.2v2.4H7.5v3.2h2.7V22h3.3Z" />
    </svg>
  );
}

const ACCENT_MAP: Record<SocialMediaLink['id'], string> = {
  instagram: 'text-pink-600 dark:text-pink-400 bg-pink-500/12 border-pink-500/25 hover:border-pink-500/50',
  youtube: 'text-rose-600 dark:text-rose-400 bg-rose-500/12 border-rose-500/25 hover:border-rose-500/50',
  facebook: 'text-blue-600 dark:text-blue-400 bg-blue-500/12 border-blue-500/25 hover:border-blue-500/50',
};

export function SocialLinksRow({ variant = 'compact' }: SocialLinksRowProps) {
  if (variant === 'cards') {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {PUSKESMAS_SOCIALS.map((soc) => (
          <a
            key={soc.id}
            href={soc.href}
            target="_blank"
            rel="noopener noreferrer"
            className="group flex items-center justify-between gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-muted)]/60 hover:bg-[var(--accent-soft)]/50 hover:border-[var(--accent)]/45 p-3.5 transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${ACCENT_MAP[soc.id]}`}
              >
                <SocialBrandIcon id={soc.id} />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[var(--ink-primary)] truncate">
                  {soc.name}
                </p>
                <p className="text-[11px] text-[var(--ink-muted)] truncate">
                  {soc.handle}
                </p>
              </div>
            </div>
            <ExternalLink className="w-3.5 h-3.5 text-[var(--ink-muted)] group-hover:text-[var(--accent)] shrink-0" />
          </a>
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {PUSKESMAS_SOCIALS.map((soc) => (
        <a
          key={soc.id}
          href={soc.href}
          target="_blank"
          rel="noopener noreferrer"
          title={`${soc.name} UPTD Puskesmas Sanga-Sanga (${soc.handle})`}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors ${ACCENT_MAP[soc.id]}`}
        >
          <SocialBrandIcon id={soc.id} />
          <span>{soc.name}</span>
        </a>
      ))}
    </div>
  );
}

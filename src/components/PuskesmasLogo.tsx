import { useState } from 'react';
import { Activity } from 'lucide-react';

interface PuskesmasLogoProps {
  sizeClass?: string;
  className?: string;
}

export function PuskesmasLogo({
  sizeClass = 'w-10 h-10',
  className = '',
}: PuskesmasLogoProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`${sizeClass} rounded-full bg-[var(--accent)] text-white flex items-center justify-center shrink-0 shadow-sm ${className}`}
      >
        <Activity className="w-5 h-5" />
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-full overflow-hidden bg-white ring-1 ring-emerald-500/35 flex items-center justify-center shrink-0 shadow-sm ${className}`}
    >
      <img
        src="/assets/aistudio/LOGO_PKM_SANGASANGA_91572fc9.png"
        alt="Logo UPTD Puskesmas Sanga-Sanga"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover scale-[1.06]"
      />
    </div>
  );
}

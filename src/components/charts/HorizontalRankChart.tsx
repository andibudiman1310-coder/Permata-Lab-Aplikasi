import { motion } from 'motion/react';
import { fmtID } from '../../data/labData';

export interface RankBarItem {
  id: string;
  label: string;
  value: number;
  sublabel?: string;
  color?: string;
}

interface HorizontalRankChartProps {
  items: RankBarItem[];
  unit?: string;
  selectedId?: string | null;
  onSelectItem?: (id: string) => void;
  showPercentage?: boolean;
  emptyText?: string;
}

export function HorizontalRankChart({
  items,
  unit = '',
  selectedId = null,
  onSelectItem,
  showPercentage = true,
  emptyText = 'Tidak ada data untuk ditampilkan.',
}: HorizontalRankChartProps) {
  const maxVal = Math.max(...items.map((i) => i.value), 1);
  const total = items.reduce((a, b) => a + b.value, 0);

  if (!items.length) {
    return <p className="text-xs text-[var(--ink-muted)] py-6 text-center">{emptyText}</p>;
  }

  return (
    <div className="space-y-2 w-full">
      {items.map((item, idx) => {
        const pctOfMax = Math.max(2, (item.value / maxVal) * 100);
        const pctTotal = total > 0 ? Math.round((item.value / total) * 1000) / 10 : 0;
        const isSelected = selectedId === item.id;
        const dimmed = selectedId !== null && !isSelected;
        const barCol = item.color || 'var(--accent)';
        const InteractiveTag = onSelectItem ? 'button' : 'div';
        const isTop3 = idx < 3;

        return (
          <InteractiveTag
            key={item.id}
            {...(onSelectItem
              ? {
                  type: 'button' as const,
                  onClick: () => onSelectItem(item.id),
                }
              : {})}
            className={`group w-full text-left rounded-xl px-3 py-2 transition-all border ${
              onSelectItem ? 'cursor-pointer hover:bg-[var(--surface-muted)]/75 hover:border-[var(--border-hairline)]' : ''
            } ${
              isSelected
                ? 'bg-[var(--accent-soft)] border-[var(--accent)]/40 shadow-2xs'
                : 'border-transparent'
            } ${dimmed ? 'opacity-60 hover:opacity-95' : 'opacity-100'}`}
          >
            <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`inline-flex items-center justify-center w-5 h-5 rounded-md font-mono-num text-[10.5px] font-bold shrink-0 ${
                    isSelected
                      ? 'bg-[var(--accent)] text-white'
                      : isTop3
                      ? 'bg-[var(--surface-muted)] text-[var(--ink-primary)] border border-[var(--border-hairline)]'
                      : 'text-[var(--ink-muted)]'
                  }`}
                >
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <span
                  className={`truncate font-medium ${
                    isSelected ? 'text-[var(--accent)] font-semibold' : 'text-[var(--ink-primary)]'
                  }`}
                >
                  {item.label}
                </span>
                {item.sublabel && (
                  <span className="text-[11px] text-[var(--ink-muted)] shrink-0 hidden sm:inline">
                    · {item.sublabel}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0 font-mono-num">
                <span className="font-bold text-[var(--ink-primary)]">
                  {fmtID(item.value)}
                  {unit}
                </span>
                {showPercentage && (
                  <span className="text-[11px] font-semibold text-[var(--ink-secondary)] w-11 text-right">
                    {pctTotal}%
                  </span>
                )}
              </div>
            </div>

            {/* Modern Track with Milestone Guides & Gradient Bar */}
            <div className="relative h-3 w-full rounded-md bg-[var(--surface-muted)] overflow-hidden">
              {/* Subtle 25 / 50 / 75% reference ticks */}
              <div className="pointer-events-none absolute inset-y-0 left-1/4 w-px bg-[var(--border-hairline)] opacity-60" />
              <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-[var(--border-hairline)] opacity-60" />
              <div className="pointer-events-none absolute inset-y-0 left-3/4 w-px bg-[var(--border-hairline)] opacity-60" />

              <motion.div
                className="relative h-full rounded-md overflow-hidden"
                style={{
                  backgroundColor: barCol,
                  transformOrigin: 'left center',
                }}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: pctOfMax / 100 }}
                transition={{
                  duration: 0.48,
                  delay: Math.min(idx * 0.025, 0.28),
                  ease: [0.22, 1, 0.36, 1],
                }}
              >
                {/* Glossy horizontal sheen overlay */}
                <div
                  className="absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.22) 100%)',
                  }}
                />
              </motion.div>
            </div>
          </InteractiveTag>
        );
      })}
    </div>
  );
}

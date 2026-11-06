import clsx from 'clsx';
import React from 'react';

type Props = {
  label: string;
  value: string | number;
  hint?: string;
  className?: string;
  accent?: 'green' | 'amber';
  compact?: boolean;
  selected?: boolean;
  onClick?: () => void;
};

/** KPI tile — same glass treatment as clinic pulse / billing stats. */
export function ReportMetricCard({
  label,
  value,
  hint,
  className,
  accent = 'green',
  compact = false,
  selected = false,
  onClick,
}: Props) {
  const Tag = onClick ? 'button' : 'div';
  const accentBorder =
    accent === 'amber' ? 'border-l-amber-400/75' : 'border-l-anixi-green/60';

  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={clsx(
        'glass-stat relative flex h-full w-full flex-col overflow-hidden text-left',
        onClick && 'm-0 cursor-pointer appearance-none font-inherit transition-shadow duration-200 hover:shadow-[var(--glass-shadow)]',
        compact
          ? clsx(
              'min-h-[5.75rem] justify-between rounded-xl border-l-[3px] p-3.5 sm:min-h-[6rem] sm:p-4',
              accentBorder,
            )
          : 'rounded-2xl p-4 sm:p-5',
        selected &&
          'border-[rgba(66,113,96,0.38)] bg-white/95 shadow-[var(--glass-shadow)] ring-1 ring-anixi-green/15',
        selected && compact && '!border-l-anixi-green',
        className,
      )}
    >
      {!compact ? (
        <span
          className={clsx(
            'pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r',
            accent === 'amber'
              ? 'from-amber-500/50 via-amber-400/10 to-transparent'
              : 'from-anixi-green/50 via-anixi-green/10 to-transparent',
          )}
          aria-hidden
        />
      ) : null}
      <p
        className={clsx(
          'font-medium uppercase tracking-[0.08em] text-[#65758b]',
          compact ? 'text-[10px] sm:text-[11px]' : 'text-[11px] font-semibold tracking-[0.06em]',
        )}
      >
        {label}
      </p>
      <p
        className={clsx(
          'font-heading font-bold tabular-nums tracking-tight text-[#1a4d4d]',
          compact ? 'mt-auto pt-1.5 text-2xl leading-none sm:text-[1.75rem]' : 'mt-2 text-2xl',
        )}
      >
        {value}
      </p>
      {hint ? (
        <p
          className={clsx(
            'text-[#65758b]',
            compact ? 'mt-1.5 text-[11px] leading-snug' : 'mt-1.5 text-xs leading-relaxed',
          )}
        >
          {hint}
        </p>
      ) : null}
    </Tag>
  );
}

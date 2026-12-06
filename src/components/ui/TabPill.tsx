import React, { createContext, useContext } from 'react';
import clsx from 'clsx';

type TabBarVariant = 'segmented' | 'subnav';

const TabBarVariantContext = createContext<TabBarVariant>('segmented');

interface TabPillProps {
  active?: boolean;
  children: React.ReactNode;
  onClick?: () => void;
  className?: string;
  /** @deprecated Prefer `subnav` on TabBar for nested tabs; still tightens segmented pills when set. */
  compact?: boolean;
}

export function TabCount({ active, children }: { active?: boolean; children: React.ReactNode }) {
  const barVariant = useContext(TabBarVariantContext);
  return (
    <span
      className={clsx(
        'ml-1.5 inline-flex min-w-[1.125rem] items-center justify-center rounded-full px-1.5 py-px text-[10px] font-bold tabular-nums leading-none',
        barVariant === 'subnav'
          ? active
            ? 'bg-white/25 text-white'
            : 'bg-[#427160]/12 text-[#427160]'
          : active
            ? 'bg-white/20 text-white'
            : 'bg-[#427160]/12 text-[#427160]',
      )}
    >
      {children}
    </span>
  );
}

export const TabBar: React.FC<{
  children: React.ReactNode;
  className?: string;
  variant?: TabBarVariant;
}> = ({ children, className = '', variant = 'segmented' }) => (
  <TabBarVariantContext.Provider value={variant}>
    <div
      className={clsx(
        variant === 'segmented' &&
          'flex gap-0.5 overflow-x-auto rounded-xl bg-[#e6ece8] p-1 ring-1 ring-[#d5ded9]/80',
        variant === 'subnav' && 'flex flex-wrap items-center gap-1.5',
        className,
      )}
      role="tablist"
    >
      {children}
    </div>
  </TabBarVariantContext.Provider>
);

export const TabPill: React.FC<TabPillProps> = ({
  active = false,
  children,
  onClick,
  className = '',
  compact = false,
}) => {
  const barVariant = useContext(TabBarVariantContext);

  if (barVariant === 'subnav') {
    return (
      <button
        type="button"
        role="tab"
        aria-selected={active}
        onClick={onClick}
        className={clsx(
          'inline-flex min-h-8 items-center justify-center rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors duration-150',
          active
            ? 'bg-[#425950] text-white shadow-sm shadow-[#425950]/20'
            : 'text-[#65758b] hover:bg-[#edf3ef] hover:text-[#344256]',
          className,
        )}
      >
        {children}
      </button>
    );
  }

  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={clsx(
        'relative inline-flex flex-1 items-center justify-center whitespace-nowrap rounded-[9px] font-semibold transition-[color,background-color,box-shadow] duration-200',
        compact ? 'min-h-8 px-3 py-1.5 text-xs' : 'min-h-9 px-4 py-2 text-sm',
        active
          ? 'bg-gradient-to-b from-[#4a7d68] to-[#3a5f4f] text-white shadow-sm shadow-black/10'
          : 'text-[#5a6b63] hover:bg-gradient-to-b hover:from-white hover:to-[#f6faf7] hover:text-[#1a4d4d]',
        className,
      )}
    >
      <span className="relative inline-flex items-center justify-center gap-0.5">{children}</span>
    </button>
  );
};

export default TabPill;
import React from 'react';
import clsx from 'clsx';

interface TabPillProps {
  active?: boolean;
  children: React.ReactNode;
  onClick?: () => void;
  className?: string;
}

export const TabBar: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = '',
}) => (
  <div
    className={clsx(
      'glass-panel flex gap-1 overflow-x-auto rounded-xl p-1 shadow-soft',
      className,
    )}
    role="tablist"
  >
    {children}
  </div>
);

export const TabPill: React.FC<TabPillProps> = ({
  active = false,
  children,
  onClick,
  className = '',
}) => {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={clsx(
        'inline-flex min-h-[2.5rem] min-w-[5.5rem] flex-1 items-center justify-center whitespace-nowrap rounded-[10px] px-5 py-2.5 text-sm font-semibold transition-all duration-200 sm:min-w-[6.5rem] sm:px-6',
        active
          ? 'bg-[#427160] text-white shadow-md shadow-[#427160]/20'
          : 'text-[var(--portal-text-secondary)] hover:bg-white/60 hover:text-[#427160]',
        className
      )}
    >
      {children}
    </button>
  );
};

export default TabPill;

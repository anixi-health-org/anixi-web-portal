import React from 'react';
import clsx from 'clsx';
import { portalPageBounds, portalPageScrollPad } from '../../lib/portalGlass';

interface PageShellProps {
  children: React.ReactNode;
  className?: string;
  maxWidth?: 'default' | 'wide' | 'full';
}

export const PageShell: React.FC<PageShellProps> = ({
  children,
  className,
  maxWidth = 'default',
}) => {
  const widthClass = {
    default: 'max-w-7xl',
    wide: 'max-w-[90rem]',
    full: 'max-w-none',
  }[maxWidth];

  return (
    <div
      className={clsx(
        'portal-page-shell relative z-[1] mx-auto w-full animate-portal-fade-in px-4 py-4 sm:px-6 sm:py-5 lg:px-8',
        portalPageBounds,
        portalPageScrollPad,
        widthClass,
        className,
      )}
    >
      {children}
    </div>
  );
};

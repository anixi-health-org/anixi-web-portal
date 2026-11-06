import clsx from 'clsx';
import React from 'react';
import { glassPanel, glassPanelInteractive } from '../../lib/portalGlass';

type GlassPanelProps = React.HTMLAttributes<HTMLDivElement> & {
  children: React.ReactNode;
  interactive?: boolean;
  padding?: 'none' | 'sm' | 'md' | 'lg';
};

const paddingClass = {
  none: '',
  sm: 'p-4',
  md: 'p-5 sm:p-6',
  lg: 'p-6 sm:p-8',
};

export const GlassPanel: React.FC<GlassPanelProps> = ({
  children,
  className,
  interactive = false,
  padding = 'md',
  ...props
}) => (
  <div
    className={clsx(
      interactive ? glassPanelInteractive : glassPanel,
      paddingClass[padding],
      className,
    )}
    {...props}
  >
    {children}
  </div>
);

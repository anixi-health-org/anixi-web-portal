import React from 'react';
import clsx from 'clsx';

interface PageHeaderProps {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  badge?: React.ReactNode;
  className?: string;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  description,
  actions,
  badge,
  className,
}) => (
  <div
    className={clsx(
      'mb-4 flex flex-col gap-2.5 sm:flex-row sm:items-end sm:justify-between animate-portal-rise',
      className,
    )}
  >
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="portal-page-title">{title}</h2>
        {badge}
      </div>
      {description && <p className="portal-page-description">{description}</p>}
    </div>
    {actions && <div className="flex shrink-0 flex-wrap items-center gap-3">{actions}</div>}
  </div>
);

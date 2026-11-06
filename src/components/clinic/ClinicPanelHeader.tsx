import clsx from 'clsx';
import React from 'react';

type Props = {
  eyebrow?: string;
  title?: string;
  titleExtra?: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
};

/** Shared header band for clinic-admin `clinic-panel` sections. */
export function ClinicPanelHeader({
  eyebrow,
  title,
  titleExtra,
  description,
  actions,
  className,
}: Props) {
  if (!eyebrow && !title && !description && !actions) return null;

  return (
    <div
      className={clsx(
        'relative z-[1] flex flex-col gap-3 border-b border-[var(--glass-edge)] bg-[var(--glass-bg-subtle)] px-4 py-3 sm:flex-row sm:items-end sm:justify-between sm:px-5 sm:py-4',
        className,
      )}
    >
      <div className="min-w-0">
        {eyebrow ? (
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-anixi-green">
            {eyebrow}
          </p>
        ) : null}
        {title || titleExtra ? (
          <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-2">
            {title ? (
              <h1 className="font-heading text-lg font-bold tracking-tight text-[#1a4d4d] sm:text-xl">
                {title}
              </h1>
            ) : null}
            {titleExtra}
          </div>
        ) : null}
        {description ? (
          <div className="mt-1 text-sm text-[#65758b]">{description}</div>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

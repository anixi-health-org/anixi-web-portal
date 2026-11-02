import React, { useEffect, useId } from 'react';
import { XMarkIcon } from '@heroicons/react/24/outline';
import clsx from 'clsx';
import { TONE_CLASSES, type Tone } from '../../lib/prevention';

export const fieldClass =
  'w-full rounded-xl border border-[#e1e7ef] bg-white px-3 py-2.5 text-sm text-[#0E2340] shadow-sm outline-none transition focus:border-anixi-green focus:ring-2 focus:ring-anixi-green/20 disabled:bg-[#f8fafc]';

export const primaryButtonClass =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-anixi-green px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#365c4f] disabled:cursor-not-allowed disabled:opacity-60';

export const secondaryButtonClass =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-[#e1e7ef] bg-white px-3 py-2 text-sm font-semibold text-[#344256] shadow-sm transition hover:border-anixi-green hover:text-anixi-green disabled:cursor-not-allowed disabled:opacity-60';

export const TonePill: React.FC<{ tone: Tone; children: React.ReactNode; className?: string }> = ({
  tone,
  children,
  className,
}) => (
  <span
    className={clsx(
      'inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold',
      TONE_CLASSES[tone],
      className,
    )}
  >
    {children}
  </span>
);

interface PreventionModalProps {
  title: string;
  description?: React.ReactNode;
  onClose: () => void;
  busy?: boolean;
  children: React.ReactNode;
  footer: React.ReactNode;
  maxWidth?: string;
}

/** Shared dialog shell for the prevention forms (Escape and backdrop close unless saving). */
export const PreventionModal: React.FC<PreventionModalProps> = ({
  title,
  description,
  onClose,
  busy = false,
  children,
  footer,
  maxWidth = 'max-w-xl',
}) => {
  const titleId = useId();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#0E2340]/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={clsx(
          'flex max-h-[96vh] w-full flex-col overflow-hidden rounded-t-3xl border border-[#e1e7ef] bg-white shadow-2xl sm:max-h-[92vh] sm:rounded-3xl',
          maxWidth,
        )}
      >
        <header className="flex items-start justify-between gap-4 border-b border-[#e1e7ef] px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2 id={titleId} className="text-lg font-bold text-[#0E2340]">
              {title}
            </h2>
            {description ? <div className="mt-0.5 text-sm text-[#65758b]">{description}</div> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded-lg p-1.5 text-[#65758b] hover:bg-[#f1f5f9] disabled:opacity-50"
            aria-label="Close"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
        <footer className="border-t border-[#e1e7ef] bg-white px-5 py-4 sm:px-6">{footer}</footer>
      </div>
    </div>
  );
};

export const FieldError: React.FC<{ id: string; message?: string }> = ({ id, message }) =>
  message ? (
    <p id={id} className="mt-1 text-xs font-medium text-red-700">
      {message}
    </p>
  ) : null;

import { XMarkIcon } from '@heroicons/react/24/outline';
import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { clinicButtonClasses } from './clinicButtonStyles';

type ClinicFormModalProps = {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  /** Wider dialog for multi-section forms (e.g. invoices). */
  size?: 'md' | 'lg';
};

export const ClinicFormModal: React.FC<ClinicFormModalProps> = ({
  open,
  title,
  description,
  onClose,
  children,
  footer,
  size = 'md',
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[200] flex items-end justify-center bg-[#0E2340]/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="clinic-form-modal-title"
        className={`flex max-h-[min(92vh,820px)] w-full flex-col overflow-hidden rounded-t-2xl border border-[#e1e7ef] bg-white shadow-xl sm:rounded-2xl ${size === 'lg' ? 'max-w-2xl' : 'max-w-lg'}`}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#eef2f6] px-5 py-4">
          <div>
            <h2 id="clinic-form-modal-title" className="text-lg font-semibold text-[#344256]">
              {title}
            </h2>
            {description ? (
              <p className="mt-1 text-sm text-[#65758b]">{description}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            className={clinicButtonClasses('ghost', 'sm', 'shrink-0 !px-2')}
            aria-label="Close"
          >
            <XMarkIcon className="h-5 w-5" aria-hidden />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer ? (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#eef2f6] px-5 py-4">
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
};

export default ClinicFormModal;

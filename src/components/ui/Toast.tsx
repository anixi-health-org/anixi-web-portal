import React from 'react';
import { createPortal } from 'react-dom';

type ToastType = 'success' | 'error' | 'warning' | 'info';

interface ToastProps {
  message: string;
  type?: ToastType;
  onClose?: () => void;
  /** Optional second line (e.g. tap-to-navigate hint). */
  subtitle?: string;
  /** When set, the message block is clickable (e.g. open Orders). */
  onActivate?: () => void;
  /** `app` = below sticky portal header; `auth` = top of viewport (login/register). */
  placement?: 'app' | 'auth';
}

const toneMap: Record<ToastType, string> = {
  success: 'bg-green-700 text-white',
  error: 'bg-[#7C2D12] text-white',
  warning: 'bg-amber-700 text-white',
  info: 'bg-[#45524D] text-white',
};

const placementTop: Record<'app' | 'auth', string> = {
  app: 'top-[calc(4.25rem+0.75rem)] sm:top-[calc(4.25rem+1rem)]',
  auth: 'top-6',
};

export const Toast: React.FC<ToastProps> = ({
  message,
  type = 'info',
  onClose,
  subtitle,
  onActivate,
  placement = 'app',
}) => {
  if (typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      role="status"
      aria-live="polite"
      className={`pointer-events-none fixed left-1/2 z-[200] w-[min(92vw,28rem)] -translate-x-1/2 ${placementTop[placement]}`}
    >
      <div
        className={`pointer-events-auto flex items-start gap-3 rounded-xl px-4 py-3 shadow-xl ring-1 ring-black/10 ${toneMap[type]}`}
      >
        {onActivate ? (
          <button
            type="button"
            onClick={onActivate}
            className="flex-1 text-left text-sm font-medium"
          >
            {message}
            {subtitle ? (
              <span className="mt-1 block text-xs font-normal text-white/80">{subtitle}</span>
            ) : null}
          </button>
        ) : (
          <div className="flex-1 text-sm font-medium">
            {message}
            {subtitle ? (
              <span className="mt-1 block text-xs font-normal text-white/80">{subtitle}</span>
            ) : null}
          </div>
        )}
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            className="text-sm text-white/75 transition-colors hover:text-white"
            aria-label="Close notification"
          >
            ×
          </button>
        ) : null}
      </div>
    </div>,
    document.body,
  );
};

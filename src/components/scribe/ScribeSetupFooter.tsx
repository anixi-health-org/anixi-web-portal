import clsx from 'clsx';
import React from 'react';
import { scribeBtnPrimary } from '../../lib/scribeUi';

type Props = {
  error: string | null;
  busy: boolean;
  onContinue: () => void;
  summary?: string;
};

/** Primary action pinned to the bottom of the main Scribe panel. */
export function ScribeSetupFooter({ error, busy, onContinue, summary }: Props) {
  return (
    <div className="shrink-0 border-t border-[var(--glass-edge)] bg-white/30 px-4 py-3 sm:px-5">
      <div className="flex w-full flex-wrap items-center justify-end gap-3">
        {error ? (
          <p className="mr-auto text-sm text-red-700">{error}</p>
        ) : summary ? (
          <p className="mr-auto text-xs text-[#65758b] sm:text-sm">
            <span className="font-medium text-[#344256]">{summary}</span>
            <span className="hidden text-[#94a3b8] sm:inline"> · ready when you are</span>
          </p>
        ) : null}
        <button
          type="button"
          disabled={busy}
          onClick={onContinue}
          className={clsx(scribeBtnPrimary, 'min-h-10 min-w-[10rem] px-5 text-sm')}
        >
          {busy ? 'Starting…' : 'Continue to recording'}
        </button>
      </div>
    </div>
  );
}

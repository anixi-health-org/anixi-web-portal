import clsx from 'clsx';
import React from 'react';
import { Link } from 'react-router-dom';
import { scribeBtnPrimary, scribeBtnSecondary, scribeBtnSm, scribeFieldLabel, scribeOutlineBtn } from '../../lib/scribeUi';

type RecentSession = {
  id: string;
  patientName: string;
  createdAt: string;
  statusLabel: string;
};

type Props = {
  activeSessionId?: string;
  onNewSession: () => void;
  schedule: React.ReactNode;
  inbox: React.ReactNode;
  tasks: React.ReactNode;
  sessions: RecentSession[];
};

export function ScribeSidebar({
  activeSessionId,
  onNewSession,
  schedule,
  inbox,
  tasks,
  sessions,
}: Props) {
  return (
    <aside className="flex min-h-0 w-full shrink-0 flex-col lg:w-80 lg:min-h-full">
      <div className="clinic-panel flex min-h-0 flex-1 flex-col overflow-hidden lg:min-h-full">
        <div className="clinic-panel-pad flex min-h-0 flex-1 flex-col gap-3 !p-4">
          <div className="flex items-center justify-between gap-2">
            <h1 className="portal-page-title text-base font-semibold text-[#344256] sm:text-lg">Scribe</h1>
            <Link
              to="/scribe/templates"
              className={clsx(scribeBtnSecondary, scribeBtnSm, scribeOutlineBtn, 'shrink-0 !px-2.5')}
            >
              Templates
            </Link>
          </div>
          <button type="button" onClick={onNewSession} className={clsx(scribeBtnPrimary, 'h-10 w-full text-sm')}>
            New session
          </button>
          {schedule}
          {inbox}
          {tasks}
          <div className="mt-1 flex min-h-0 flex-1 flex-col border-t border-[var(--glass-edge)] pt-3">
            <h2 className={scribeFieldLabel}>Recent sessions</h2>
            <ul className="mt-2 min-h-0 flex-1 space-y-1 overflow-y-auto pr-0.5">
              {sessions.map((row) => (
                <li key={row.id}>
                  <Link
                    to={`/scribe/${row.id}`}
                    className={clsx(
                      'block cursor-pointer rounded-xl border px-3 py-2.5 text-sm transition-all duration-200',
                      row.id === activeSessionId
                        ? 'border-anixi-green/25 bg-white font-medium text-[#344256] shadow-sm ring-1 ring-anixi-green/30'
                        : clsx(
                            'border-[var(--glass-edge)]/50 bg-white/40 text-[#475467]',
                            'hover:border-anixi-green/25 hover:bg-white hover:text-[#344256] hover:shadow-sm hover:ring-1 hover:ring-anixi-green/20',
                            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-anixi-green/40',
                          ),
                    )}
                  >
                    <span className="block truncate">{row.patientName || 'Unnamed patient'}</span>
                    <span className="mt-0.5 block text-xs text-[#65758b]">
                      {row.createdAt} · {row.statusLabel}
                    </span>
                  </Link>
                </li>
              ))}
              {!sessions.length ? <li className="px-1 py-2 text-xs text-[#65758b]">No sessions yet.</li> : null}
            </ul>
          </div>
          <p className="mt-auto shrink-0 border-t border-[var(--glass-edge)] pt-3 text-center text-[11px] leading-relaxed text-[#65758b]">
            Recent sessions stay here until you discard them.
          </p>
        </div>
      </div>
    </aside>
  );
}
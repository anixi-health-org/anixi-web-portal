import clsx from 'clsx';
import React from 'react';
import { ArrowRightIcon } from '@heroicons/react/24/outline';
import type { DoctorDashboardBoard } from '../../../types/doctorDashboard';
import {
  resolveWidgetList,
  resolveWidgetStat,
  type DashboardResolvedData,
} from '../../../hooks/useDoctorDashboardData';
import { prepareDashboardWidgets } from '../../../lib/dashboardPresets';
import { DASHBOARD_CARD } from './DashboardWidget';

type Props = {
  boards: DoctorDashboardBoard[];
  activeBoardId: string | null;
  resolved: DashboardResolvedData;
  onOpenBoard: (boardId: string) => void;
};

type Stat = { label: string; accent?: string; hint?: string; dataBinding?: string };

function StatCell({ stat, resolved }: { stat: Stat; resolved: DashboardResolvedData }) {
  const live = resolveWidgetStat(stat.dataBinding, undefined, resolved);
  return (
    <div className="min-w-0 bg-white px-3 py-2">
      <p className="text-[11px] leading-snug text-[#65758b]">{stat.label}</p>
      {live.state === 'loading' ? (
        <span className="mt-1 block h-4 w-10 animate-pulse rounded bg-[#eef2f6]" />
      ) : live.state === 'unavailable' ? (
        <p className="mt-0.5 text-xs text-[#94a3b8]">{live.reason}</p>
      ) : (
        <p className="mt-0.5 break-words text-base font-semibold tabular-nums leading-tight text-[#1c2731]">
          {live.value}
        </p>
      )}
    </div>
  );
}

/** One line per panel with its live count, so the overview never repeats whole boards. */
function PanelSummary({
  title,
  binding,
  type,
  resolved,
}: {
  title: string;
  binding?: string;
  type: string;
  resolved: DashboardResolvedData;
}) {
  let value: string;
  if (type === 'progress') {
    const stat = resolveWidgetStat(binding, undefined, resolved);
    value = stat.state === 'ready' ? stat.value : stat.state === 'loading' ? '…' : 'n/a';
  } else {
    const list = resolveWidgetList(binding, resolved);
    value =
      list.state === 'ready'
        ? String(list.items.length)
        : list.state === 'loading'
          ? '…'
          : 'n/a';
  }
  return (
    <li className="flex items-center justify-between gap-3 py-1.5 text-[13px]">
      <span className="min-w-0 text-[#344256]">{title}</span>
      <span className="shrink-0 rounded-full bg-[#f1f5f9] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#475569]">
        {value}
      </span>
    </li>
  );
}

function BoardOverviewCard({
  board,
  active,
  resolved,
  onOpen,
}: {
  board: DoctorDashboardBoard;
  active: boolean;
  resolved: DashboardResolvedData;
  onOpen: () => void;
}) {
  const widgets = prepareDashboardWidgets(board.widgets);
  const statRow = widgets.find((widget) => widget.type === 'stat_row');
  const stats = ((statRow?.config?.stats as Stat[]) ?? []).slice(0, 4);
  const panels = widgets.filter((widget) => widget.type !== 'stat_row' && widget.type !== 'divider');

  return (
    <article
      className={clsx(
        DASHBOARD_CARD,
        'flex flex-col transition-shadow hover:shadow-[0_4px_14px_rgba(28,39,49,0.07)]',
        active && 'ring-1 ring-[#427160]/30',
      )}
    >
      <button type="button" onClick={onOpen} className="flex flex-1 flex-col text-left">
        <div className="px-4 pt-4">
          <div className="flex items-start justify-between gap-3">
            <h2 className="font-heading text-[15px] font-semibold leading-snug text-[#1c2731]">
              {board.title}
            </h2>
            {active ? (
              <span className="shrink-0 rounded-full bg-[#eef4f1] px-2 py-0.5 text-[10px] font-semibold text-[#427160]">
                Open
              </span>
            ) : null}
          </div>
          {board.subtitle ? (
            <p className="mt-0.5 text-xs leading-snug text-[#65758b]">{board.subtitle}</p>
          ) : null}
        </div>

        {stats.length > 0 ? (
          <div className="mx-4 mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-[#eef2f6] bg-[#eef2f6]">
            {stats.map((stat) => (
              <StatCell key={stat.dataBinding ?? stat.label} stat={stat} resolved={resolved} />
            ))}
            {stats.length % 2 === 1 ? <div className="bg-white" aria-hidden /> : null}
          </div>
        ) : null}

        {panels.length > 0 ? (
          <ul className="mx-4 mt-3 divide-y divide-[#f1f4f7] border-t border-[#f1f4f7]">
            {panels.map((widget) => (
              <PanelSummary
                key={widget.id}
                title={widget.title ?? 'Widget'}
                binding={widget.dataBinding}
                type={widget.type}
                resolved={resolved}
              />
            ))}
          </ul>
        ) : null}

        <span className="mt-auto flex items-center gap-1 px-4 pb-3 pt-3 text-xs font-medium text-[#427160]">
          Open dashboard
          <ArrowRightIcon className="h-3.5 w-3.5" />
        </span>
      </button>
    </article>
  );
}

export function DashboardAllView({ boards, activeBoardId, resolved, onOpenBoard }: Props) {
  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-heading text-xl font-bold tracking-tight text-[#1c2731] sm:text-[1.35rem]">
            All dashboards
          </h1>
          <p className="mt-0.5 text-sm text-[#65758b]">
            {boards.length} board{boards.length !== 1 ? 's' : ''}. Pick one to open it.
          </p>
        </div>
        <p className="text-xs text-[#94a3b8]">Live from your practice</p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {boards.map((board) => (
          <BoardOverviewCard
            key={board.id}
            board={board}
            active={board.id === activeBoardId}
            resolved={resolved}
            onOpen={() => onOpenBoard(board.id)}
          />
        ))}
      </div>
    </div>
  );
}

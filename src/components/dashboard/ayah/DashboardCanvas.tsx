import React from 'react';
import type { DoctorDashboardBoard } from '../../../types/doctorDashboard';
import type { DashboardResolvedData } from '../../../hooks/useDoctorDashboardData';
import { DashboardWidgetGridItem } from './DashboardWidget';
import { prepareDashboardWidgets } from '../../../lib/dashboardPresets';
import { DashboardTabs, type DashboardView } from './DashboardTabs';
import { DashboardAllView } from './DashboardAllView';
import { CardSkeleton } from '../../ui/Skeleton';

type Props = {
  boards: DoctorDashboardBoard[];
  activeBoard: DoctorDashboardBoard | null;
  activeBoardId: string | null;
  view: DashboardView;
  resolved: DashboardResolvedData;
  loading: boolean;
  firstName?: string;
  onViewAll: () => void;
  onSelectBoard: (boardId: string) => void;
};

export function DashboardCanvas({
  boards,
  activeBoard,
  activeBoardId,
  view,
  resolved,
  loading,
  firstName,
  onViewAll,
  onSelectBoard,
}: Props) {
  if (loading) {
    return (
      <div className="min-h-[240px]" role="status" aria-live="polite" aria-busy="true">
        <span className="sr-only">Loading your workspace</span>
        <CardSkeleton rows={4} />
      </div>
    );
  }

  if (boards.length === 0) {
    return null;
  }

  const handleOpenBoard = (boardId: string) => {
    onSelectBoard(boardId);
  };

  return (
    <div className="space-y-4">
      <div className="border-b border-[#e8eaed] pb-3">
        <DashboardTabs
          boards={boards}
          activeBoardId={activeBoardId}
          view={view}
          onViewAll={onViewAll}
          onSelectBoard={onSelectBoard}
        />
      </div>

      {view === 'all' ? (
        <DashboardAllView
          boards={boards}
          activeBoardId={activeBoardId}
          resolved={resolved}
          onOpenBoard={handleOpenBoard}
        />
      ) : activeBoard ? (
        <SingleBoardView
          board={activeBoard}
          resolved={resolved}
          firstName={firstName}
        />
      ) : null}
    </div>
  );
}

function SingleBoardView({
  board,
  resolved,
  firstName,
}: {
  board: DoctorDashboardBoard;
  resolved: DashboardResolvedData;
  firstName?: string;
}) {
  const widgets = prepareDashboardWidgets(board.widgets);
  const kpiWidgets = widgets.filter((widget) => widget.type === 'stat_row' || widget.type === 'stat');
  const panelWidgets = widgets.filter((widget) => widget.type !== 'stat_row' && widget.type !== 'stat');

  if (widgets.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-[#d7dde3] bg-white/60 px-6 py-10 text-center">
        <h1 className="font-heading text-lg font-semibold text-[#1c2731]">{board.title}</h1>
        <p className="mx-auto mt-1.5 max-w-sm text-sm text-[#65758b]">
          Nothing on this board can show live practice data yet. Ask Ayah below to add a widget,
          or pick one of the suggestions.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-heading text-xl font-bold tracking-tight text-[#1c2731] sm:text-[1.35rem]">
            {board.title}
          </h1>
          {board.subtitle ? (
            <p className="mt-0.5 text-sm text-[#65758b]">{board.subtitle}</p>
          ) : null}
        </div>
        <p className="shrink-0 text-xs text-[#94a3b8]">
          {widgets.length} widget{widgets.length === 1 ? '' : 's'} · live from your practice
        </p>
      </div>

      {kpiWidgets.length > 0 ? (
        <div className="grid grid-cols-12 gap-3">
          {kpiWidgets.map((widget, index) => (
            <DashboardWidgetGridItem
              key={widget.id}
              widget={widget}
              resolved={resolved}
              firstName={firstName}
              index={index}
            />
          ))}
        </div>
      ) : null}

      {panelWidgets.length > 0 ? (
        <div className="grid grid-cols-12 items-stretch gap-3">
          {panelWidgets.map((widget, index) => (
            <DashboardWidgetGridItem
              key={widget.id}
              widget={widget}
              resolved={resolved}
              firstName={firstName}
              index={kpiWidgets.length + index}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

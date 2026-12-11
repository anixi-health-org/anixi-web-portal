import React, { useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { useAuth } from '../../../hooks/useAuth';
import { usePermissions } from '../../../hooks/usePermissions';
import { practiceMemberWelcomeName } from '../../../lib/practiceMemberDisplay';
import { useDoctorDashboard } from '../../../hooks/useDoctorDashboard';
import { useDoctorDashboardData } from '../../../hooks/useDoctorDashboardData';
import type { DoctorDashboardWorkspace } from '../../../types/doctorDashboard';
import { widgetBindings } from '../../../lib/dashboardCatalog';
import type { DashboardReply } from '../../../lib/dashboardCompiler';
import { PracticeUsageLine } from '../PracticeUsageLine';
import { DashboardCanvas } from './DashboardCanvas';
import { DashboardAyahChat } from './DashboardAyahChat';
import { DashboardCreatingState } from './DashboardCreatingState';
import type { DashboardView } from './DashboardTabs';

export function AyahDoctorDashboard() {
  const { user } = useAuth();
  const { roles } = usePermissions();
  const { workspace, activeBoard, loading, hasBoards, selectBoard } = useDoctorDashboard(user?.id);
  const [isCreating, setIsCreating] = useState(false);
  const [view, setView] = useState<DashboardView>('all');
  const [reply, setReply] = useState<DashboardReply | null>(null);
  const [optimisticWorkspace, setOptimisticWorkspace] = useState<DoctorDashboardWorkspace | null>(null);

  const firstName = practiceMemberWelcomeName(user?.displayName, roles);
  const liveWorkspace = workspace ?? optimisticWorkspace;
  const boards = useMemo(() => liveWorkspace?.boards ?? [], [liveWorkspace]);
  const neededBindings = useMemo(
    () => widgetBindings(boards.flatMap((board) => board.widgets)),
    [boards],
  );
  const { resolved, practiceSnapshot } = useDoctorDashboardData(neededBindings);
  const displayBoard =
    activeBoard ??
    (liveWorkspace?.activeBoardId
      ? boards.find((board) => board.id === liveWorkspace.activeBoardId) ?? boards[0]
      : boards[0]) ??
    null;
  // A board can be empty (for example after every widget was removed); still show its tabs.
  const hasLayout = !loading && Boolean(displayBoard);
  const showWorkspace = hasLayout || hasBoards || isCreating;

  useEffect(() => {
    if (workspace && workspace.boards.length > 0) {
      setOptimisticWorkspace(null);
    }
  }, [workspace]);

  const chatProps = useMemo(
    () => ({
      practiceSnapshot: practiceSnapshot as unknown as Record<string, unknown>,
      onCreatingChange: setIsCreating,
      onWorkspaceSaved: (saved: DoctorDashboardWorkspace) => {
        setOptimisticWorkspace(saved);
        setIsCreating(false);
        setView('board');
      },
      reply,
      onReply: setReply,
    }),
    [practiceSnapshot, reply],
  );

  if (isCreating && !hasLayout && !hasBoards) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <DashboardCreatingState />
      </div>
    );
  }

  if (!showWorkspace) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <div className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto px-5 py-8 lg:px-8">
          <DashboardAyahChat {...chatProps} mode="landing" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <section
        className={clsx(
          'min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5 lg:px-8',
          hasLayout && 'animate-ayah-fade-in-up motion-reduce:animate-none',
        )}
        style={hasLayout ? { animationFillMode: 'both' } : undefined}
      >
        <div className="mx-auto max-w-6xl pb-2">
          <PracticeUsageLine />
          {hasLayout && displayBoard ? (
            <DashboardCanvas
              boards={boards}
              activeBoard={displayBoard}
              activeBoardId={liveWorkspace?.activeBoardId ?? displayBoard?.id ?? null}
              view={view}
              resolved={resolved}
              loading={loading}
              firstName={firstName}
              onViewAll={() => setView('all')}
              onSelectBoard={(boardId) => {
                setView('board');
                void selectBoard(boardId);
              }}
            />
          ) : null}
        </div>
      </section>

      <DashboardAyahChat {...chatProps} mode="dock" />
    </div>
  );
}

export default AyahDoctorDashboard;

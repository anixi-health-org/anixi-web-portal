import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  djangoListPracticeHandoffs,
  djangoResolvePracticeHandoff,
  type PracticeHandoff,
} from '../services/djangoApiService';
import { useAuth } from './useAuth';
import { ayahQueryKeys } from './queries/queryKeys';

/**
 * How often the portal checks for new handoffs while someone is signed in. React Query pauses the
 * interval while the tab is hidden and checks again as soon as the tab is back in focus, so an
 * emergency shows up without a reload.
 */
export const HANDOFF_POLL_MS = 30_000;

const EMPTY: PracticeHandoff[] = [];

export function isEmergencyHandoff(row: PracticeHandoff): boolean {
  return row.urgency === 'emergency' && row.status === 'open';
}

/** Emergencies first, then urgent, then the rest; newest first inside each group. */
export function sortHandoffs(rows: PracticeHandoff[]): PracticeHandoff[] {
  const rank = (row: PracticeHandoff) => (row.urgency === 'emergency' ? 0 : row.urgency === 'urgent' ? 1 : 2);
  return [...rows].sort((a, b) => rank(a) - rank(b) || (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
}

/**
 * One shared, polled list of Ayah handoffs. The nav badge, the notification bell and the handoffs
 * page all read the same cache, so acknowledging a request on one updates the others.
 */
export function useAyahHandoffs(enabled = true) {
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const active = enabled && Boolean(userId);
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ayahQueryKeys.handoffs(userId),
    queryFn: () => djangoListPracticeHandoffs(),
    enabled: active,
    staleTime: 0,
    refetchOnMount: true,
    refetchOnWindowFocus: true,
    refetchInterval: active ? HANDOFF_POLL_MS : false,
    refetchIntervalInBackground: false,
  });

  const refresh = useCallback(async () => {
    if (!active) return;
    await queryClient.invalidateQueries({ queryKey: ayahQueryKeys.handoffs(userId) });
  }, [active, queryClient, userId]);

  const resolve = useCallback(
    async (handoffId: string, decision: 'acknowledge' | 'close') => {
      const updated = await djangoResolvePracticeHandoff(handoffId, decision);
      queryClient.setQueryData<PracticeHandoff[]>(ayahQueryKeys.handoffs(userId), (prev = []) =>
        updated.status === 'closed'
          ? prev.filter((row) => row.handoffId !== handoffId)
          : prev.map((row) => (row.handoffId === handoffId ? updated : row)),
      );
      return updated;
    },
    [queryClient, userId],
  );

  const handoffs = active ? query.data ?? EMPTY : EMPTY;
  return {
    handoffs,
    loading: active && query.isLoading,
    error: query.error ? (query.error instanceof Error ? query.error.message : 'Could not load handoffs') : null,
    refresh,
    resolve,
    openCount: handoffs.filter((h) => h.status === 'open').length,
    emergencyCount: handoffs.filter(isEmergencyHandoff).length,
  };
}

export function useAyahHandoffsCount(enabled = true): number {
  const { openCount } = useAyahHandoffs(enabled);
  return openCount;
}

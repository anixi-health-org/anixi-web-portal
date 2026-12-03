import { useCallback, useEffect, useState } from 'react';
import {
  djangoListPracticeHandoffs,
  djangoResolvePracticeHandoff,
  type PracticeHandoff,
} from '../services/djangoApiService';

export function useAyahHandoffs(enabled = true) {
  const [handoffs, setHandoffs] = useState<PracticeHandoff[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!enabled) {
      setHandoffs([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setHandoffs(await djangoListPracticeHandoffs());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load handoffs');
      setHandoffs([]);
    } finally {
      setLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const resolve = useCallback(async (handoffId: string, decision: 'acknowledge' | 'close') => {
    const updated = await djangoResolvePracticeHandoff(handoffId, decision);
    setHandoffs((prev) => {
      if (updated.status === 'closed') return prev.filter((row) => row.handoffId !== handoffId);
      return prev.map((row) => (row.handoffId === handoffId ? updated : row));
    });
    return updated;
  }, []);

  return { handoffs, loading, error, refresh, resolve, openCount: handoffs.filter((h) => h.status === 'open').length };
}

export function useAyahHandoffsCount(enabled = true): number {
  const { openCount } = useAyahHandoffs(enabled);
  return openCount;
}

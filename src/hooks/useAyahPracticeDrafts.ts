import { useCallback, useEffect, useState } from 'react';
import {
  listDoctorPendingDrafts,
  resolveDoctorDraft,
  type DoctorAgentDraft,
  type DraftDecisionDetails,
} from '../services/askAnixiService';

/**
 * Ayah's drafts waiting for this clinician or staff member, and approving or discarding them.
 * Approving carries the action out on the server; `onOutcome` hears what happened (or why not).
 */
export function useAyahPracticeDrafts(onOutcome: (text: string) => void) {
  const [pendingDrafts, setPendingDrafts] = useState<DoctorAgentDraft[]>([]);

  const loadDrafts = useCallback(async () => {
    try {
      setPendingDrafts(await listDoctorPendingDrafts());
    } catch {
      setPendingDrafts([]);
    }
  }, []);

  useEffect(() => {
    void loadDrafts();
  }, [loadDrafts]);

  const resolveDraft = useCallback(
    async (draft: DoctorAgentDraft, decision: 'approved' | 'rejected', details?: DraftDecisionDetails) => {
      try {
        const resolved = await resolveDoctorDraft(draft.id, decision, details);
        const done = (resolved.payload?.copy as { done?: unknown } | undefined)?.done;
        if (decision === 'approved' && typeof done === 'string') onOutcome(done);
      } catch (err) {
        onOutcome(`That could not be done: ${err instanceof Error ? err.message : 'please try again.'}`);
      }
      await loadDrafts();
    },
    [loadDrafts, onOutcome],
  );

  return { pendingDrafts, loadDrafts, resolveDraft };
}

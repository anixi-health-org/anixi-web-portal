import { useEffect, useState } from 'react';
import { scribeApi, type LiveDraft } from '../services/scribeService';

export const LIVE_DRAFT_POLL_MS = 30_000;

/**
 * Polls Ayah's live draft for a scribe session while `active`. Skips a tick while the tab is hidden.
 * Once the backend says the patient stopped Ayah's notes, polling stops for good: nothing more is
 * drafted for that session.
 */
export function useLiveDraft(sessionId: string | null | undefined, active: boolean) {
  const [draft, setDraft] = useState<LiveDraft | null>(null);
  const [consentWithdrawn, setConsentWithdrawn] = useState(false);

  useEffect(() => {
    setDraft(null);
    setConsentWithdrawn(false);
  }, [sessionId]);

  useEffect(() => {
    if (!active || !sessionId || consentWithdrawn) return;
    let cancelled = false;
    let timer: number | undefined;
    const load = async () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      try {
        const next = await scribeApi.liveDraft(sessionId);
        if (cancelled) return;
        setDraft(next);
        if (next.consentWithdrawn) {
          setConsentWithdrawn(true);
          window.clearInterval(timer);
        }
      } catch {
        // A missed tick is fine; the next one tries again.
      }
    };
    void load();
    timer = window.setInterval(() => void load(), LIVE_DRAFT_POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [sessionId, active, consentWithdrawn]);

  return { draft, consentWithdrawn };
}

export const CONSENT_WITHDRAWN_TITLE = "The patient stopped Ayah's notes";
export const CONSENT_WITHDRAWN_BODY =
  'Ayah is no longer listening or drafting for this visit. Keep your own notes below.';

import React, { useEffect, useState } from 'react';
import { scribeApi, type LiveDraft } from '../../services/scribeService';

const POLL_MS = 30000;

const GROUPS: { key: keyof Omit<LiveDraft, 'lines' | 'updated'>; title: string }[] = [
  { key: 'keyPoints', title: 'Key points' },
  { key: 'stillToAsk', title: 'Still to ask' },
  { key: 'planSoFar', title: 'Plan so far' },
];

/**
 * Ayah's working draft while the visit is going: what has been said, what has not been asked yet,
 * and the plan taking shape. Refreshed about every 30 seconds while recording.
 */
export function LiveDraftPanel({ sessionId, active }: { sessionId: string; active: boolean }) {
  const [draft, setDraft] = useState<LiveDraft | null>(null);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    const load = () =>
      scribeApi
        .liveDraft(sessionId)
        .then((next) => !cancelled && setDraft(next))
        .catch(() => undefined);
    void load();
    const timer = window.setInterval(load, POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [sessionId, active]);

  const empty = !draft || GROUPS.every((g) => !draft[g.key].length);
  return (
    <div>
      <h2 className="text-sm font-semibold text-[#344256]">Ayah&rsquo;s draft so far</h2>
      {empty ? (
        <p className="mt-1 text-sm text-[#65758b]">
          {active ? 'Appears after the first few exchanges.' : 'Shows while you record.'}
        </p>
      ) : (
        <div className="mt-2 space-y-3">
          {GROUPS.map(({ key, title }) =>
            draft && draft[key].length ? (
              <div key={key}>
                <h3 className="text-xs font-semibold text-[#65758b]">{title}</h3>
                <ul className="mt-1 space-y-0.5">
                  {draft[key].map((line) => (
                    <li key={line} className={`text-sm ${key === 'stillToAsk' ? 'text-[#427160]' : 'text-[#344256]'}`}>
                      {line}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null,
          )}
        </div>
      )}
    </div>
  );
}

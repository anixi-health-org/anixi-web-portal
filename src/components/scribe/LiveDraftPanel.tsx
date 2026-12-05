import React from 'react';
import { CONSENT_WITHDRAWN_TITLE, useLiveDraft } from '../../hooks/useLiveDraft';

const GROUPS: { key: 'keyPoints' | 'stillToAsk' | 'planSoFar'; title: string }[] = [
  { key: 'keyPoints', title: 'Key points' },
  { key: 'stillToAsk', title: 'Still to ask' },
  { key: 'planSoFar', title: 'Plan so far' },
];

/**
 * Ayah's working draft while the visit is going: what has been said, what has not been asked yet,
 * and the plan taking shape. Refreshed about every 30 seconds while recording.
 */
export function LiveDraftPanel({ sessionId, active }: { sessionId: string; active: boolean }) {
  const { draft, consentWithdrawn } = useLiveDraft(sessionId, active);

  const empty = !draft || GROUPS.every((g) => !(draft[g.key] ?? []).length);
  return (
    <div>
      <h2 className="text-sm font-semibold text-[#344256]">Ayah&rsquo;s draft so far</h2>
      {consentWithdrawn ? (
        <p className="mt-1 text-sm font-medium text-[#8a4b0f]" role="status">
          {CONSENT_WITHDRAWN_TITLE}. Nothing more is drafted for this visit.
        </p>
      ) : empty ? (
        <p className="mt-1 text-sm text-[#65758b]">
          {active ? 'Appears after the first few exchanges.' : 'Shows while you record.'}
        </p>
      ) : (
        <div className="mt-2 space-y-3">
          {GROUPS.map(({ key, title }) =>
            draft && (draft[key] ?? []).length ? (
              <div key={key}>
                <h3 className="text-xs font-semibold text-[#65758b]">{title}</h3>
                <ul className="mt-1 space-y-0.5">
                  {(draft[key] ?? []).map((line) => (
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

import clsx from 'clsx';
import React, { forwardRef, useImperativeHandle, useState } from 'react';
import { AyahComposer } from '../ayah/AyahComposer';
import { EVIDENCE_COMPOSER_PHRASES, EVIDENCE_STARTERS } from '../../lib/evidenceStarters';
import { scribeChip } from '../../lib/scribeUi';
import { scribeApi, type EvidenceAnswer } from '../../services/scribeService';

export type EvidenceAskBarHandle = {
  ask: (question: string) => void;
};

type Props = {
  patientId?: string;
  onAnswer: (answer: EvidenceAnswer) => void;
  onBusyChange?: (busy: boolean) => void;
};

export const EvidenceAskBar = forwardRef<EvidenceAskBarHandle, Props>(function EvidenceAskBar(
  { patientId, onAnswer, onBusyChange },
  ref,
) {
  const [question, setQuestion] = useState('');
  const [aboutPatient, setAboutPatient] = useState(Boolean(patientId));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ask = async (text?: string) => {
    const q = (text ?? question).trim();
    if (!q || busy) return;
    setBusy(true);
    onBusyChange?.(true);
    setError(null);
    try {
      onAnswer(await scribeApi.askEvidence(q, aboutPatient ? patientId : undefined));
      setQuestion('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Evidence could not answer just now.');
    } finally {
      setBusy(false);
      onBusyChange?.(false);
    }
  };

  useImperativeHandle(ref, () => ({
    ask: (q: string) => {
      void ask(q);
    },
  }));

  return (
    <div className="shrink-0 border-t border-[var(--glass-edge)] bg-[var(--glass-bg-subtle)] clinic-panel-pad !pt-4 !pb-5">
      <div className="mx-auto w-full max-w-4xl">
        <div className="mb-2 text-center">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-[#65758b]">Examples</span>
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            {EVIDENCE_STARTERS.map((starter) => (
              <button
                key={starter.id}
                type="button"
                disabled={busy}
                onClick={() => void ask(starter.question)}
                className={clsx(
                  scribeChip,
                  'cursor-pointer border border-[var(--glass-border)] bg-white py-1 shadow-[var(--glass-shadow-soft)] ring-1 ring-[var(--glass-edge)] transition-all hover:border-anixi-green/40 hover:ring-anixi-green/25 disabled:opacity-60',
                )}
              >
                {starter.title}
              </button>
            ))}
          </div>
        </div>

        <AyahComposer
          input={question}
          onInputChange={setQuestion}
          onSend={(value) => void ask(value)}
          streaming={busy}
          placeholder="Clinical question: doses, guidelines, interactions…"
          typewriterPhrases={EVIDENCE_COMPOSER_PHRASES}
          compact
          className="w-full [&_textarea]:!min-h-[3.25rem] [&_textarea]:!max-h-28 [&_textarea]:!py-2.5"
        />

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#65758b]">
          <span>Enter to send · Shift+Enter for a new line · Every claim should have a source</span>
          {patientId ? (
            <label className="flex cursor-pointer items-center gap-2 text-[#475467]">
              <input
                type="checkbox"
                className="h-3.5 w-3.5 rounded border-[var(--glass-border)] text-anixi-green"
                checked={aboutPatient}
                onChange={(e) => setAboutPatient(e.target.checked)}
              />
              Use patient chart
            </label>
          ) : null}
        </div>
        {busy ? (
          <p className="mt-2 text-sm text-[#65758b]">Searching SA STG, WHO, NICE, and journals (up to about 30 seconds).</p>
        ) : null}
        {error ? <p className="mt-2 text-sm text-red-700">{error}</p> : null}
      </div>
    </div>
  );
});

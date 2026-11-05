import clsx from 'clsx';
import React, { useEffect, useState } from 'react';
import { EvidenceAnswerView, EvidenceAsk } from '../components/evidence/EvidencePanel';
import { PageShell } from '../components/page-layout';
import { scribeApi, type EvidenceAnswer } from '../services/scribeService';

/** Anixi Evidence: cited answers from SA and international guidelines and journals. */
export default function EvidencePage() {
  const [tab, setTab] = useState<'recent' | 'saved'>('recent');
  const [answers, setAnswers] = useState<EvidenceAnswer[]>([]);

  useEffect(() => {
    // Switching tabs quickly must not let the slower, older request win.
    let ignore = false;
    void scribeApi
      .evidenceHistory(tab === 'saved')
      .then((rows) => {
        if (!ignore) setAnswers(rows);
      })
      .catch(() => {
        if (!ignore) setAnswers([]);
      });
    return () => {
      ignore = true;
    };
  }, [tab]);

  // My library only shows saved answers, including after one is unsaved or a new one is asked here.
  const visible = tab === 'saved' ? answers.filter((a) => a.saved) : answers;

  const replace = (next: EvidenceAnswer) => setAnswers((prev) => prev.map((a) => (a.id === next.id ? next : a)));

  return (
    <PageShell>
      <h1 className="text-lg font-semibold text-[#1d2939]">Evidence</h1>
      <p className="mb-3 text-sm text-[#65758b]">
        Answers from South African Standard Treatment Guidelines, WHO, NICE and major journals, with a source for every
        claim.
      </p>
      <EvidenceAsk onAnswer={(answer) => setAnswers((prev) => [answer, ...prev])} />
      <nav className="mt-4 flex gap-4 border-b border-[#e1e7ef] text-sm">
        {(['recent', 'saved'] as const).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={clsx(
              '-mb-px border-b-2 pb-2 font-semibold',
              tab === key ? 'border-[#427160] text-[#1d2939]' : 'border-transparent text-[#65758b]',
            )}
          >
            {key === 'recent' ? 'Recent' : 'My library'}
          </button>
        ))}
      </nav>
      <div className="mt-3 space-y-3">
        {visible.map((answer) => (
          <EvidenceAnswerView key={answer.id} answer={answer} onSaved={replace} />
        ))}
        {!visible.length ? <p className="text-sm text-[#65758b]">Nothing here yet.</p> : null}
      </div>
    </PageShell>
  );
}

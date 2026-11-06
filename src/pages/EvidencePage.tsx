import clsx from 'clsx';
import React, { useEffect, useRef, useState } from 'react';
import { ArrowPathIcon } from '@heroicons/react/24/outline';
import { EvidenceAnswerView } from '../components/evidence/EvidencePanel';
import { EvidenceAskBar, type EvidenceAskBarHandle } from '../components/evidence/EvidenceAskBar';
import { PageShell } from '../components/page-layout';
import { EVIDENCE_STARTERS } from '../lib/evidenceStarters';
import { scribeSectionTitle } from '../lib/scribeUi';
import { scribeApi, type EvidenceAnswer } from '../services/scribeService';

/** Anixi Evidence: cited answers from SA and international guidelines and journals. */
export default function EvidencePage() {
  const [tab, setTab] = useState<'recent' | 'saved'>('recent');
  const [answers, setAnswers] = useState<EvidenceAnswer[]>([]);
  const [loading, setLoading] = useState(true);
  const [asking, setAsking] = useState(false);
  const askBarRef = useRef<EvidenceAskBarHandle>(null);

  useEffect(() => {
    let ignore = false;
    setLoading(true);
    void scribeApi
      .evidenceHistory(tab === 'saved')
      .then((rows) => {
        if (!ignore) setAnswers(rows);
      })
      .catch(() => {
        if (!ignore) setAnswers([]);
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [tab]);

  const visible = tab === 'saved' ? answers.filter((a) => a.saved) : answers;

  const replace = (next: EvidenceAnswer) => setAnswers((prev) => prev.map((a) => (a.id === next.id ? next : a)));

  const prepend = (answer: EvidenceAnswer) => {
    setAnswers((prev) => [answer, ...prev.filter((a) => a.id !== answer.id)]);
    setTab('recent');
  };

  const showEmpty = !loading && !visible.length;

  return (
    <PageShell maxWidth="wide" className="flex min-h-0 flex-1 flex-col !py-4 !pb-0 sm:!py-5 sm:!pb-0">
      <div className="clinic-panel flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="min-h-0 flex-1 overflow-y-auto clinic-panel-pad">
          <div className="mx-auto w-full max-w-4xl">
              <header className="flex flex-col gap-4 border-b border-[var(--glass-edge)] pb-5 sm:flex-row sm:items-end sm:justify-between">
                <div className="min-w-0">
                  <h1 className={clsx(scribeSectionTitle, 'text-xl')}>Evidence</h1>
                  <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#65758b]">
                    Cited answers from South African STG, WHO, NICE, and major journals — with a linked source for every
                    claim.
                  </p>
                </div>
                <nav className="flex shrink-0 gap-2" aria-label="Evidence history">
                  {(['recent', 'saved'] as const).map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setTab(key)}
                      className={clsx(
                        'rounded-full px-4 py-2 text-sm font-semibold transition-all',
                        tab === key
                          ? 'bg-anixi-green text-white shadow-sm'
                          : 'border border-[var(--glass-border)] bg-white/80 text-[#65758b] hover:border-anixi-green/30',
                      )}
                    >
                      {key === 'recent' ? 'Recent' : 'My library'}
                    </button>
                  ))}
                </nav>
              </header>

              <div className="mt-6 space-y-4 pb-6">
                {loading ? (
                  <p className="flex items-center gap-2 text-sm text-[#65758b]">
                    <ArrowPathIcon className="h-4 w-4 animate-spin" aria-hidden />
                    Loading your history…
                  </p>
                ) : null}

                {asking && !loading ? (
                  <div className="clinic-panel-pad flex items-center gap-3 !py-4">
                    <ArrowPathIcon className="h-5 w-5 animate-spin text-anixi-green" aria-hidden />
                    <div>
                      <p className="text-sm font-semibold text-[#344256]">Ayah is searching the evidence</p>
                      <p className="text-xs text-[#65758b]">Guidelines and journals — this can take up to half a minute.</p>
                    </div>
                  </div>
                ) : null}

                {visible.map((answer) => (
                  <EvidenceAnswerView key={answer.id} answer={answer} onSaved={replace} />
                ))}

                {showEmpty ? (
                  <div className="pt-2">
                    <p className="text-sm font-medium text-[#344256]">
                      {tab === 'saved' ? 'Save answers you trust' : 'Start with a clinical question'}
                    </p>
                    <p className="mt-1 text-sm text-[#65758b]">
                      {tab === 'saved'
                        ? 'Bookmark any recent answer to build your personal library.'
                        : 'Pick a topic below or ask in the box at the bottom of this panel.'}
                    </p>
                    {tab === 'recent' ? (
                      <ul className="mt-5 grid gap-3 sm:grid-cols-3">
                        {EVIDENCE_STARTERS.map((starter) => {
                          const Icon = starter.Icon;
                          return (
                            <li key={starter.id}>
                              <button
                                type="button"
                                disabled={asking}
                                onClick={() => askBarRef.current?.ask(starter.question)}
                                className="group flex h-full w-full flex-col rounded-2xl border border-[#cfd8dc] bg-white p-4 text-left shadow-[0_1px_3px_rgba(28,39,49,0.06),0_4px_12px_rgba(28,39,49,0.04)] ring-1 ring-[var(--glass-edge)] transition-all hover:border-anixi-green/45 hover:ring-2 hover:ring-anixi-green/20 disabled:opacity-60 sm:p-5"
                              >
                                <span className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--glass-edge)] bg-[#eef4f1] shadow-sm transition-colors group-hover:border-anixi-green/25 group-hover:bg-white">
                                  <Icon className="h-5 w-5 text-anixi-green" aria-hidden />
                                </span>
                                <span className="font-heading text-sm font-semibold text-[#344256]">{starter.title}</span>
                                <span className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-[#65758b]">
                                  {starter.question}
                                </span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </div>
          </div>

        <EvidenceAskBar ref={askBarRef} onAnswer={prepend} onBusyChange={setAsking} />
      </div>
    </PageShell>
  );
}

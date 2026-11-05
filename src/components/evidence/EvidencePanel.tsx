import { BookmarkIcon, MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import { BookmarkIcon as BookmarkSolidIcon } from '@heroicons/react/24/solid';
import React, { useState } from 'react';
import { scribeApi, type EvidenceAnswer } from '../../services/scribeService';

/** The answer with its numbered sources; [n] markers link to the source list. */
export function EvidenceAnswerView({ answer, onSaved }: { answer: EvidenceAnswer; onSaved?: (next: EvidenceAnswer) => void }) {
  const parts = answer.answer.split(/(\[[0-9, ]+\])/g);
  return (
    <div className="rounded-xl bg-white p-4 ring-1 ring-[#e1e7ef]">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-semibold text-[#1d2939]">{answer.question}</p>
        <button
          type="button"
          aria-label={answer.saved ? 'Remove from library' : 'Save to library'}
          onClick={() => void scribeApi.saveEvidence(answer.id, !answer.saved).then((next) => onSaved?.(next))}
        >
          {answer.saved ? (
            <BookmarkSolidIcon className="h-5 w-5 text-[#427160]" />
          ) : (
            <BookmarkIcon className="h-5 w-5 text-[#65758b]" />
          )}
        </button>
      </div>
      <div className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[#1d2939]">
        {parts.map((part, index) =>
          /^\[[0-9, ]+\]$/.test(part) ? (
            <sup key={index} className="ml-0.5 font-semibold text-[#427160]">
              {part}
            </sup>
          ) : (
            <React.Fragment key={index}>{part}</React.Fragment>
          ),
        )}
      </div>
      {answer.citations.length ? (
        <ol className="mt-3 space-y-1 border-t border-[#eef2f6] pt-3">
          {answer.citations.map((c) => (
            <li key={c.n} className="text-xs text-[#475467]">
              <span className="font-semibold text-[#427160]">[{c.n}]</span>{' '}
              <a href={c.url} target="_blank" rel="noreferrer noopener" className="underline">
                {c.title}
              </a>
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-3 text-xs text-[#98a2b3]">No sources were attached to this answer: verify before use.</p>
      )}
      <p className="mt-2 text-[11px] text-[#98a2b3]">Supports your clinical judgment. Check the source before acting.</p>
    </div>
  );
}

/** Ask a clinical question; optionally about a specific patient (their chart is taken into account). */
export function EvidenceAsk({
  patientId,
  onAnswer,
  placeholder = 'Ask a clinical question: doses, guidelines, interactions, investigations...',
}: {
  patientId?: string;
  onAnswer: (answer: EvidenceAnswer) => void;
  placeholder?: string;
}) {
  const [question, setQuestion] = useState('');
  const [aboutPatient, setAboutPatient] = useState(Boolean(patientId));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ask = async () => {
    if (!question.trim()) return;
    setBusy(true);
    setError(null);
    try {
      onAnswer(await scribeApi.askEvidence(question, aboutPatient ? patientId : undefined));
      setQuestion('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Evidence could not answer just now.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void ask();
      }}
    >
      <div className="flex gap-2">
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={placeholder}
          className="flex-1 rounded-xl border border-[#d0d5dd] px-3 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={busy || !question.trim()}
          className="inline-flex items-center gap-1 rounded-xl bg-[#427160] px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          <MagnifyingGlassIcon className="h-4 w-4" />
          {busy ? 'Searching...' : 'Ask'}
        </button>
      </div>
      {patientId ? (
        <label className="mt-1 flex items-center gap-2 text-xs text-[#475467]">
          <input type="checkbox" checked={aboutPatient} onChange={(e) => setAboutPatient(e.target.checked)} />
          Apply to this patient (uses their conditions, medicines and allergies)
        </label>
      ) : null}
      {busy ? <p className="mt-1 text-xs text-[#65758b]">Searching guidelines and journals. This takes up to half a minute.</p> : null}
      {error ? <p className="mt-1 text-xs text-red-700">{error}</p> : null}
    </form>
  );
}

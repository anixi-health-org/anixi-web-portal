import React, { useId, useState } from 'react';
import clsx from 'clsx';
import {
  CheckCircleIcon,
  ChevronDownIcon,
  ExclamationTriangleIcon,
  InformationCircleIcon,
} from '@heroicons/react/24/outline';
import type { AyahResponse, AyahTone } from '../../lib/ayahResponse';

const STATUS: Record<AyahResponse['status'], { label: string; className: string }> = {
  success: { label: 'Done', className: 'bg-[#eef4f1] text-[#427160]' },
  info: { label: 'Answer', className: 'bg-[#eef4f1] text-[#427160]' },
  partial_success: { label: 'Partial answer', className: 'bg-amber-50 text-amber-800' },
  needs_confirmation: { label: 'Needs your decision', className: 'bg-amber-50 text-amber-800' },
  failed: { label: 'Could not finish', className: 'bg-rose-50 text-rose-700' },
};

function toneValue(tone: AyahTone | null): string {
  if (tone === 'warning') return 'text-amber-700';
  if (tone === 'critical') return 'text-rose-700';
  return 'text-[#1c2731]';
}

function FindingIcon({ tone }: { tone: AyahTone | null }) {
  if (tone === 'warning' || tone === 'critical') {
    return (
      <ExclamationTriangleIcon
        className={clsx('mt-0.5 h-4 w-4 shrink-0', tone === 'critical' ? 'text-rose-600' : 'text-amber-600')}
        aria-hidden
      />
    );
  }
  if (tone === 'success') {
    return <CheckCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#427160]" aria-hidden />;
  }
  return <InformationCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#65758b]" aria-hidden />;
}

type Props = {
  response: AyahResponse;
  /** True while Ayah is answering, so a second choice cannot be sent. */
  disabled?: boolean;
  /** The chosen option's prompt, sent back to Ayah as the user's next message. */
  onChoose: (prompt: string) => void;
};

/** Ayah's structured answer: headline numbers, findings, caveats, and a next-step choice. */
export function AyahResponseCard({ response, disabled = false, onChoose }: Props) {
  const [selected, setSelected] = useState(0);
  const [showChecks, setShowChecks] = useState(false);
  const group = useId();
  const status = STATUS[response.status] ?? STATUS.info;
  const next = response.nextAction;

  return (
    <article className="space-y-4 rounded-2xl bg-white p-4 text-left shadow-[0_1px_2px_rgba(28,39,49,0.04)] ring-1 ring-[#eceae6] sm:p-5">
      <header className="flex items-start justify-between gap-3">
        <h3 className="text-[15px] font-semibold leading-snug text-[#1c2731]">{response.title}</h3>
        <span className={clsx('shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold', status.className)}>
          {status.label}
        </span>
      </header>

      {response.lead ? (
        <p className="-mt-2 text-sm leading-relaxed text-[#475569]">{response.lead}</p>
      ) : null}

      {response.metrics.length ? (
        <div className="flex flex-wrap gap-2.5">
          {response.metrics.map((metric) => (
            <div
              key={metric.label}
              className="min-w-0 flex-[1_1_8.5rem] rounded-xl bg-[#f7f6f3] px-3.5 py-3 ring-1 ring-[#eceae6]"
            >
              <p className={clsx('break-words text-2xl font-bold leading-none tabular-nums', toneValue(metric.tone))}>
                {metric.value}
              </p>
              <p className="mt-1.5 text-xs text-[#475569]">{metric.label}</p>
              {metric.hint ? <p className="mt-0.5 text-[11px] text-[#94a3b8]">{metric.hint}</p> : null}
            </div>
          ))}
        </div>
      ) : null}

      {response.findings.length ? (
        <section>
          <h4 className="mb-2 text-[13px] font-semibold text-[#1c2731]">Key findings</h4>
          <ul className="space-y-2.5">
            {response.findings.map((finding) => (
              <li key={finding.heading} className="flex gap-2.5">
                <FindingIcon tone={finding.tone} />
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-[#1c2731]">{finding.heading}</p>
                  <p className="text-[13px] leading-relaxed text-[#475569]">{finding.detail}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {response.table ? (
        <section>
          {response.table.caption ? (
            <h4 className="mb-2 text-[13px] font-semibold text-[#1c2731]">{response.table.caption}</h4>
          ) : null}
          <div className="overflow-x-auto rounded-xl ring-1 ring-[#eceae6]">
            <table className="w-full border-collapse text-[13px]">
              <thead className="bg-[#f7f6f3]">
                <tr>
                  {response.table.columns.map((column, index) => (
                    <th key={index} scope="col" className="px-3 py-2 text-left font-semibold text-[#475569]">
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {response.table.rows.map((row, rowIndex) => (
                  <tr key={rowIndex} className="border-t border-[#f1efeb]">
                    {row.map((cell, cellIndex) => (
                      <td key={cellIndex} className="px-3 py-2 tabular-nums text-[#1c2731]">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {response.limitations.length ? (
        <section className="flex gap-2.5 rounded-xl bg-amber-50/70 px-3.5 py-3 ring-1 ring-amber-100">
          <ExclamationTriangleIcon className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden />
          <ul className="space-y-1 text-[13px] leading-relaxed text-amber-900">
            {response.limitations.map((limit) => (
              <li key={limit}>{limit}</li>
            ))}
          </ul>
        </section>
      ) : null}

      {next ? (
        <section className="space-y-2.5 rounded-xl bg-[#fbfaf8] p-3.5 ring-1 ring-[#e3e0da]">
          <h4 className="text-sm font-semibold text-[#1c2731]">{next.question}</h4>
          {next.submitLabel ? (
            <>
              <div role="radiogroup" aria-label={next.question} className="space-y-1">
                {next.options.map((option, index) => (
                  <label
                    key={option.label}
                    className={clsx(
                      'flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-[#1c2731] ring-1',
                      selected === index ? 'bg-white ring-[#d6d2ca]' : 'ring-transparent hover:bg-white/70',
                    )}
                  >
                    <input
                      type="radio"
                      name={group}
                      checked={selected === index}
                      disabled={disabled}
                      onChange={() => setSelected(index)}
                      className="h-4 w-4 accent-[#427160]"
                    />
                    {option.label}
                  </label>
                ))}
              </div>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onChoose(next.options[selected]?.prompt ?? next.options[0].prompt)}
                className="w-full rounded-lg bg-[#1c2731] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#2b3a47] disabled:opacity-50"
              >
                {next.submitLabel}
              </button>
            </>
          ) : (
            <div className="flex flex-wrap gap-2">
              {next.options.map((option) => (
                <button
                  key={option.label}
                  type="button"
                  disabled={disabled}
                  onClick={() => onChoose(option.prompt)}
                  className="rounded-lg bg-white px-3 py-1.5 text-sm font-medium text-[#1c2731] ring-1 ring-[#d6d2ca] hover:ring-[#427160]/40 disabled:opacity-50"
                >
                  {option.label}
                </button>
              ))}
            </div>
          )}
          <p className="text-[11px] text-[#94a3b8]">
            Choosing asks Ayah to prepare it. Nothing changes until you approve the card.
          </p>
        </section>
      ) : null}

      {response.checks.length ? (
        <footer className="border-t border-[#f1efeb] pt-2.5">
          <button
            type="button"
            onClick={() => setShowChecks((open) => !open)}
            aria-expanded={showChecks}
            className="inline-flex items-center gap-1 text-xs text-[#65758b] hover:text-[#1c2731]"
          >
            What Ayah checked ({response.checks.length})
            <ChevronDownIcon className={clsx('h-3.5 w-3.5 transition-transform', showChecks && 'rotate-180')} />
          </button>
          {showChecks ? (
            <ol className="mt-2 list-decimal space-y-0.5 pl-5 text-xs leading-relaxed text-[#65758b]">
              {response.checks.map((check, index) => (
                <li
                  key={index}
                  className={clsx(check.status === 'failed' && 'text-rose-700', check.status === 'skipped' && 'text-[#94a3b8]')}
                >
                  {check.step}
                </li>
              ))}
            </ol>
          ) : null}
        </footer>
      ) : null}
    </article>
  );
}

export default AyahResponseCard;

import { ChevronDownIcon } from '@heroicons/react/24/outline';
import clsx from 'clsx';
import React from 'react';
import type { NoteTemplate } from '../../services/scribeService';
import { scribeFieldLabel, scribeInput } from '../../lib/scribeUi';

type Props = {
  templates: NoteTemplate[];
  value: string;
  /** The clinician's default template, marked in the list. */
  defaultKey?: string;
  onChange: (key: string) => void;
  disabled?: boolean;
  className?: string;
  /** Compact labelled control for the active session toolbar. */
  variant?: 'default' | 'toolbar';
};

/** Pick the note layout Ayah writes into: the clinician's and practice's templates first, then the Anixi library. */
export function TemplateSelect({
  templates,
  value,
  defaultKey,
  onChange,
  disabled,
  className,
  variant = 'default',
}: Props) {
  const mine = templates.filter((t) => !t.builtIn);
  const builtIn = templates.filter((t) => t.builtIn);
  const label = (t: NoteTemplate) => (t.key === defaultKey ? `${t.name} (your default)` : t.name);
  const selectClass =
    className ??
    (variant === 'toolbar'
      ? clsx(
          'w-full min-w-0 appearance-none rounded-xl border border-[var(--glass-edge)] bg-white/90 py-2 pl-3 pr-9',
          'text-sm font-medium text-[#344256] shadow-sm ring-0 transition-colors',
          'hover:border-anixi-green/35 hover:bg-white focus:border-anixi-green/50 focus:outline-none focus:ring-2 focus:ring-anixi-green/20',
        )
      : scribeInput);

  const select = (
    <select
      aria-label="Note template"
      value={value}
      disabled={disabled || !templates.length}
      onChange={(e) => onChange(e.target.value)}
      className={selectClass}
    >
      {!templates.length ? <option value={value}>Loading templates...</option> : null}
      {mine.length ? (
        <optgroup label="Yours and your practice’s">
          {mine.map((t) => (
            <option key={t.key} value={t.key}>
              {label(t)}
            </option>
          ))}
        </optgroup>
      ) : null}
      {builtIn.length ? (
        <optgroup label="Anixi library">
          {builtIn.map((t) => (
            <option key={t.key} value={t.key}>
              {label(t)}
            </option>
          ))}
        </optgroup>
      ) : null}
    </select>
  );

  if (variant === 'toolbar') {
    return (
      <label className="block min-w-0">
        <span className={clsx(scribeFieldLabel, '!mt-0 text-[10px] tracking-wider')}>Note template</span>
        <SelectWithChevron>{select}</SelectWithChevron>
      </label>
    );
  }

  return select;
}

function SelectWithChevron({ children }: { children: React.ReactElement }) {
  return (
    <div className="relative mt-1 min-w-0">
      {children}
      <ChevronDownIcon
        className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#65758b]"
        aria-hidden
      />
    </div>
  );
}

/** "Subjective, Objective, Assessment, Plan": what the note will contain. */
export function templateSectionList(templates: NoteTemplate[], key: string): string {
  const template = templates.find((t) => t.key === key);
  return template ? template.sections.map((s) => s.title).join(', ') : '';
}
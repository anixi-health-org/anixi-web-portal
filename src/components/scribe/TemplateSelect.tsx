import React from 'react';
import type { NoteTemplate } from '../../services/scribeService';
import { scribeInput } from '../../lib/scribeUi';

type Props = {
  templates: NoteTemplate[];
  value: string;
  /** The clinician's default template, marked in the list. */
  defaultKey?: string;
  onChange: (key: string) => void;
  disabled?: boolean;
  className?: string;
};

/** Pick the note layout Ayah writes into: the clinician's and practice's templates first, then the Anixi library. */
export function TemplateSelect({ templates, value, defaultKey, onChange, disabled, className }: Props) {
  const mine = templates.filter((t) => !t.builtIn);
  const builtIn = templates.filter((t) => t.builtIn);
  const label = (t: NoteTemplate) => (t.key === defaultKey ? `${t.name} (your default)` : t.name);
  return (
    <select
      aria-label="Note template"
      value={value}
      disabled={disabled || !templates.length}
      onChange={(e) => onChange(e.target.value)}
      className={className ?? scribeInput}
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
}

/** "Subjective, Objective, Assessment, Plan": what the note will contain. */
export function templateSectionList(templates: NoteTemplate[], key: string): string {
  const template = templates.find((t) => t.key === key);
  return template ? template.sections.map((s) => s.title).join(', ') : '';
}

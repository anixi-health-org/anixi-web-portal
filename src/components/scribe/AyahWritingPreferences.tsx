import { ChevronDownIcon, SparklesIcon } from '@heroicons/react/24/outline';
import clsx from 'clsx';
import React, { useState } from 'react';
import type { NoteStyle } from '../../services/scribeService';
import { scribeSectionTitle, scribeTextarea } from '../../lib/scribeUi';

type Props = {
  style: NoteStyle;
  onChange: (next: NoteStyle) => void;
  onSavePreferences: (preferences: string) => void;
  onToggleLearning: (enabled: boolean) => void;
  onClearLearned: () => void;
  variant?: 'panel' | 'footer';
};

export function AyahWritingPreferences({
  style,
  onChange,
  onSavePreferences,
  onToggleLearning,
  onClearLearned,
  variant = 'panel',
}: Props) {
  const [expanded, setExpanded] = useState(variant !== 'footer');

  const statusLine =
    style.learned ||
    `${style.editsSeen} edit${style.editsSeen === 1 ? '' : 's'} seen · learns your style after 3`;

  const body = (
    <div className={clsx(variant === 'footer' && expanded && 'pt-3')}>
      {variant !== 'footer' ? (
        <div className="flex items-start gap-2">
          <SparklesIcon className="mt-0.5 h-5 w-5 shrink-0 text-anixi-green" aria-hidden />
          <div className="min-w-0 flex-1">
            <h2 className={scribeSectionTitle}>How Ayah writes for you</h2>
            <p className="mt-0.5 text-xs leading-relaxed text-[#65758b]">
              Tell Ayah your preferences, and let her learn from the changes you make to her drafts.
            </p>
          </div>
        </div>
      ) : null}
      <textarea
        value={style.preferences}
        onChange={(e) => onChange({ ...style, preferences: e.target.value })}
        onBlur={() => onSavePreferences(style.preferences)}
        rows={variant === 'footer' ? 2 : 3}
        placeholder="e.g. Use 'pt' for patient. Plan as a numbered list. Leave out normal findings."
        className={clsx(scribeTextarea, variant === 'footer' ? '!mt-0 !min-h-[3.5rem]' : 'mt-3')}
      />
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <label className="flex cursor-pointer items-center gap-2 text-sm text-[#344256]">
          <input
            type="checkbox"
            className="h-4 w-4 rounded border-[var(--glass-border)] text-anixi-green focus:ring-anixi-green/30"
            checked={style.learningEnabled}
            onChange={(e) => onToggleLearning(e.target.checked)}
          />
          Learn from my edits
        </label>
        {style.learned ? (
          <button type="button" onClick={onClearLearned} className="btn-ghost !px-0 text-xs text-red-700">
            Forget learned style
          </button>
        ) : null}
      </div>
      <p className={clsx('mt-2 text-xs', style.learned ? 'text-[#344256]' : 'text-[#65758b]')}>{statusLine}</p>
    </div>
  );

  if (variant === 'footer') {
    return (
      <footer className="glass-header shrink-0 border-t border-[var(--glass-edge)]">
        <div className="mx-auto max-w-6xl px-4 py-2 sm:px-5 lg:px-8">
          <button
            type="button"
            onClick={() => setExpanded((open) => !open)}
            className="flex w-full items-center justify-between gap-3 rounded-xl px-1 py-1.5 text-left transition-colors hover:bg-white/40"
            aria-expanded={expanded}
          >
            <span className="flex min-w-0 items-center gap-2">
              <SparklesIcon className="h-5 w-5 shrink-0 text-anixi-green" aria-hidden />
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-[#344256]">How Ayah writes for you</span>
                {!expanded ? (
                  <span className="block truncate text-xs text-[#65758b]">{statusLine}</span>
                ) : null}
              </span>
            </span>
            <ChevronDownIcon
              className={clsx('h-5 w-5 shrink-0 text-[#65758b] transition-transform', expanded && 'rotate-180')}
              aria-hidden
            />
          </button>
          {expanded ? body : null}
        </div>
      </footer>
    );
  }

  return <div className="clinic-panel-pad">{body}</div>;
}

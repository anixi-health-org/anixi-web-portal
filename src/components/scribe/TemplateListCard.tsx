import { DocumentDuplicateIcon, MicrophoneIcon, PencilSquareIcon, StarIcon, TrashIcon } from '@heroicons/react/24/outline';
import clsx from 'clsx';
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import type { NoteTemplate } from '../../services/scribeService';
import {
  scribeBtnDanger,
  scribeBtnPrimary,
  scribeBtnSecondary,
  scribeBtnSm,
  scribeChip,
  scribeFieldLabel,
} from '../../lib/scribeUi';

type Props = {
  template: NoteTemplate;
  specialtyLabel?: string;
  mine: boolean;
  isDefault: boolean;
  onMakeDefault: () => void;
  onEdit: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
};

export function TemplateListCard({
  template,
  specialtyLabel,
  mine,
  isDefault,
  onMakeDefault,
  onEdit,
  onDuplicate,
  onDelete,
}: Props) {
  const source = template.builtIn
    ? 'Anixi library'
    : template.visibility === 'practice'
      ? 'Practice'
      : 'Private';

  const [open, setOpen] = useState(false);

  return (
    <li className="glass-stat group relative flex min-h-0 flex-col overflow-hidden rounded-2xl p-4 transition-[box-shadow,transform] duration-200 hover:shadow-[var(--glass-shadow)] sm:p-5">
      <span
        className="pointer-events-none absolute inset-x-0 top-0 h-[3px] rounded-t-2xl bg-gradient-to-r from-anixi-green/55 via-anixi-green/18 to-transparent"
        aria-hidden
      />

      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-anixi-green">{source}</p>
        <h3 className="mt-0.5 font-heading text-base font-bold text-[#1a4d4d]">{template.name}</h3>
        {template.description ? (
          <p className="mt-1 text-sm leading-snug text-[#65758b]">{template.description}</p>
        ) : null}
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {isDefault ? <span className={scribeChip}>Your default</span> : null}
          {template.specialty ? (
            <span className={scribeChip}>
              {specialtyLabel ?? template.specialty.replace(/_/g, ' ')}
            </span>
          ) : null}
          <span className="text-[11px] font-medium text-[#94a3b8]">{template.sections.length} sections</span>
        </div>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="mt-3 text-xs font-semibold text-anixi-green hover:underline"
        >
          {open ? 'Hide sections' : 'Section layout'}
        </button>
        {open ? (
          <ol className="mt-2 space-y-2 border-t border-[var(--glass-edge)] pt-2">
            {template.guidance ? (
              <li className="text-xs leading-relaxed text-[#65758b]">
                <span className={scribeFieldLabel}>Note guidance</span>
                <span className="mt-0.5 block normal-case tracking-normal text-[#475467]">{template.guidance}</span>
              </li>
            ) : null}
            {template.sections.map((section, index) => (
              <li key={section.key || section.title} className="text-xs leading-relaxed text-[#475467]">
                <span className="font-semibold text-[#1a4d4d]">
                  {index + 1}. {section.title}
                </span>
                <span className="text-[#94a3b8]"> ({section.style === 'bullets' ? 'bullets' : 'prose'})</span>
                {section.instruction ? <span className="mt-0.5 block">{section.instruction}</span> : null}
              </li>
            ))}
          </ol>
        ) : (
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {template.sections.map((section) => (
              <li key={section.key || section.title} className={scribeChip}>
                {section.title}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="mt-4 flex shrink-0 flex-wrap gap-2 border-t border-[var(--glass-edge)] pt-3">
        <Link
          to={`/scribe?${new URLSearchParams({ templateKey: template.key }).toString()}`}
          className={clsx(scribeBtnPrimary, scribeBtnSm, 'inline-flex items-center gap-1')}
        >
          <MicrophoneIcon className="h-3.5 w-3.5" aria-hidden />
          Start session
        </Link>
        {!isDefault ? (
          <button
            type="button"
            onClick={onMakeDefault}
            className={clsx(scribeBtnSecondary, scribeBtnSm, 'inline-flex items-center gap-1')}
          >
            <StarIcon className="h-3.5 w-3.5" aria-hidden />
            Default
          </button>
        ) : null}
        <button
          type="button"
          onClick={onDuplicate}
          className={clsx(scribeBtnSecondary, scribeBtnSm, 'inline-flex items-center gap-1')}
        >
          <DocumentDuplicateIcon className="h-3.5 w-3.5" aria-hidden />
          Duplicate
        </button>
        {mine ? (
          <>
            <button
              type="button"
              onClick={onEdit}
              className={clsx(scribeBtnSecondary, scribeBtnSm, 'inline-flex items-center gap-1')}
            >
              <PencilSquareIcon className="h-3.5 w-3.5" aria-hidden />
              Edit
            </button>
            <button
              type="button"
              onClick={onDelete}
              className={clsx(scribeBtnDanger, scribeBtnSm, 'inline-flex items-center gap-1')}
            >
              <TrashIcon className="h-3.5 w-3.5" aria-hidden />
              Delete
            </button>
          </>
        ) : null}
      </div>
    </li>
  );
}

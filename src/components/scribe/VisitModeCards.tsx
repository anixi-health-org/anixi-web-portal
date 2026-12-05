import {
  ChatBubbleBottomCenterTextIcon,
  MicrophoneIcon,
  PhoneIcon,
} from '@heroicons/react/24/outline';
import clsx from 'clsx';
import React from 'react';
import type { ScribeMode } from '../../services/scribeService';
import { TabBar, TabPill } from '../ui/TabPill';
import {
  scribeChoiceTile,
  scribeChoiceTileIdle,
  scribeChoiceTileSelected,
  scribeFieldLabel,
} from '../../lib/scribeUi';

const MODES: {
  value: ScribeMode;
  label: string;
  hint: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
    {
      value: 'in_person',
      label: 'In person',
      hint: 'This computer’s microphone',
      Icon: MicrophoneIcon,
    },
    {
      value: 'phone',
      label: 'Phone or other app',
      hint: 'WhatsApp, Zoom, Meet, Teams, or speakerphone',
      Icon: PhoneIcon,
    },
    {
      value: 'dictation',
      label: 'Dictation',
      hint: 'Solo dictation for a note or letter',
      Icon: ChatBubbleBottomCenterTextIcon,
    },
  ];

const SEGMENT_LABELS: Record<ScribeMode, string> = {
  in_person: 'In person',
  teleconsult: 'Video',
  phone: 'Remote',
  dictation: 'Dictate',
};

type Props = {
  value: ScribeMode;
  onChange: (mode: ScribeMode) => void;
  /** Dense row for new-session setup (fits without scrolling). */
  compact?: boolean;
};

/** Segmented control for new-session step 1. */
export function VisitModeSegment({ value, onChange }: Pick<Props, 'value' | 'onChange'>) {
  return (
    <TabBar className="w-full border border-[var(--glass-edge)] bg-white/55 p-1.5 shadow-sm ring-1 ring-black/[0.04]">
      {MODES.map((row) => {
        const Icon = row.Icon;
        const selected = value === row.value;
        return (
          <TabPill
            key={row.value}
            active={selected}
            onClick={() => onChange(row.value)}
            className={clsx(
              '!min-h-[3.25rem] !min-w-0 flex-1 flex-col gap-1 !px-2 !py-2.5 text-xs sm:!px-3',
              !selected &&
                '!border !border-[var(--glass-edge)] !bg-white/90 !shadow-sm !ring-1 !ring-black/[0.03] hover:!border-anixi-green/30',
            )}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span className="leading-tight">{SEGMENT_LABELS[row.value]}</span>
          </TabPill>
        );
      })}
    </TabBar>
  );
}

export function VisitModeCards({ value, onChange, compact = false }: Props) {
  if (compact) {
    return (
      <fieldset className="min-w-0">
        <legend className={scribeFieldLabel}>Visit type</legend>
        <div className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
          {MODES.map((row) => {
            const selected = value === row.value;
            const Icon = row.Icon;
            return (
              <button
                key={row.value}
                type="button"
                title={row.hint}
                onClick={() => onChange(row.value)}
                className={clsx(
                  'flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition-colors duration-200',
                  selected ? scribeChoiceTileSelected : scribeChoiceTileIdle,
                )}
              >
                <span
                  className={clsx(
                    'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border bg-white/90',
                    selected ? 'border-anixi-green/25' : 'border-[var(--glass-edge)]',
                  )}
                >
                  <Icon className={clsx('h-4 w-4', selected ? 'text-anixi-green' : 'text-[#65758b]')} />
                </span>
                <span className="min-w-0 text-xs font-semibold leading-snug text-[#344256] sm:text-sm">
                  {row.label}
                </span>
              </button>
            );
          })}
        </div>
      </fieldset>
    );
  }

  return (
    <fieldset className="min-w-0">
      <legend className={scribeFieldLabel}>Visit type</legend>
      <div className="mt-2 grid gap-3 sm:grid-cols-3">
        {MODES.map((row) => {
          const selected = value === row.value;
          const Icon = row.Icon;
          return (
            <button
              key={row.value}
              type="button"
              onClick={() => onChange(row.value)}
              className={clsx(
                scribeChoiceTile,
                selected ? scribeChoiceTileSelected : scribeChoiceTileIdle,
              )}
            >
              <span
                className={clsx(
                  'mb-2 flex h-9 w-9 items-center justify-center rounded-lg border bg-white/90',
                  selected ? 'border-anixi-green/25' : 'border-[var(--glass-edge)]',
                )}
              >
                <Icon className={clsx('h-5 w-5', selected ? 'text-anixi-green' : 'text-[#65758b]')} />
              </span>
              <span className="text-sm font-semibold text-[#344256]">{row.label}</span>
              <span className="mt-0.5 text-xs leading-snug text-[#65758b]">{row.hint}</span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

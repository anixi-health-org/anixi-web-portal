import clsx from 'clsx';
import React from 'react';
import { AyahComposer } from './AyahComposer';

type Props = {
  value: string;
  onChange: (value: string) => void;
  onCommit?: (value: string) => void;
  placeholder?: string;
  typewriterPhrases?: string[];
  hint?: string;
  label?: string;
  className?: string;
};

/** ChatGPT-style composer pinned to the bottom of a panel (Evidence, Scribe context, etc.). */
export function AyahBottomDock({
  value,
  onChange,
  onCommit,
  placeholder = 'Message Ayah…',
  typewriterPhrases,
  hint,
  label = 'Context for Ayah',
  className,
}: Props) {
  return (
    <div
      className={clsx(
        'shrink-0 border-t border-[var(--glass-edge)] bg-[var(--glass-bg-subtle)] px-4 py-3 sm:px-5 sm:py-4',
        className,
      )}
    >
      <div className="mx-auto w-full max-w-3xl">
        {label ? (
          <p className="mb-2 text-center text-[11px] font-semibold uppercase tracking-wide text-[#65758b]">
            {label}
          </p>
        ) : null}
        <AyahComposer
          input={value}
          onInputChange={onChange}
          onSend={() => undefined}
          streaming={false}
          placeholder={placeholder}
          typewriterPhrases={typewriterPhrases}
          compact
          hideSubmit
          onBlur={(text) => onCommit?.(text)}
          className="w-full [&_textarea]:!max-h-32 [&_textarea]:!min-h-[2.75rem] [&_textarea]:!py-2.5"
        />
        {hint ? <p className="mt-2 text-center text-xs text-[#65758b]">{hint}</p> : null}
      </div>
    </div>
  );
}

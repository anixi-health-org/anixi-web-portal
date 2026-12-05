import { XMarkIcon } from '@heroicons/react/24/outline';
import React, { useEffect, useRef } from 'react';
import type { TranscriptSegment } from '../../services/scribeService';

function timestamp(seconds?: number | null) {
  if (seconds == null) return null;
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

/** The button under a note section or an action: how many transcript lines support it. */
export function SourceButton({ sources, onOpen }: { sources?: string[]; onOpen: (sources: string[]) => void }) {
  if (!sources?.length) return null;
  return (
    <button
      type="button"
      onClick={() => onOpen(sources)}
      className="rounded-md px-1.5 py-0.5 text-xs font-medium text-[#427160] underline decoration-[#427160]/30 underline-offset-2 hover:decoration-[#427160]"
    >
      What was said ({sources.length} {sources.length === 1 ? 'line' : 'lines'})
    </button>
  );
}

/**
 * The transcript with the lines a sentence of the note came from marked, so the doctor can check
 * Ayah's note against what was actually said before signing it.
 */
export function WhatWasSaid({
  sources,
  segments,
  speakerLabel,
  onClose,
}: {
  sources: string[] | null;
  segments: TranscriptSegment[];
  speakerLabel: (speaker: string) => string;
  onClose: () => void;
}) {
  const firstRef = useRef<HTMLLIElement | null>(null);
  const marked = new Set(sources ?? []);

  useEffect(() => {
    if (!sources) return;
    firstRef.current?.scrollIntoView({ block: 'center' });
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sources, onClose]);

  if (!sources) return null;
  let firstSeen = false;
  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-[#344256]/20" onClick={onClose}>
      <aside
        role="dialog"
        aria-label="What was said"
        className="flex h-full w-full max-w-md flex-col bg-white shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex items-center justify-between border-b border-[#e1e7ef] px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-[#344256]">What was said</h2>
            <p className="text-xs text-[#65758b]">Marked lines are where this part of the note came from.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-[#65758b] hover:bg-[#f6f8f7]">
            <XMarkIcon className="h-5 w-5" />
          </button>
        </header>
        <ol className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-3">
          {segments.map((segment) => {
            const hit = marked.has(segment.id);
            const ref = hit && !firstSeen ? firstRef : undefined;
            if (hit) firstSeen = true;
            return (
              <li
                key={segment.id}
                ref={ref}
                className={
                  hit
                    ? 'rounded-lg border-l-4 border-[#427160] bg-[#eef4f1] px-3 py-2'
                    : 'px-3 py-1.5 text-[#65758b]'
                }
              >
                <p className="text-sm leading-relaxed">
                  <span className={`mr-2 text-xs font-semibold ${hit ? 'text-[#427160]' : ''}`}>
                    {speakerLabel(segment.speaker)}
                    {timestamp(segment.start) ? ` ${timestamp(segment.start)}` : ''}
                  </span>
                  <span className={hit ? 'text-[#344256]' : ''}>{segment.text}</span>
                </p>
              </li>
            );
          })}
          {!segments.length ? <li className="px-3 text-sm text-[#65758b]">The transcript was removed after the retention period.</li> : null}
        </ol>
      </aside>
    </div>
  );
}

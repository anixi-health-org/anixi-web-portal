import React from 'react';
import { SparklesIcon } from '@heroicons/react/24/outline';
import { useAskAnixiOptional } from '../../context/AskAnixiContext';
import type { AskAnixiContext, PageContextIds } from '../../services/askAnixiService';

type Props = {
  prompt: string;
  context?: AskAnixiContext;
  /** The record selected on this screen (lab report patient, invoice, claim, shift), sent with the screen. */
  ids?: PageContextIds;
  label?: string;
  className?: string;
};

export function AskAyahPageButton({ prompt, context, ids, label = 'Ask Ayah', className }: Props) {
  const ask = useAskAnixiOptional();
  if (!ask) return null;
  return (
    <button
      type="button"
      onClick={() => ask.openAskAnixi({ prompt, autoSend: true, context, pageIds: ids })}
      className={
        className ||
        'inline-flex items-center gap-1.5 rounded-full border border-[#427160]/30 bg-white px-3 py-1.5 text-xs font-semibold text-[#427160] hover:bg-[#f3f8f5]'
      }
    >
      <SparklesIcon className="h-3.5 w-3.5" />
      {label}
    </button>
  );
}

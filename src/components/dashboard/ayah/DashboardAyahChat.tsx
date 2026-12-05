import React, { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { SparklesIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { buildDashboardAyahBrief } from '../../../lib/dashboardIntent';
import {
  DASHBOARD_SUGGESTIONS,
  planDashboardRequest,
  shortAyahText,
  type DashboardReply,
} from '../../../lib/dashboardCompiler';
import { DASHBOARD_STARTERS } from '../../../lib/dashboardStarterPrompts';
import {
  fetchDoctorDashboardWorkspace,
  replaceDoctorDashboardWorkspace,
} from '../../../services/doctorDashboardService';
import { streamAskAnixi, formatAskAnixiError } from '../../../services/askAnixiService';
import { useAuth } from '../../../hooks/useAuth';
import { AyahComposer } from '../../ayah/AyahComposer';
import { AyahChartSources } from '../../ayah/AyahChartSources';
import {
  DASHBOARD_DOCK_PHRASES,
  DASHBOARD_LANDING_PHRASES,
} from '../../../lib/ayahComposerPhrases';
import type { DoctorDashboardWorkspace } from '../../../types/doctorDashboard';

type Props = {
  mode: 'landing' | 'dock';
  practiceSnapshot?: Record<string, unknown>;
  onCreatingChange?: (creating: boolean) => void;
  onWorkspaceSaved?: (workspace: DoctorDashboardWorkspace) => void;
  /** Ayah's latest reply. Owned by the page so it survives the landing to dock switch. */
  reply: DashboardReply | null;
  onReply: (reply: DashboardReply | null) => void;
  initialPrompt?: string;
};

function StarterPills({
  onSelect,
  disabled,
  centered,
}: {
  onSelect: (prompt: string) => void;
  disabled: boolean;
  centered?: boolean;
}) {
  return (
    <div
      className={clsx(
        'flex w-full items-center gap-1.5',
        centered
          ? 'flex-wrap justify-center'
          : 'flex-nowrap overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] sm:flex-wrap sm:justify-center [&::-webkit-scrollbar]:hidden',
      )}
    >
      {DASHBOARD_STARTERS.map((starter) => {
        const Icon = starter.icon;
        return (
          <button
            key={starter.prompt}
            type="button"
            disabled={disabled}
            title={starter.prompt}
            onClick={() => onSelect(starter.prompt)}
            className="ayah-pill inline-flex shrink-0 items-center gap-1.5 rounded-md border border-[#e8eaed] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#344256] hover:border-[#427160]/25 disabled:opacity-60"
          >
            <Icon className="h-3.5 w-3.5 text-[#65758b]" />
            <span className="whitespace-nowrap">{starter.shortLabel}</span>
          </button>
        );
      })}
    </div>
  );
}

function ReplyCard({
  reply,
  onDismiss,
  onSuggestion,
  disabled,
}: {
  reply: DashboardReply;
  onDismiss: () => void;
  onSuggestion: (prompt: string) => void;
  disabled: boolean;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={clsx(
        'animate-ayah-fade-in-up flex w-full items-start gap-2.5 rounded-lg border px-3 py-2.5 text-left motion-reduce:animate-none',
        reply.tone === 'warning'
          ? 'border-amber-200 bg-amber-50/70'
          : reply.tone === 'success'
            ? 'border-[#427160]/15 bg-[#f3f8f5]'
            : 'border-[#e8eaed] bg-[#fafafa]',
      )}
    >
      <SparklesIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#427160]" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-[13px] leading-snug text-[#344256]">{reply.text}</p>
        <AyahChartSources sources={reply.sources} />
        {reply.suggestions?.length ? (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {reply.suggestions.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                disabled={disabled}
                onClick={() => onSuggestion(suggestion)}
                className="rounded-full border border-[#dfe5ea] bg-white px-2.5 py-1 text-[11px] font-medium text-[#344256] hover:border-[#427160]/30 disabled:opacity-60"
              >
                {suggestion}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      <button
        type="button"
        onClick={onDismiss}
        className="shrink-0 rounded p-0.5 text-[#94a3b8] hover:text-[#344256]"
        aria-label="Dismiss"
      >
        <XMarkIcon className="h-4 w-4" />
      </button>
    </div>
  );
}

function workspaceKey(workspace: DoctorDashboardWorkspace): string {
  return JSON.stringify({ active: workspace.activeBoardId, boards: workspace.boards });
}

export function DashboardAyahChat({
  mode,
  practiceSnapshot,
  onCreatingChange,
  onWorkspaceSaved,
  reply,
  onReply: setReply,
  initialPrompt,
}: Props) {
  const { user } = useAuth();
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const seededRef = useRef(false);

  const askAyah = async (
    prompt: string,
    before: DoctorDashboardWorkspace,
    intent: Parameters<typeof buildDashboardAyahBrief>[1],
  ): Promise<DashboardReply> => {
    let streamed = '';
    let sources: string[] = [];
    try {
      await streamAskAnixi({
        message: buildDashboardAyahBrief(prompt, intent, practiceSnapshot),
        context: {
          practiceId: practiceSnapshot?.practiceId as string | undefined,
          practiceSnapshot,
          dashboardIntent: intent.kind,
        },
        threadId: `${user!.id}:dashboard`,
        onChunk: (chunk) => {
          streamed += chunk;
        },
        onSources: (next) => {
          sources = next;
        },
      });
    } catch (err) {
      console.warn('[DashboardAyahChat] Ayah stream failed', formatAskAnixiError(err));
      return {
        tone: 'warning',
        text: 'I could not reach Ayah to design that one. These I can build straight away:',
        suggestions: DASHBOARD_SUGGESTIONS,
      };
    }

    const after = await fetchDoctorDashboardWorkspace(user!.id);
    const changed = workspaceKey(after) !== workspaceKey(before);
    if (changed) onWorkspaceSaved?.(after);
    const text = shortAyahText(streamed);
    if (changed) {
      return { tone: 'success', text: text || 'Updated your dashboard.', sources };
    }
    return {
      tone: 'info',
      text: text || 'I could not turn that into a board. Try naming what you want to see, for example:',
      suggestions: DASHBOARD_SUGGESTIONS,
      sources,
    };
  };

  const runPrompt = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || busyRef.current || !user?.id) return;
    busyRef.current = true;
    setBusy(true);
    setInput('');
    setReply(null);

    try {
      const current = await fetchDoctorDashboardWorkspace(user.id);
      const plan = planDashboardRequest(trimmed, current);

      if (plan.action === 'reply') {
        setReply(plan.reply);
        return;
      }

      if (plan.action === 'save') {
        if (mode === 'landing' && plan.workspace.boards.length > 0) onCreatingChange?.(true);
        const saved = await replaceDoctorDashboardWorkspace(user.id, plan.workspace);
        onWorkspaceSaved?.(saved);
        setReply(plan.reply);
        return;
      }

      if (mode === 'landing') onCreatingChange?.(true);
      setReply(await askAyah(trimmed, current, plan.intent));
    } catch (err) {
      console.error('[DashboardAyahChat] dashboard update failed', err);
      setReply({
        tone: 'warning',
        text: 'Your dashboard could not be saved just now. Check your connection and try again.',
      });
    } finally {
      busyRef.current = false;
      setBusy(false);
      onCreatingChange?.(false);
    }
  };

  useEffect(() => {
    if (seededRef.current || !initialPrompt?.trim()) return;
    seededRef.current = true;
    void runPrompt(initialPrompt);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPrompt]);

  const placeholder =
    mode === 'landing'
      ? 'Describe the dashboard you want…'
      : 'e.g. Add a follow-up tracker next to my schedule…';

  const typewriterPhrases =
    mode === 'landing' ? DASHBOARD_LANDING_PHRASES : DASHBOARD_DOCK_PHRASES;

  const replyCard = reply ? (
    <ReplyCard
      reply={reply}
      onDismiss={() => setReply(null)}
      onSuggestion={(prompt) => void runPrompt(prompt)}
      disabled={busy}
    />
  ) : null;

  const composer = (
    <AyahComposer
      input={input}
      onInputChange={setInput}
      onSend={(value) => void runPrompt(value)}
      streaming={busy}
      placeholder={placeholder}
      typewriterPhrases={typewriterPhrases}
      tall={mode === 'landing'}
      compact={mode === 'dock'}
      dense={mode === 'dock'}
    />
  );

  if (mode === 'landing') {
    return (
      <div className="flex w-full max-w-[640px] flex-col gap-5">
        <div className="text-center">
          <h2 className="portal-page-title text-[#344256]">
            How should your dashboard look?
          </h2>
          <p className="portal-page-description mx-auto mt-2 max-w-md">
            Tell Ayah what you want to see. She builds it live from your practice data.
          </p>
        </div>

        <StarterPills onSelect={(prompt) => void runPrompt(prompt)} disabled={busy} centered />
        {replyCard}
        {composer}
      </div>
    );
  }

  return (
    <footer className="glass-header shrink-0 border-t border-[var(--glass-edge)]">
      <div className="mx-auto max-w-2xl px-3 py-2.5 sm:px-4">
        <div className="flex flex-col items-center gap-2">
          {replyCard}
          <StarterPills onSelect={(prompt) => void runPrompt(prompt)} disabled={busy} />
          <div className="w-full">{composer}</div>
        </div>
      </div>
    </footer>
  );
}

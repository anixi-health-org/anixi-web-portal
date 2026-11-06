import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AyahAvatar } from '../ayah/AyahAvatar';
import { AyahComposer } from '../ayah/AyahComposer';
import { useAuth } from '../../hooks/useAuth';
import { formatAskAnixiError, streamAskAnixi } from '../../services/askAnixiService';
import { getOnboardingSteps } from './OnboardingProgress';

type Props = {
  currentStep: number;
  practiceId?: string;
  onSetupChanged?: () => void;
  onAfterMessage?: () => void;
};

const STEP_STARTERS: Record<number, string[]> = {
  1: ['Set up my clinic name and location', 'What belongs in clinic details?'],
  2: ['We accept Discovery and Bonitas', 'Which schemes should we select?'],
  3: ['Invite dr.smith@clinic.co.za', 'How do doctor invites work?'],
  4: ['What columns does the patient CSV need?'],
  5: ['What happens after we go live?'],
};

export function ClinicOnboardingAgent({
  currentStep,
  practiceId,
  onSetupChanged,
  onAfterMessage,
}: Props) {
  const { user } = useAuth();
  const steps = getOnboardingSteps('clinic');
  const step = steps[Math.max(0, currentStep - 1)];
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<{ role: 'ayah' | 'user'; text: string }[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastStep = useRef(currentStep);

  const context = useMemo(
    () => ({
      onboardingFlow: 'clinic',
      onboardingStep: currentStep,
      onboardingStepLabel: step?.label,
      onboardingStepId: step?.id,
      practiceId,
      clientSurface: 'clinic-onboarding',
    }),
    [currentStep, practiceId, step?.id, step?.label],
  );

  useEffect(() => {
    if (lastStep.current === currentStep) return;
    lastStep.current = currentStep;
    setMessages([]);
    setError('');
  }, [currentStep]);

  const send = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || streaming || !user?.id) return;
      setStreaming(true);
      setError('');
      setMessages((prev) => [...prev, { role: 'user', text: trimmed }, { role: 'ayah', text: '' }]);
      setInput('');
      let reply = '';
      try {
        await streamAskAnixi({
          message: trimmed,
          context,
          threadId: `clinic-onboarding-${user.id}`,
          agentId: 'doctor-practice-partner',
          onChunk: (chunk) => {
            reply += chunk;
            setMessages((prev) => {
              const next = [...prev];
              const last = next[next.length - 1];
              if (last?.role === 'ayah') {
                next[next.length - 1] = { role: 'ayah', text: reply };
                return next;
              }
              return [...next, { role: 'ayah', text: reply }];
            });
          },
        });
        if (reply.trim()) {
          setMessages((prev) => {
            const next = [...prev];
            const last = next[next.length - 1];
            if (last?.role === 'ayah') {
              next[next.length - 1] = { role: 'ayah', text: reply.trim() };
              return next;
            }
            return [...next, { role: 'ayah', text: reply.trim() }];
          });
        }
        onAfterMessage?.();
        onSetupChanged?.();
      } catch (err) {
        setError(formatAskAnixiError(err));
      } finally {
        setStreaming(false);
      }
    },
    [context, onAfterMessage, onSetupChanged, streaming, user?.id],
  );

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages.length, streaming]);

  const starters = STEP_STARTERS[currentStep] ?? ['What should I do on this step?'];

  return (
    <div className="mt-5 border-t border-[#eef2f6] pt-4">
      <div className="flex items-center gap-2">
        <AyahAvatar size="md" />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[#344256]">Ayah</p>
          <p className="text-xs leading-snug text-[#65758b]">
            Chat here and she fills in the form as you go.
          </p>
        </div>
      </div>

      {messages.length > 0 && (
        <div
          ref={scrollRef}
          className="mt-3 max-h-44 space-y-2 overflow-y-auto rounded-xl bg-[#f4f7f5] px-3 py-2"
        >
          {messages.map((msg, index) => (
            <p
              key={`${msg.role}-${index}`}
              className={
                msg.role === 'user'
                  ? 'text-right text-xs font-medium text-anixi-green'
                  : 'text-sm leading-snug text-[#344256]'
              }
            >
              {msg.text || (streaming && index === messages.length - 1 ? '…' : '')}
            </p>
          ))}
        </div>
      )}

      {error && (
        <p className="mt-2 rounded-lg border border-red-200 bg-red-50 px-2 py-1.5 text-xs text-red-700">
          {error}
        </p>
      )}

      <div className="mt-3 flex flex-wrap gap-1.5">
        {starters.map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={streaming}
            onClick={() => void send(prompt)}
            className="rounded-full border border-[#e1e7ef] bg-white px-2.5 py-1 text-[11px] font-medium text-[#344256] hover:border-[#427160]/30 disabled:opacity-60"
          >
            {prompt}
          </button>
        ))}
      </div>

      <div className="mt-3">
        <AyahComposer
          compact
          dense
          input={input}
          onInputChange={setInput}
          onSend={(text) => void send(text)}
          streaming={streaming}
          placeholder="Ask Ayah about this step"
        />
      </div>
    </div>
  );
}

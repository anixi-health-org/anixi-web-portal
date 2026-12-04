import { useRemoteParticipants, useRoomContext } from '@livekit/components-react';
import { RoomEvent } from 'livekit-client';
import React, { useEffect, useRef, useState } from 'react';
import { applyAyahLine, AYAH_TOPIC, isAyahAgent, parseAyahLine, type AyahLine } from '../../lib/ayahParticipant';
import { CONSENT_WITHDRAWN_BODY, CONSENT_WITHDRAWN_TITLE, useLiveDraft } from '../../hooks/useLiveDraft';

const SPEAKER: Record<AyahLine['speaker'], string> = { clinician: 'You', patient: 'Patient' };

/**
 * Ayah's notes during a video consultation. Ayah joins as a hidden participant, hears you and the
 * patient separately, and sends each line here (only you receive them). The note is written when
 * you end the call.
 *
 * The panel also polls the session's live draft. If the patient stops Ayah's notes during the call,
 * the backend answers `consentWithdrawn`, polling stops, the lines already shown are cleared, and the
 * panel says so instead of "Ayah is joining".
 */
export function AyahListenerPanel({
  sessionId,
  onConsentWithdrawn,
}: {
  sessionId: string;
  onConsentWithdrawn?: () => void;
}) {
  const room = useRoomContext();
  const participants = useRemoteParticipants();
  const { consentWithdrawn } = useLiveDraft(sessionId, true);
  const present = !consentWithdrawn && participants.some(isAyahAgent);
  const [state, setState] = useState<{ lines: AyahLine[]; partial: Partial<Record<AyahLine['speaker'], string>> }>({
    lines: [],
    partial: {},
  });
  const endRef = useRef<HTMLDivElement | null>(null);
  const withdrawnHandler = useRef(onConsentWithdrawn);
  withdrawnHandler.current = onConsentWithdrawn;

  useEffect(() => {
    if (!consentWithdrawn) return;
    setState({ lines: [], partial: {} });
    withdrawnHandler.current?.();
  }, [consentWithdrawn]);

  useEffect(() => {
    if (!room || consentWithdrawn) return;
    const onData = (payload: Uint8Array, _p: unknown, _k: unknown, topic?: string) => {
      if (topic !== AYAH_TOPIC) return;
      const line = parseAyahLine(payload);
      if (line) setState((prev) => applyAyahLine(prev, line));
    };
    room.on(RoomEvent.DataReceived, onData);
    return () => {
      room.off(RoomEvent.DataReceived, onData);
    };
  }, [room, consentWithdrawn]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' });
  }, [state.lines.length]);

  return (
    <section aria-label="Ayah's notes" className="flex h-full min-h-0 flex-col rounded-2xl bg-white/95 ring-1 ring-[#e1e7ef]">
      <header className="flex items-center gap-2 border-b border-[#e1e7ef] px-4 py-3">
        <span
          className={`h-2 w-2 rounded-full ${
            consentWithdrawn ? 'bg-[#b45309]' : present ? 'bg-[#427160]' : 'bg-[#c3ccd6]'
          }`}
          aria-hidden
        />
        <h2 className="text-sm font-semibold text-[#344256]">
          {consentWithdrawn ? CONSENT_WITHDRAWN_TITLE : present ? 'Ayah is taking notes' : 'Ayah is joining'}
        </h2>
      </header>
      {consentWithdrawn ? (
        <div className="min-h-0 flex-1 px-4 py-3" role="status">
          <p className="text-sm text-[#344256]">{CONSENT_WITHDRAWN_BODY}</p>
        </div>
      ) : (
        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-4 py-3" aria-live="polite">
          {state.lines.map((line, index) => (
            <p key={index} className="text-sm leading-relaxed text-[#344256]">
              <span className="mr-2 font-semibold text-[#427160]">{SPEAKER[line.speaker]}</span>
              {line.text}
            </p>
          ))}
          {(['clinician', 'patient'] as const).map((speaker) =>
            state.partial[speaker] ? (
              <p key={speaker} className="text-sm text-[#65758b]">
                <span className="mr-2 font-semibold">{SPEAKER[speaker]}</span>
                {state.partial[speaker]}
              </p>
            ) : null,
          )}
          {!state.lines.length && !state.partial.clinician && !state.partial.patient ? (
            <p className="text-sm text-[#65758b]">
              Lines appear here as you talk. When you end the call, Ayah writes the note, the prescription draft and
              the next steps for you to review.
            </p>
          ) : null}
          <div ref={endRef} />
        </div>
      )}
    </section>
  );
}

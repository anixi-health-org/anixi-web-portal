import React, { useEffect, useRef, useState } from 'react';
import { Mic, Sparkles, Square } from 'lucide-react';
import { transcribeConsultChunk } from '../../services/consultScribeService';
import { streamAskAnixi } from '../../services/askAnixiService';
import { useLiveScribe } from '../../hooks/useLiveScribe';
import { scribeApi } from '../../services/scribeService';
import {
  DICTATION_MIME_TYPES,
  appendDictation,
  blobToBase64,
  cleanTidyOutput,
  tidyRequestMessage,
  type TidyMode,
} from '../../lib/clinicalDictation';

type Props = {
  value: string;
  onChange: (next: string) => void;
  mode: TidyMode;
  patientId?: string;
  appointmentId?: string;
  className?: string;
};

type Phase = 'idle' | 'recording' | 'transcribing' | 'tidying';

const buttonClass =
  'inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#e1e7ef] bg-white px-3 text-xs font-semibold text-[#427160] transition hover:border-[#427160] disabled:cursor-not-allowed disabled:opacity-50';

/**
 * Dictate into a clinical text field and ask Ayah to tidy it. Ayah's version is a
 * suggestion: the doctor sees it next to their own text and chooses which to keep.
 */
export const DictationControls: React.FC<Props> = ({
  value,
  onChange,
  mode,
  patientId,
  appointmentId,
  className = '',
}) => {
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState<string | null>(null);
  const [suggestion, setSuggestion] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const valueRef = useRef(value);
  const abortRef = useRef<AbortController | null>(null);
  // Live dictation: words land in the field as you speak, with no length limit.
  const [liveSessionId, setLiveSessionId] = useState<string | null>(null);
  const live = useLiveScribe(liveSessionId, (segments) => {
    const text = segments.map((s) => s.text).join(' ').trim();
    if (!text) return;
    // Update the ref now: a second final can arrive before the parent re-renders with the new value.
    const next = appendDictation(valueRef.current, text);
    valueRef.current = next;
    onChange(next);
  });
  const pendingLiveStartRef = useRef(false);

  useEffect(() => {
    if (liveSessionId && pendingLiveStartRef.current) {
      pendingLiveStartRef.current = false;
      void live.start();
    }
  }, [live, liveSessionId]);

  useEffect(() => {
    if (live.state === 'recording') setPhase('recording');
    if (live.error) setError(live.error);
  }, [live.error, live.state]);

  useEffect(() => {
    valueRef.current = value;
  }, [value]);

  useEffect(
    () => () => {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      abortRef.current?.abort();
    },
    [],
  );

  const startDictation = async () => {
    setError(null);
    try {
      const session = await scribeApi.create({ mode: 'dictation', language: 'en-ZA', patientId, appointmentId });
      pendingLiveStartRef.current = true;
      setLiveSessionId(session.id);
      return;
    } catch {
      // No live scribe available: record the whole clip and transcribe it at the end.
    }
    if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setError('This browser cannot record audio. Try Chrome or Edge.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = DICTATION_MIME_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => void finishDictation(recorder.mimeType || mimeType || 'audio/webm');
      recorderRef.current = recorder;
      recorder.start();
      setPhase('recording');
    } catch {
      setError('Microphone access was blocked. Allow the microphone for this site and try again.');
      setPhase('idle');
    }
  };

  const stopDictation = () => {
    if (liveSessionId) {
      const id = liveSessionId;
      setPhase('transcribing');
      void live.stop().then(() => {
        // The words are in the field now; the dictation transcript is not kept.
        void scribeApi.discard(id).catch(() => undefined);
        setLiveSessionId(null);
        setPhase('idle');
      });
      return;
    }
    recorderRef.current?.stop();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setPhase('transcribing');
  };

  const finishDictation = async (mimeType: string) => {
    try {
      const blob = new Blob(chunksRef.current, { type: mimeType });
      if (blob.size === 0) {
        setError('No audio was recorded.');
        return;
      }
      const transcript = await transcribeConsultChunk(await blobToBase64(blob), mimeType.split(';')[0]);
      if (!transcript.trim()) {
        setError('Could not understand the recording. Try again in a quieter place.');
        return;
      }
      const next = appendDictation(valueRef.current, transcript);
      valueRef.current = next;
      onChange(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Dictation failed. Try again.');
    } finally {
      chunksRef.current = [];
      setPhase('idle');
    }
  };

  const tidy = async () => {
    const text = value.trim();
    if (!text) return;
    setError(null);
    setSuggestion(null);
    setPhase('tidying');
    const controller = new AbortController();
    abortRef.current = controller;
    let assembled = '';
    try {
      await streamAskAnixi({
        agentId: 'note-tidy',
        message: tidyRequestMessage(text, mode),
        context: { patientId, appointmentId },
        threadId: `${patientId ?? 'note'}:${appointmentId ?? 'standalone'}:tidy:${Date.now()}`,
        signal: controller.signal,
        onChunk: (chunk) => {
          assembled += chunk;
        },
      });
      const cleaned = cleanTidyOutput(assembled);
      if (!cleaned) {
        setError('Ayah could not tidy this text. Your text is unchanged.');
      } else {
        setSuggestion(cleaned);
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(err instanceof Error ? err.message : 'Ayah could not tidy this text.');
      }
    } finally {
      abortRef.current = null;
      setPhase('idle');
    }
  };

  const busy = phase === 'transcribing' || phase === 'tidying';

  return (
    <div className={className}>
      <div className="flex flex-wrap items-center gap-2">
        {phase === 'recording' ? (
          <button type="button" onClick={stopDictation} className={`${buttonClass} border-red-200 text-red-700`}>
            <Square className="h-3.5 w-3.5" />
            Stop dictation
          </button>
        ) : (
          <button type="button" onClick={() => void startDictation()} disabled={busy} className={buttonClass}>
            <Mic className="h-3.5 w-3.5" />
            {phase === 'transcribing' ? 'Transcribing…' : 'Dictate'}
          </button>
        )}
        <button
          type="button"
          onClick={() => void tidy()}
          disabled={busy || phase === 'recording' || !value.trim()}
          className={buttonClass}
        >
          <Sparkles className="h-3.5 w-3.5" />
          {phase === 'tidying' ? 'Tidying…' : 'Tidy with Ayah'}
        </button>
        {phase === 'recording' ? (
          <span className="text-xs font-medium text-red-700" role="status">
            Recording. Speak, then press Stop.
          </span>
        ) : null}
      </div>
      {error ? (
        <p className="mt-2 text-xs text-red-700" role="alert">
          {error}
        </p>
      ) : null}
      {suggestion ? (
        <div className="mt-3 rounded-lg border border-[#427160]/30 bg-[#f4faf7] p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#427160]">
            Ayah's tidied version. Check it before you use it.
          </p>
          <pre className="mt-2 whitespace-pre-wrap font-sans text-sm leading-relaxed text-[#344256]">
            {suggestion}
          </pre>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                onChange(suggestion);
                setSuggestion(null);
              }}
              className="inline-flex h-8 items-center rounded-lg bg-anixi-green px-3 text-xs font-semibold text-white transition hover:bg-[#365c4f]"
            >
              Use this version
            </button>
            <button type="button" onClick={() => setSuggestion(null)} className={buttonClass}>
              Keep my text
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
};

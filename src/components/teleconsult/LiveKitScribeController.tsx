import { ConnectionState, RoomEvent } from 'livekit-client';
import { useConnectionState, useRoomContext } from '@livekit/components-react';
import { useCallback, useEffect, useImperativeHandle, useRef, useState, forwardRef } from 'react';
import {
  createLiveKitMixedAudioStream,
  ensureRemoteAudioSubscribed,
} from '../../lib/livekitScribeAudio';
import { transcribeConsultChunk } from '../../services/consultScribeService';
import { useLiveScribe } from '../../hooks/useLiveScribe';
import { scribeApi, type ScribeSession } from '../../services/scribeService';

const CHUNK_MS = 22_000;

export type LiveKitScribeHandle = {
  stop: () => Promise<string>;
};

export type LiveKitScribeState = {
  listening: boolean;
  processing: boolean;
  transcript: string;
  segmentCount: number;
  audioTrackCount: number;
  error: string | null;
};

type Props = {
  enabled: boolean;
  onStateChange?: (state: LiveKitScribeState) => void;
  /** With these, the call streams to Ayah's live scribe (words appear as people speak). */
  appointmentId?: string;
  patientId?: string;
};

function labelledTranscript(session: ScribeSession): string {
  const name = (speaker: string) => {
    const role = session.speakerRoles?.[speaker];
    return role === 'clinician' ? 'Doctor' : role === 'patient' ? 'Patient' : speaker ? `Speaker ${speaker}` : '';
  };
  return (session.segments ?? [])
    .map((s) => (name(s.speaker) ? `${name(s.speaker)}: ${s.text}` : s.text))
    .join('\n');
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result;
      if (typeof result !== 'string') {
        reject(new Error('Could not read audio'));
        return;
      }
      resolve(result.split(',')[1] ?? '');
    };
    reader.onerror = () => reject(reader.error ?? new Error('Could not read audio'));
    reader.readAsDataURL(blob);
  });
}

export const LiveKitScribeController = forwardRef<LiveKitScribeHandle, Props>(
  function LiveKitScribeController({ enabled, onStateChange, appointmentId, patientId }, ref) {
    const room = useRoomContext();
    const connectionState = useConnectionState();

    const [listening, setListening] = useState(false);
    const [processing, setProcessing] = useState(false);
    const [transcript, setTranscript] = useState('');
    const [segmentCount, setSegmentCount] = useState(0);
    const [audioTrackCount, setAudioTrackCount] = useState(0);
    const [error, setError] = useState<string | null>(null);

    const mixerRef = useRef<ReturnType<typeof createLiveKitMixedAudioStream> | null>(null);
    const recorderRef = useRef<MediaRecorder | null>(null);
    const chunkTimerRef = useRef<number | null>(null);
    const transcriptRef = useRef('');
    const processingRef = useRef(false);
    const enabledRef = useRef(enabled);
    const startingChunkRef = useRef(false);
    const [liveSessionId, setLiveSessionId] = useState<string | null>(null);
    const streamingRef = useRef(false);
    // Transcript from earlier stretches of this call, kept when Ayah is paused and turned on again.
    const priorTranscriptRef = useRef('');
    const live = useLiveScribe(liveSessionId, (segments) => {
      const text = segments.map((s) => s.text).join(' ');
      transcriptRef.current = transcriptRef.current ? `${transcriptRef.current}\n${text}` : text;
      setTranscript(transcriptRef.current);
      setSegmentCount((count) => count + segments.length);
    });

    useEffect(() => {
      enabledRef.current = enabled;
    }, [enabled]);

    useEffect(() => {
      transcriptRef.current = transcript;
    }, [transcript]);

    const publishState = useCallback(() => {
      onStateChange?.({
        listening,
        processing,
        transcript,
        segmentCount,
        audioTrackCount,
        error,
      });
    }, [audioTrackCount, error, listening, onStateChange, processing, segmentCount, transcript]);

    useEffect(() => {
      publishState();
    }, [publishState]);

    const transcribeBlob = useCallback(async (blob: Blob, mimeType: string) => {
      if (!blob.size) return;
      processingRef.current = true;
      setProcessing(true);
      try {
        const base64 = await blobToBase64(blob);
        const text = await transcribeConsultChunk(base64, mimeType);
        if (text) {
          transcriptRef.current = transcriptRef.current
            ? `${transcriptRef.current}\n${text}`
            : text;
          setTranscript(transcriptRef.current);
          setSegmentCount((count) => count + 1);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Scribe transcription failed');
      } finally {
        processingRef.current = false;
        setProcessing(false);
      }
    }, []);

    const stopRecorder = useCallback(() => {
      if (chunkTimerRef.current != null) {
        window.clearInterval(chunkTimerRef.current);
        chunkTimerRef.current = null;
      }
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        recorder.stop();
      }
      recorderRef.current = null;
    }, []);

    const startChunk = useCallback(async () => {
      if (!enabledRef.current || !mixerRef.current?.stream || startingChunkRef.current) return;
      startingChunkRef.current = true;
      stopRecorder();

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : 'audio/webm';

      mixerRef.current.resume();
      setAudioTrackCount(mixerRef.current.trackCount);

      const recorder = new MediaRecorder(mixerRef.current.stream, { mimeType });
      recorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          void transcribeBlob(event.data, mimeType);
        }
      };

      recorder.onstop = () => {
        startingChunkRef.current = false;
      };

      recorder.start();

      chunkTimerRef.current = window.setInterval(() => {
        const active = recorderRef.current;
        if (active?.state === 'recording') {
          active.stop();
          void startChunk();
        }
      }, CHUNK_MS);

      startingChunkRef.current = false;
    }, [stopRecorder, transcribeBlob]);

    const startCapture = useCallback(async () => {
      if (!room || connectionState !== ConnectionState.Connected) return;
      setError(null);
      ensureRemoteAudioSubscribed(room);
      mixerRef.current?.dispose();
      mixerRef.current = createLiveKitMixedAudioStream(room);
      setAudioTrackCount(mixerRef.current.trackCount);

      if (mixerRef.current.trackCount === 0) {
        setError('Waiting for call audio. Patient or mic not connected yet.');
      }

      setListening(true);
      if (appointmentId) {
        try {
          // The doctor confirmed the patient's consent to Ayah notes before the scribe turned on.
          const session = await scribeApi.create({
            mode: 'teleconsult',
            appointmentId,
            patientId,
            language: 'en-ZA',
          });
          await scribeApi.consent(session.id, 'verbal');
          streamingRef.current = true;
          priorTranscriptRef.current = transcriptRef.current.trim();
          setLiveSessionId(session.id);
          return;
        } catch {
          streamingRef.current = false; // fall back to transcribing in chunks
        }
      }
      await startChunk();
    }, [appointmentId, connectionState, patientId, room, startChunk]);

    // Start streaming once the session exists and the call audio is ready.
    useEffect(() => {
      if (
        liveSessionId &&
        streamingRef.current &&
        mixerRef.current?.stream &&
        (live.state === 'idle' || live.state === 'stopped')
      ) {
        void live.start(mixerRef.current.stream);
      }
    }, [live, liveSessionId]);

    useEffect(() => {
      if (live.error) setError(live.error);
    }, [live.error]);

    const stopInFlightRef = useRef<Promise<string> | null>(null);
    const finishCapture = useCallback(async () => {
      setListening(false);
      if (streamingRef.current && liveSessionId) {
        const sessionId = liveSessionId;
        streamingRef.current = false;
        await live.stop();
        // Turning Ayah on again later starts a fresh session.
        setLiveSessionId(null);
        mixerRef.current?.dispose();
        mixerRef.current = null;
        try {
          // Ayah marks who said what, so the note knows the doctor from the patient.
          const labelled = await scribeApi.labelSpeakers(sessionId);
          const text = labelledTranscript(labelled);
          if (text) {
            const prior = priorTranscriptRef.current;
            transcriptRef.current = prior ? `${prior}\n${text}` : text;
            setTranscript(transcriptRef.current);
          }
        } catch {
          /* the unlabelled transcript still works */
        }
        return transcriptRef.current.trim();
      }
      stopRecorder();
      mixerRef.current?.dispose();
      mixerRef.current = null;
      while (processingRef.current) {
        await new Promise((resolve) => window.setTimeout(resolve, 120));
      }
      return transcriptRef.current.trim();
    }, [live, liveSessionId, stopRecorder]);

    // Pausing Ayah and ending the call can both ask to stop; they share one stop.
    const stopCapture = useCallback(() => {
      if (!stopInFlightRef.current) {
        stopInFlightRef.current = finishCapture().finally(() => {
          stopInFlightRef.current = null;
        });
      }
      return stopInFlightRef.current;
    }, [finishCapture]);

    useImperativeHandle(ref, () => ({
      stop: stopCapture,
    }));

    useEffect(() => {
      if (!enabled) {
        if (listening) void stopCapture();
        return;
      }
      if (connectionState === ConnectionState.Connected && !listening) {
        void startCapture();
      }
    }, [connectionState, enabled, listening, startCapture, stopCapture]);

    useEffect(() => {
      if (!room || !enabled) return;
      const refresh = () => {
        ensureRemoteAudioSubscribed(room);
        if (mixerRef.current) {
          setAudioTrackCount(mixerRef.current.trackCount);
        }
      };
      room.on(RoomEvent.TrackSubscribed, refresh);
      room.on(RoomEvent.ParticipantConnected, refresh);
      return () => {
        room.off(RoomEvent.TrackSubscribed, refresh);
        room.off(RoomEvent.ParticipantConnected, refresh);
      };
    }, [enabled, room]);

    useEffect(
      () => () => {
        stopRecorder();
        mixerRef.current?.dispose();
      },
      [stopRecorder],
    );

    return null;
  },
);

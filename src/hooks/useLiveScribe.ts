import { useCallback, useEffect, useRef, useState } from 'react';
import { startPcmCapture, type PcmCapture } from '../lib/scribe/pcmCapture';
import { openScribeSocket, type TranscriptSegment } from '../services/scribeService';

export type LiveScribeState = 'idle' | 'connecting' | 'recording' | 'paused' | 'stopped';

const CLOSE_REASONS: Record<number, string> = {
  4401: 'Your sign-in expired. Sign in again to keep recording.',
  4403: 'Recording needs the patient’s consent first.',
  4409: 'The patient withdrew consent. Recording stopped.',
};

/**
 * Live scribe for one session: microphone (or a call's audio) to the server, transcript back.
 * Reconnects by itself if the connection drops mid-visit; nothing said while reconnecting is lost
 * from the room, only from the transcript.
 */
export function useLiveScribe(sessionId: string | null, onSegments: (segments: TranscriptSegment[]) => void) {
  const [state, setState] = useState<LiveScribeState>('idle');
  const [partial, setPartial] = useState('');
  const [level, setLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);
  const socketRef = useRef<WebSocket | null>(null);
  const captureRef = useRef<PcmCapture | null>(null);
  const streamRef = useRef<MediaStream | undefined>(undefined);
  const wantRef = useRef(false);
  const onSegmentsRef = useRef(onSegments);
  onSegmentsRef.current = onSegments;

  const connect = useCallback(async () => {
    if (!sessionId) return;
    const socket = await openScribeSocket(sessionId);
    socketRef.current = socket;
    socket.onmessage = (event) => {
      const message = JSON.parse(String(event.data));
      if (message.type === 'partial') setPartial(message.text ?? '');
      if (message.type === 'final') {
        setPartial('');
        onSegmentsRef.current(message.segments ?? []);
      }
      if (message.type === 'error') setError(message.message ?? 'Live transcription had a problem.');
      if (message.type === 'consent_withdrawn') setError(CLOSE_REASONS[4409]);
    };
    socket.onclose = (event) => {
      socketRef.current = null;
      if (CLOSE_REASONS[event.code]) {
        wantRef.current = false;
        setError(CLOSE_REASONS[event.code]);
        void captureRef.current?.stop();
        captureRef.current = null;
        setState('stopped');
        return;
      }
      if (wantRef.current) {
        // Dropped mid-visit: try again shortly.
        setError('Connection lost. Reconnecting...');
        window.setTimeout(() => {
          if (wantRef.current) void connect().then(() => setError(null));
        }, 1500);
      }
    };
    await new Promise<void>((resolve, reject) => {
      socket.onopen = () => resolve();
      socket.onerror = () => reject(new Error('Could not reach the scribe service.'));
    });
  }, [sessionId]);

  const start = useCallback(
    async (stream?: MediaStream) => {
      if (!sessionId) return;
      setError(null);
      setState('connecting');
      wantRef.current = true;
      streamRef.current = stream;
      try {
        await connect();
        captureRef.current = await startPcmCapture(
          (pcm) => {
            const socket = socketRef.current;
            if (socket && socket.readyState === WebSocket.OPEN) socket.send(pcm);
          },
          { stream, onLevel: setLevel },
        );
        setState('recording');
      } catch (err) {
        wantRef.current = false;
        socketRef.current?.close();
        setError(err instanceof Error ? err.message : 'Could not start recording.');
        setState('idle');
      }
    },
    [connect, sessionId],
  );

  const pause = useCallback(() => {
    captureRef.current?.pause();
    setState('paused');
  }, []);

  const resume = useCallback(() => {
    captureRef.current?.resume();
    setState('recording');
  }, []);

  const stop = useCallback(async () => {
    wantRef.current = false;
    await captureRef.current?.stop();
    captureRef.current = null;
    const socket = socketRef.current;
    if (socket?.readyState === WebSocket.OPEN) {
      // The server sends "done" once the last words are transcribed and saved.
      await new Promise<void>((resolve) => {
        const timer = window.setTimeout(resolve, 10000);
        socket.addEventListener('message', (event) => {
          if (JSON.parse(String(event.data)).type === 'done') {
            window.clearTimeout(timer);
            resolve();
          }
        });
        socket.addEventListener('close', () => {
          window.clearTimeout(timer);
          resolve();
        });
        socket.send(JSON.stringify({ type: 'stop' }));
      });
    }
    socket?.close();
    setPartial('');
    setLevel(0);
    setState('stopped');
  }, []);

  useEffect(() => {
    if (state !== 'recording') return undefined;
    const timer = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, [state]);

  useEffect(
    () => () => {
      wantRef.current = false;
      void captureRef.current?.stop();
      socketRef.current?.close();
    },
    [],
  );

  return { state, partial, level, error, seconds, start, pause, resume, stop };
}

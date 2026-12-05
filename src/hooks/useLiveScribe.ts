import { useCallback, useEffect, useRef, useState } from 'react';
import { startPcmCapture, type PcmCapture } from '../lib/scribe/pcmCapture';
import { FrameBacklog } from '../lib/scribe/frameBacklog';
import { openScribeSocket, type TranscriptSegment } from '../services/scribeService';

export type LiveScribeState = 'idle' | 'connecting' | 'recording' | 'paused' | 'stopped';

const CLOSE_REASONS: Record<number, string> = {
  4401: 'Your sign-in expired. Sign in again to keep recording.',
  4403: 'Recording needs the patient’s consent first.',
  4409: 'The patient withdrew consent. Recording stopped.',
};

/** Waits between reconnect attempts after the connection drops mid-visit. */
const RECONNECT_DELAYS_MS = [1500, 3000, 6000, 12000];
function sendFrame(socket: WebSocket, frame: ArrayBuffer): boolean {
  if (socket.readyState !== WebSocket.OPEN) return false;
  socket.send(frame);
  return true;
}

/** The server can take up to 20 seconds to transcribe and save the last words after "stop". */
const STOP_WAIT_MS = 25000;

/**
 * Live scribe for one session: microphone (or a call's audio) to the server, transcript back.
 * Reconnects by itself if the connection drops mid-visit. Up to a minute of audio said while
 * reconnecting is held and sent once the connection is back, so the transcript has no gap.
 */
export function useLiveScribe(sessionId: string | null, onSegments: (segments: TranscriptSegment[]) => void) {
  const [state, setState] = useState<LiveScribeState>('idle');
  const [partial, setPartial] = useState('');
  const [level, setLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [reconnecting, setReconnecting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [trackedSessionId, setTrackedSessionId] = useState(sessionId);
  const socketRef = useRef<WebSocket | null>(null);
  const captureRef = useRef<PcmCapture | null>(null);
  const wantRef = useRef(false);
  // Bumped on every start, stop, session change and unmount, so work still in flight from an
  // older run can tell it is no longer wanted and clean up after itself.
  const runRef = useRef(0);
  const reconnectTimerRef = useRef<number | null>(null);
  const backlogRef = useRef(new FrameBacklog());
  const sessionIdRef = useRef(sessionId);
  sessionIdRef.current = sessionId;
  const onSegmentsRef = useRef(onSegments);
  onSegmentsRef.current = onSegments;
  const onDropRef = useRef<(code: number, run: number) => void>(() => undefined);

  // A new session starts from scratch, even if the previous one was stopped.
  if (trackedSessionId !== sessionId) {
    setTrackedSessionId(sessionId);
    setState('idle');
    setSeconds(0);
    setPartial('');
    setLevel(0);
    setError(null);
    setReconnecting(false);
  }

  const clearReconnectTimer = useCallback(() => {
    if (reconnectTimerRef.current != null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  }, []);

  const releaseCapture = useCallback(async () => {
    const capture = captureRef.current;
    captureRef.current = null;
    await capture?.stop();
  }, []);

  /** Opens the socket for this run. Resolves null when the run was cancelled while connecting. */
  const connect = useCallback(async (run: number): Promise<WebSocket | null> => {
    const id = sessionIdRef.current;
    if (!id) throw new Error('No scribe session.');
    const socket = await openScribeSocket(id);
    if (run !== runRef.current) {
      socket.close();
      return null;
    }
    socketRef.current = socket;
    socket.onmessage = (event) => {
      const message = JSON.parse(String(event.data));
      if (message.type === 'partial') setPartial(message.text ?? '');
      if (message.type === 'final') {
        setPartial('');
        onSegmentsRef.current(message.segments ?? []);
      }
      if (message.type === 'error') setError(message.message ?? 'Live transcription had a problem.');
      if (message.type === 'notice') setNotice(message.message ?? null);
      if (message.type === 'consent_withdrawn') setError(CLOSE_REASONS[4409]);
    };
    let opened = false;
    await new Promise<void>((resolve, reject) => {
      socket.onopen = () => {
        opened = true;
        resolve();
      };
      socket.onerror = () => reject(new Error('Could not reach the scribe service.'));
      socket.onclose = (event) => {
        if (socketRef.current === socket) socketRef.current = null;
        if (!opened) {
          reject(new Error('Could not reach the scribe service.'));
          return;
        }
        if (run === runRef.current) onDropRef.current(event.code, run);
      };
    });
    if (run !== runRef.current) {
      socket.close();
      return null;
    }
    return socket;
  }, []);

  const giveUp = useCallback(
    (message: string) => {
      wantRef.current = false;
      runRef.current += 1;
      clearReconnectTimer();
      void releaseCapture();
      const socket = socketRef.current;
      socketRef.current = null;
      socket?.close();
      setReconnecting(false);
      setPartial('');
      setLevel(0);
      setError(message);
      setState('stopped');
    },
    [clearReconnectTimer, releaseCapture],
  );

  const scheduleReconnect = useCallback(
    (run: number, attempt: number) => {
      if (attempt >= RECONNECT_DELAYS_MS.length) {
        giveUp('Lost the connection to Ayah. Recording stopped. Start again to continue.');
        return;
      }
      setReconnecting(true);
      setError('Connection lost. Reconnecting...');
      clearReconnectTimer();
      reconnectTimerRef.current = window.setTimeout(() => {
        reconnectTimerRef.current = null;
        if (!wantRef.current || run !== runRef.current) return;
        connect(run)
          .then((socket) => {
            if (!socket) return;
            backlogRef.current.flush((frame) => sendFrame(socket, frame));
            setReconnecting(false);
            setError(null);
          })
          .catch(() => {
            if (wantRef.current && run === runRef.current) scheduleReconnect(run, attempt + 1);
          });
      }, RECONNECT_DELAYS_MS[attempt]);
    },
    [clearReconnectTimer, connect, giveUp],
  );

  onDropRef.current = (code, run) => {
    if (CLOSE_REASONS[code]) {
      giveUp(CLOSE_REASONS[code]);
      return;
    }
    // Dropped mid-visit: try again shortly.
    if (wantRef.current) scheduleReconnect(run, 0);
  };

  /** Stops everything without waiting for the server. Used on unmount and session change. */
  const teardown = useCallback(() => {
    backlogRef.current.clear();
    runRef.current += 1;
    wantRef.current = false;
    clearReconnectTimer();
    void releaseCapture();
    const socket = socketRef.current;
    socketRef.current = null;
    socket?.close();
  }, [clearReconnectTimer, releaseCapture]);

  /** Resolves true once recording is under way, false if it could not start or was cancelled. */
  const start = useCallback(
    async (stream?: MediaStream): Promise<boolean> => {
      if (!sessionIdRef.current) return false;
      teardown();
      const run = runRef.current;
      const cancelled = () => run !== runRef.current || !wantRef.current;
      setError(null);
      setReconnecting(false);
      setPartial('');
      setSeconds(0);
      setState('connecting');
      wantRef.current = true;
      try {
        const socket = await connect(run);
        if (!socket || cancelled()) {
          socket?.close();
          return false;
        }
        const capture = await startPcmCapture(
          (pcm) => {
            const current = socketRef.current;
            if (current && current.readyState === WebSocket.OPEN) {
              // Anything held during a reconnect goes first, so the transcript keeps its order.
              if (backlogRef.current.size) backlogRef.current.flush((frame) => sendFrame(current, frame));
              if (!backlogRef.current.size) current.send(pcm);
              else backlogRef.current.hold(pcm);
            } else if (wantRef.current) {
              backlogRef.current.hold(pcm);
            }
          },
          { stream, onLevel: setLevel },
        );
        if (cancelled()) {
          // Stopped or unmounted while the browser was asking for the microphone.
          await capture.stop();
          return false;
        }
        captureRef.current = capture;
        setState('recording');
        return true;
      } catch (err) {
        if (run !== runRef.current) return false;
        wantRef.current = false;
        const socket = socketRef.current;
        socketRef.current = null;
        socket?.close();
        setError(err instanceof Error ? err.message : 'Could not start recording.');
        setState('idle');
        return false;
      }
    },
    [connect, teardown],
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
    runRef.current += 1;
    wantRef.current = false;
    clearReconnectTimer();
    setReconnecting(false);
    await releaseCapture();
    const socket = socketRef.current;
    if (socket?.readyState === WebSocket.OPEN) {
      // The server sends "done" once the last words are transcribed and saved.
      await new Promise<void>((resolve) => {
        const timer = window.setTimeout(resolve, STOP_WAIT_MS);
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
    if (socketRef.current === socket) socketRef.current = null;
    socket?.close();
    setPartial('');
    setLevel(0);
    // The server adds this run's time to the session's recorded seconds.
    setSeconds(0);
    setState('stopped');
  }, [clearReconnectTimer, releaseCapture]);

  useEffect(() => {
    if (state !== 'recording') return undefined;
    const timer = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, [state]);

  // Unmount or a different session: let go of the microphone and the connection.
  useEffect(() => teardown, [sessionId, teardown]);

  return { state, partial, level, error, notice, seconds, reconnecting, start, pause, resume, stop };
}

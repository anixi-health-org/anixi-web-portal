/**
 * Hear a call happening in another tab or app (WhatsApp Web, Zoom, Meet, Teams in the browser)
 * together with the clinician's microphone. The browser asks which tab or screen to share;
 * "Share tab audio" (or "Share system audio" on Windows) must be ticked.
 */
export async function captureOtherAppWithMic(): Promise<{ stream: MediaStream; stop: () => void }> {
  const display = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
  if (!display.getAudioTracks().length) {
    display.getTracks().forEach((t) => t.stop());
    throw new Error('No sound was shared. Choose the call’s tab again and tick “Share tab audio”.');
  }
  let mic: MediaStream | null = null;
  let context: AudioContext | null = null;
  let destination: MediaStreamAudioDestinationNode;
  try {
    mic = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
    });
    context = new AudioContext();
    destination = context.createMediaStreamDestination();
    context.createMediaStreamSource(new MediaStream(display.getAudioTracks())).connect(destination);
    context.createMediaStreamSource(mic).connect(destination);
  } catch (err) {
    // The screen share is already live: end it rather than leave it running unseen.
    display.getTracks().forEach((t) => t.stop());
    mic?.getTracks().forEach((t) => t.stop());
    void context?.close().catch(() => undefined);
    throw err;
  }
  const micStream = mic;
  const audio = context;
  return {
    stream: destination.stream,
    stop: () => {
      display.getTracks().forEach((t) => t.stop());
      micStream.getTracks().forEach((t) => t.stop());
      void audio.close();
    },
  };
}

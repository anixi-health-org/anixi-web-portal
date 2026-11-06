/**
 * Turns a microphone (or any MediaStream, such as a mixed video-call stream) into 16 kHz mono
 * 16-bit PCM frames of about 100 ms, the format the live scribe socket expects.
 * Also reports the input level so the clinician can see Ayah is hearing them.
 */

const WORKLET = `
class AnixiPcmProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.ratio = sampleRate / 16000;
    this.buffer = [];
    this.acc = 0;
    this.count = 0;
    this.pos = 0;
  }
  process(inputs) {
    const input = inputs[0];
    if (!input || !input[0]) return true;
    const channel = input[0];
    let level = 0;
    // Average every ratio input samples into one 16 kHz sample (decimation with averaging).
    for (let i = 0; i < channel.length; i++) {
      const v = channel[i];
      if (Math.abs(v) > level) level = Math.abs(v);
      this.acc += v;
      this.count += 1;
      this.pos += 1;
      if (this.pos >= this.ratio) {
        this.buffer.push(this.acc / this.count);
        this.acc = 0;
        this.count = 0;
        this.pos -= this.ratio;
      }
    }
    if (this.buffer.length >= 1600) {
      const pcm = new Int16Array(this.buffer.length);
      for (let i = 0; i < this.buffer.length; i++) {
        const s = Math.max(-1, Math.min(1, this.buffer[i]));
        pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
      }
      this.port.postMessage({ pcm: pcm.buffer, level }, [pcm.buffer]);
      this.buffer = [];
    }
    return true;
  }
}
registerProcessor('anixi-pcm', AnixiPcmProcessor);
`;

export type PcmCapture = {
  stop: () => Promise<void>;
  pause: () => void;
  resume: () => void;
};

export async function startPcmCapture(
  onFrame: (pcm: ArrayBuffer) => void,
  options: { stream?: MediaStream; onLevel?: (level: number) => void } = {},
): Promise<PcmCapture> {
  const stream =
    options.stream ??
    (await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
    }));
  let created: AudioContext | null = null;
  try {
    const context = new AudioContext();
    created = context;
    const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }));
    try {
      await context.audioWorklet.addModule(url);
    } finally {
      URL.revokeObjectURL(url);
    }
    const source = context.createMediaStreamSource(stream);
    const node = new AudioWorkletNode(context, 'anixi-pcm');
    let paused = false;
    node.port.onmessage = (event: MessageEvent<{ pcm: ArrayBuffer; level: number }>) => {
      options.onLevel?.(paused ? 0 : event.data.level);
      if (!paused) onFrame(event.data.pcm);
    };
    source.connect(node);
    // The node must reach the destination to run in some browsers; it outputs silence.
    const mute = context.createGain();
    mute.gain.value = 0;
    node.connect(mute).connect(context.destination);

    return {
      pause: () => {
        paused = true;
      },
      resume: () => {
        paused = false;
      },
      stop: async () => {
        node.port.onmessage = null;
        source.disconnect();
        node.disconnect();
        if (!options.stream) stream.getTracks().forEach((track) => track.stop());
        await context.close();
      },
    };
  } catch (err) {
    // Do not leave the microphone or the audio engine running if the capture could not start.
    if (!options.stream) stream.getTracks().forEach((track) => track.stop());
    void (created as AudioContext | null)?.close().catch(() => undefined);
    throw err;
  }
}

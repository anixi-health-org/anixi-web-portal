/** About 60 s of 100 ms frames: what is said during a short reconnect still reaches the transcript. */
export const BACKLOG_MAX_FRAMES = 600;

/**
 * Audio frames held while the scribe connection is down, sent first once it is back.
 * Bounded so a long outage cannot fill memory; the oldest frames go first when it is full.
 */
export class FrameBacklog {
  private frames: ArrayBuffer[] = [];
  dropped = 0;

  constructor(private readonly max = BACKLOG_MAX_FRAMES) {}

  get size(): number {
    return this.frames.length;
  }

  hold(frame: ArrayBuffer): void {
    this.frames.push(frame);
    if (this.frames.length > this.max) {
      this.frames.shift();
      this.dropped += 1;
    }
  }

  /** Sends every held frame in order; stops (keeping the rest) if sending fails. */
  flush(send: (frame: ArrayBuffer) => boolean): number {
    let sent = 0;
    while (this.frames.length) {
      if (!send(this.frames[0])) break;
      this.frames.shift();
      sent += 1;
    }
    return sent;
  }

  clear(): void {
    this.frames = [];
    this.dropped = 0;
  }
}

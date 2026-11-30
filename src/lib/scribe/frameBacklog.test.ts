import { FrameBacklog } from './frameBacklog';

const frame = (n: number) => new Uint8Array([n]).buffer;

describe('FrameBacklog', () => {
  it('sends held frames in order once the connection is back', () => {
    const backlog = new FrameBacklog();
    [1, 2, 3].forEach((n) => backlog.hold(frame(n)));
    const sent: number[] = [];
    expect(backlog.flush((f) => { sent.push(new Uint8Array(f)[0]); return true; })).toBe(3);
    expect(sent).toEqual([1, 2, 3]);
    expect(backlog.size).toBe(0);
  });

  it('keeps the newest frames when an outage outlasts the limit', () => {
    const backlog = new FrameBacklog(2);
    [1, 2, 3].forEach((n) => backlog.hold(frame(n)));
    expect(backlog.size).toBe(2);
    expect(backlog.dropped).toBe(1);
  });

  it('stops and keeps the rest if sending fails part way', () => {
    const backlog = new FrameBacklog();
    [1, 2, 3].forEach((n) => backlog.hold(frame(n)));
    let calls = 0;
    expect(backlog.flush(() => ++calls < 2)).toBe(1);
    expect(backlog.size).toBe(2);
  });
});

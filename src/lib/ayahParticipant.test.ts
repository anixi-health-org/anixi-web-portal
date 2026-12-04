import { TextDecoder, TextEncoder } from 'util';
import { AGENT_KIND, applyAyahLine, isAyahAgent, parseAyahLine } from './ayahParticipant';

Object.assign(globalThis, { TextEncoder, TextDecoder });

const encode = (value: unknown) => new TextEncoder().encode(JSON.stringify(value));

describe('Ayah in the call', () => {
  it('recognises the listener and never mistakes a person for it', () => {
    expect(isAyahAgent({ kind: AGENT_KIND, identity: 'x' })).toBe(true);
    expect(isAyahAgent({ kind: 0, identity: 'ayah-3f2c9a10' })).toBe(true);
    expect(isAyahAgent({ kind: 0, identity: 'agent-AJ_123' })).toBe(false);
    expect(isAyahAgent({ kind: 0, identity: '5f9684b4' })).toBe(false);
  });

  it('reads only well-formed lines', () => {
    expect(parseAyahLine(encode({ type: 'ayah.line', speaker: 'patient', text: ' Headache ', final: true }))).toEqual({
      speaker: 'patient',
      text: 'Headache',
      final: true,
    });
    expect(parseAyahLine(encode({ type: 'other', speaker: 'patient', text: 'x' }))).toBeNull();
    expect(parseAyahLine(new TextEncoder().encode('not json'))).toBeNull();
  });

  it('replaces a speaker partial with their final line', () => {
    let state = { lines: [], partial: {} } as Parameters<typeof applyAyahLine>[0];
    state = applyAyahLine(state, { speaker: 'patient', text: 'my head', final: false });
    expect(state.partial.patient).toBe('my head');
    state = applyAyahLine(state, { speaker: 'patient', text: 'My head hurts.', final: true });
    expect(state.partial.patient).toBeUndefined();
    expect(state.lines.map((l) => l.text)).toEqual(['My head hurts.']);
  });
});

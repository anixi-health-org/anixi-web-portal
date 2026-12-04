
/** LiveKit data topic the Ayah listener uses for live lines (sent to the doctor only). */
export const AYAH_TOPIC = 'ayah-scribe';

export type AyahLine = { speaker: 'clinician' | 'patient'; text: string; final: boolean };

/** LiveKit's ParticipantKind.AGENT (protocol value), kept here so this file needs no LiveKit import. */
export const AGENT_KIND = 4;

/** The backend names the listener's LiveKit identity `ayah-<session>`. */
export const AYAH_IDENTITY_PREFIX = 'ayah-';

/** Ayah's listener joins as an agent: never a person, never a video tile, never "the patient joined". */
export function isAyahAgent(participant: { kind?: number; identity: string }): boolean {
  return participant.kind === AGENT_KIND || participant.identity.startsWith(AYAH_IDENTITY_PREFIX);
}

export function parseAyahLine(payload: Uint8Array): AyahLine | null {
  try {
    const data = JSON.parse(new TextDecoder().decode(payload)) as Partial<AyahLine> & { type?: string };
    if (data.type !== 'ayah.line' || typeof data.text !== 'string' || !data.text.trim()) return null;
    if (data.speaker !== 'clinician' && data.speaker !== 'patient') return null;
    return { speaker: data.speaker, text: data.text.trim(), final: Boolean(data.final) };
  } catch {
    return null;
  }
}

/** Keeps final lines and one partial per speaker, so the panel reads like a live transcript. */
export function applyAyahLine(
  state: { lines: AyahLine[]; partial: Partial<Record<AyahLine['speaker'], string>> },
  line: AyahLine,
  max = 200,
) {
  if (!line.final) return { ...state, partial: { ...state.partial, [line.speaker]: line.text } };
  const partial = { ...state.partial };
  delete partial[line.speaker];
  return { lines: [...state.lines, line].slice(-max), partial };
}

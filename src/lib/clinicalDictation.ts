export type TidyMode = 'note' | 'prescription';

/** Recorder formats to try, best first; the browser default is used when none match. */
export const DICTATION_MIME_TYPES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/ogg;codecs=opus',
  'audio/mp4',
] as const;

/** Add dictated text after what is already in the field, on its own line. */
export function appendDictation(existing: string, transcript: string): string {
  const spoken = transcript.trim();
  if (!spoken) return existing;
  const current = existing.replace(/\s+$/, '');
  return current ? `${current}\n${spoken}` : spoken;
}

/** First line tells the tidy agent which format to use. */
export function tidyRequestMessage(text: string, mode: TidyMode): string {
  return `MODE: ${mode === 'prescription' ? 'PRESCRIPTION' : 'NOTE'}\n${text.trim()}`;
}

/** Strip markdown and em dashes the model may still emit, keep line breaks. */
export function cleanTidyOutput(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[*]\s+/gm, '- ')
    .replace(/\s*—\s*/g, ', ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      resolve(result.includes(',') ? result.slice(result.indexOf(',') + 1) : result);
    };
    reader.onerror = () => reject(reader.error ?? new Error('Could not read audio.'));
    reader.readAsDataURL(blob);
  });
}

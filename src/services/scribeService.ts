import { API_BASE } from '../lib/runtimeConfig';
import { djangoAccessToken, djangoRequest } from './djangoApiService';

export type ScribeMode = 'in_person' | 'teleconsult' | 'phone' | 'dictation';
export type ScribeStatus =
  | 'consent_needed'
  | 'ready'
  | 'recording'
  | 'paused'
  | 'generating'
  | 'draft'
  | 'finalised'
  | 'discarded';

export type TranscriptSegment = { id: string; speaker: string; text: string };
export type NoteSection = { key: string; title: string; text: string };

export type ScribeNote = {
  sections?: NoteSection[];
  extras?: { red_flags?: string; follow_up_tasks?: string; codes?: string; patient_summary?: string };
  templateKey?: string;
  templateName?: string;
  generatedAt?: string;
};

export type ScribeSession = {
  id: string;
  patientId: string | null;
  patientName: string | null;
  appointmentId: string | null;
  mode: ScribeMode;
  status: ScribeStatus;
  language: string;
  templateKey: string;
  contextNotes: string;
  speakerRoles: Record<string, 'clinician' | 'patient' | 'other'>;
  note: ScribeNote;
  noteId: string | null;
  recordedSeconds: number;
  createdAt: string;
  finalisedAt: string | null;
  transcriptPurged: boolean;
  segments?: TranscriptSegment[];
  consent: { method: string; agreed: boolean; requestedAt: string | null; scriptVersion: string } | null;
};

export type TemplateSection = { key: string; title: string; instruction: string; style: 'prose' | 'bullets' };

export type NoteTemplate = {
  key: string;
  name: string;
  description: string;
  specialty: string;
  sections: TemplateSection[];
  guidance: string;
  visibility: 'anixi' | 'private' | 'practice';
  builtIn: boolean;
  ownerId: string | null;
  basedOn: string;
};

export type NoteStyle = { preferences: string; learned: string; learningEnabled: boolean; editsSeen: number };

const base = '/api/v1/scribe';

export const scribeApi = {
  list: (patientId?: string) =>
    djangoRequest<ScribeSession[]>(`${base}/sessions/${patientId ? `?patientId=${patientId}` : ''}`),
  get: (id: string) => djangoRequest<ScribeSession>(`${base}/sessions/${id}/`),
  create: (body: {
    patientId?: string;
    patientLabel?: string;
    appointmentId?: string;
    practiceId?: string;
    mode: ScribeMode;
    language: string;
    templateKey?: string;
    contextNotes?: string;
  }) => djangoRequest<ScribeSession>(`${base}/sessions/`, { method: 'POST', body }),
  update: (id: string, body: Record<string, unknown>) =>
    djangoRequest<ScribeSession>(`${base}/sessions/${id}/`, { method: 'PATCH', body }),
  discard: (id: string) => djangoRequest<{ discarded: boolean }>(`${base}/sessions/${id}/`, { method: 'DELETE' }),
  consent: (id: string, method: 'verbal' | 'written' | 'patient_app') =>
    djangoRequest<ScribeSession>(`${base}/sessions/${id}/consent/`, { method: 'POST', body: { method } }),
  labelSpeakers: (id: string) =>
    djangoRequest<ScribeSession>(`${base}/sessions/${id}/label-speakers/`, { method: 'POST', body: {} }),
  generate: (id: string, templateKey?: string) =>
    djangoRequest<ScribeSession>(`${base}/sessions/${id}/generate/`, { method: 'POST', body: { templateKey } }),
  finalise: (id: string, sections: NoteSection[]) =>
    djangoRequest<ScribeSession & { noteId: string }>(`${base}/sessions/${id}/finalise/`, {
      method: 'POST',
      body: { sections },
    }),
  consentScript: () => djangoRequest<{ version: string; script: string }>(`${base}/consent-script/`),
  templates: () => djangoRequest<{ templates: NoteTemplate[]; specialties: string[] }>(`${base}/templates/`),
  createTemplate: (body: Partial<NoteTemplate> & { basedOn?: string }) =>
    djangoRequest<NoteTemplate>(`${base}/templates/`, { method: 'POST', body }),
  updateTemplate: (key: string, body: Partial<NoteTemplate>) =>
    djangoRequest<NoteTemplate>(`${base}/templates/${key}/`, { method: 'PATCH', body }),
  deleteTemplate: (key: string) => djangoRequest<{ deleted: boolean }>(`${base}/templates/${key}/`, { method: 'DELETE' }),
  style: () => djangoRequest<NoteStyle>(`${base}/style/`),
  updateStyle: (body: Partial<NoteStyle> & { clearLearned?: boolean }) =>
    djangoRequest<NoteStyle>(`${base}/style/`, { method: 'PATCH', body }),
};

/** Opens the live transcription socket for a session that has consent. */
export async function openScribeSocket(sessionId: string): Promise<WebSocket> {
  const token = await djangoAccessToken();
  const wsBase = (API_BASE || window.location.origin).replace(/^http/, 'ws');
  const socket = new WebSocket(`${wsBase}/ws/scribe/${sessionId}/?token=${encodeURIComponent(token)}`);
  socket.binaryType = 'arraybuffer';
  return socket;
}

export const SCRIBE_LANGUAGES: { code: string; label: string }[] = [
  { code: 'en-ZA', label: 'English' },
  { code: 'af-ZA', label: 'Afrikaans' },
  { code: 'zu-ZA', label: 'isiZulu' },
  { code: 'xh-ZA', label: 'isiXhosa' },
  { code: 'st-ZA', label: 'Sesotho' },
  { code: 'tn-ZA', label: 'Setswana' },
  { code: 'nso-ZA', label: 'Sepedi' },
  { code: 'ts-ZA', label: 'Xitsonga' },
  { code: 've-ZA', label: 'Tshivenda' },
  { code: 'ss-ZA', label: 'siSwati' },
  { code: 'nr-ZA', label: 'isiNdebele' },
  { code: 'sn-ZW', label: 'chiShona' },
  { code: 'sw-KE', label: 'Kiswahili' },
  { code: 'pt-MZ', label: 'Portuguese' },
  { code: 'fr-FR', label: 'French' },
  { code: 'ar-EG', label: 'Arabic' },
  { code: 'am-ET', label: 'Amharic' },
];

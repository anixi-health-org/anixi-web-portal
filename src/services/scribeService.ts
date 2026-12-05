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

export type TranscriptSegment = {
  id: string;
  speaker: string;
  text: string;
  start?: number | null;
  end?: number | null;
  confidence?: number | null;
};
/** `sources` are the ids of the transcript lines the section came from. */
export type NoteSection = { key: string; title: string; text: string; sources?: string[] };

type Cited = { sources: string[] };
export type PrescriptionDraftItem = Cited & {
  name: string;
  strength?: string;
  dose?: string;
  frequency?: string;
  duration?: string;
  quantity?: string;
  repeats?: string;
  instructions?: string;
  change: 'new' | 'continue' | 'change' | 'stop';
  warnings?: string[];
};
export type StructuredNote = {
  summary: Cited & { text: string };
  redFlags: (Cited & { text: string })[];
  codes: (Cited & { code: string; description: string; why: string; listed: boolean | null })[];
  prescription: PrescriptionDraftItem[];
  orders: (Cited & { tests: string[]; reason: string; urgency: 'routine' | 'urgent' })[];
  followUp: (Cited & { inDays: number | null; when: string; visitType: 'in_person' | 'video'; before: string[] }) | null;
  referral: (Cited & { to: string; reason: string; urgency: 'routine' | 'urgent' }) | null;
  patientSummary: { text: string; language: string };
  recordUpdates: (Cited & { kind: 'condition' | 'allergy'; text: string; icd10: string; reaction: string })[];
  tasks: (Cited & { title: string })[];
};
export type ScribeActionKind = 'prescription' | 'orders' | 'record_updates' | 'tasks' | 'follow_up' | 'patient_summary';
export type ScribeActionResult = {
  at: string;
  prescriptionId?: string;
  orderIds?: string[];
  added?: string[];
  taskIds?: string[];
  sent?: boolean;
  booking?: { patientId: string; date: string | null; visitType: string; reason: string };
};

export type ScribeNote = {
  sections?: NoteSection[];
  extras?: { red_flags?: string; follow_up_tasks?: string; codes?: string; patient_summary?: string };
  /** Present for notes Ayah wrote as structured JSON; null for older notes. */
  structured?: StructuredNote | null;
  actions?: Partial<Record<ScribeActionKind, ScribeActionResult>>;
  templateKey?: string;
  templateName?: string;
  generatedAt?: string;
};

export type SpecialtyPack = { key: string; name: string; focus: string; exam: string; coding: string };

export type LiveDraft = {
  keyPoints: string[];
  stillToAsk: string[];
  planSoFar: string[];
  lines: number;
  updated: boolean;
  /** The patient stopped Ayah's notes: nothing more is drafted, and polling should stop. */
  consentWithdrawn?: boolean;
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
  /** Transcript lines the clinician marked as important during the visit. */
  markedSegments?: string[];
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

export type ClinicianTask = {
  id: string;
  title: string;
  notes: string;
  dueOn: string | null;
  status: 'open' | 'done';
  source: string;
  patientId: string | null;
  patientName: string | null;
  sessionId: string | null;
  createdAt: string;
};

export type DocumentKind =
  | 'referral_letter'
  | 'sick_note'
  | 'patient_handout'
  | 'specialist_reply'
  | 'motivation_letter'
  | 'work_fitness';

export const DOCUMENT_KINDS: { kind: DocumentKind; label: string }[] = [
  { kind: 'referral_letter', label: 'Referral letter' },
  { kind: 'sick_note', label: 'Sick note' },
  { kind: 'patient_handout', label: 'Patient handout' },
  { kind: 'motivation_letter', label: 'Medical aid motivation' },
  { kind: 'specialist_reply', label: 'Letter to referring doctor' },
  { kind: 'work_fitness', label: 'Fitness to work' },
];

export type EvidenceCitation = { n: number; url: string; title: string; quote: string };
export type EvidenceAnswer = {
  id: string;
  question: string;
  answer: string;
  citations: EvidenceCitation[];
  saved: boolean;
  patientId: string | null;
  createdAt: string;
};

export type InboxItem = {
  id: string;
  patientId: string;
  patientName: string;
  fileTitle: string;
  createdAt: string;
  review: {
    category: string;
    title: string;
    date: string | null;
    summary: string;
    findings: string[];
    actions: string[];
    urgency: 'routine' | 'soon' | 'urgent';
  };
};

export type EhrConnector = {
  name: string;
  url: string;
  enabled: boolean;
  lastStatus: string;
  lastSentAt: string | null;
  signatureHeader: string;
  signingSecret?: string;
};

export type NoteStyle = {
  preferences: string;
  learned: string;
  learningEnabled: boolean;
  editsSeen: number;
  /** The template new sessions start with. */
  defaultTemplateKey?: string;
};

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
  specialties: () => djangoRequest<SpecialtyPack[]>(`${base}/specialties/`),
  liveDraft: (id: string) => djangoRequest<LiveDraft>(`${base}/sessions/${id}/live-draft/`),
  /** Apply one thing from Ayah's note after the doctor approves it. */
  action: (id: string, kind: ScribeActionKind, body: Record<string, unknown> = {}) =>
    djangoRequest<ScribeActionResult>(`${base}/sessions/${id}/actions/${kind}/`, { method: 'POST', body }),
  consentScript: () => djangoRequest<{ version: string; script: string }>(`${base}/consent-script/`),
  templates: () =>
    djangoRequest<{
      templates: NoteTemplate[];
      specialties: string[];
      specialtyLabels?: Record<string, string>;
      defaultKey?: string;
    }>(
      `${base}/templates/`,
    ),
  createTemplate: (body: Partial<NoteTemplate> & { basedOn?: string }) =>
    djangoRequest<NoteTemplate>(`${base}/templates/`, { method: 'POST', body }),
  updateTemplate: (key: string, body: Partial<NoteTemplate>) =>
    djangoRequest<NoteTemplate>(`${base}/templates/${key}/`, { method: 'PATCH', body }),
  deleteTemplate: (key: string) => djangoRequest<{ deleted: boolean }>(`${base}/templates/${key}/`, { method: 'DELETE' }),
  tasks: (status: 'open' | 'done' = 'open') => djangoRequest<ClinicianTask[]>(`${base}/tasks/?status=${status}`),
  addTask: (body: { title: string; patientId?: string; dueOn?: string }) =>
    djangoRequest<ClinicianTask>(`${base}/tasks/`, { method: 'POST', body }),
  updateTask: (id: string, body: Partial<ClinicianTask>) =>
    djangoRequest<ClinicianTask>(`${base}/tasks/${id}/`, { method: 'PATCH', body }),
  tasksFromSession: (id: string, titles: string[]) =>
    djangoRequest<ClinicianTask[]>(`${base}/sessions/${id}/tasks/`, { method: 'POST', body: { titles } }),
  draftDocument: (id: string, kind: DocumentKind, instructions = '') =>
    djangoRequest<{ kind: DocumentKind; title: string; text: string }>(`${base}/sessions/${id}/documents/`, {
      method: 'POST',
      body: { kind, instructions },
    }),
  saveDocument: (id: string, kind: DocumentKind, title: string, text: string) =>
    djangoRequest<{ noteId: string }>(`${base}/sessions/${id}/documents/`, {
      method: 'POST',
      body: { kind, title, text, save: true },
    }),
  askEvidence: (question: string, patientId?: string) =>
    djangoRequest<EvidenceAnswer>(`${base}/evidence/`, { method: 'POST', body: { question, patientId } }),
  evidenceHistory: (saved = false) => djangoRequest<EvidenceAnswer[]>(`${base}/evidence/${saved ? '?saved=1' : ''}`),
  saveEvidence: (id: string, saved: boolean) =>
    djangoRequest<EvidenceAnswer>(`${base}/evidence/${id}/`, { method: 'PATCH', body: { saved } }),
  inbox: () => djangoRequest<InboxItem[]>(`${base}/inbox/`),
  markSeen: (fileId: string) => djangoRequest<{ seen: boolean }>(`${base}/inbox/${fileId}/seen/`, { method: 'POST', body: {} }),
  ehrConnector: () => djangoRequest<EhrConnector | null>(`${base}/ehr-connector/`),
  saveEhrConnector: (body: { url: string; enabled?: boolean; name?: string; rotateSecret?: boolean }) =>
    djangoRequest<EhrConnector>(`${base}/ehr-connector/`, { method: 'PUT', body }),
  brief: (id: string) => djangoRequest<{ brief: string; sources?: string[] }>(`${base}/sessions/${id}/brief/`),
  analytics: () =>
    djangoRequest<{
      days: number;
      clinicians: { clinicianId: string; name: string; sessions: number; notes: number; minutesRecorded: number }[];
    }>(`${base}/analytics/`),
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

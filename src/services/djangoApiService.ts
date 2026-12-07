/**
 * Django API service — Phase 3 client migration layer for doctor webapp.
 * Set REACT_APP_ANIXI_API_URL to enable (e.g. http://localhost:8000 or https://api.anixihealth.com).
 *
 * Support, patient logs, queue arrival, and practice-calendar helpers are defined
 * here so the Firestore-only service files can be converted to call them. Where the
 * backend endpoint does not yet exist, the function is typed as present and the
 * service falls back to a localStorage stub.
 */
import { API_BASE, isDjangoApiEnabled as djangoEnabled } from '../lib/runtimeConfig';
import { parseCompanionStreamLine } from '../lib/companionStreamParse';
import { parseAyahResponseLine, type AyahResponse } from '../lib/ayahResponse';
import { parseChartSourcesLine } from '../lib/ayahChartSources';
import {
  encodeMediaStorageKey,
  extractMediaStorageKey,
  isDirectBrowserMediaUrl,
} from '../lib/mediaUrls';
import type { PracticePermissions } from '../types';
import type { PracticeSnapshot } from '../hooks/useDoctorBriefingData';
import { slimPracticeSnapshotForCompanion } from '../lib/slimPracticeSnapshot';

type Envelope<T> = {
  success: boolean;
  data: T;
  error?: unknown;
  metadata?: Record<string, unknown> | null;
};

/** Flatten Django/DRF envelope errors into user-readable text. */
export function formatDjangoError(error: unknown, fallback = 'Request failed'): string {
  if (error == null) return fallback;
  if (typeof error === 'string') return error;
  if (typeof error !== 'object') return fallback;

  const record = error as Record<string, unknown>;
  if (typeof record.detail === 'string') return record.detail;

  const parts: string[] = [];
  for (const [field, value] of Object.entries(record)) {
    if (field === 'detail' || field === 'non_field_errors') continue;
    if (Array.isArray(value)) {
      const label = field === 'email' ? 'Email' : field === 'password' ? 'Password' : field;
      parts.push(`${label}: ${value.map(String).join(', ')}`);
    } else if (typeof value === 'string') {
      parts.push(value);
    }
  }

  const nonField = record.non_field_errors;
  if (Array.isArray(nonField)) {
    parts.unshift(nonField.map(String).join(', '));
  }

  return parts.length > 0 ? parts.join(' ') : fallback;
}

/** Map HTML/JSON parse failures (API down or CRA fallback) to a readable banner. */
export function userFacingLoadError(err: unknown, fallback: string): string {
  const message = err instanceof Error ? err.message : fallback;
  if (
    /unexpected token/i.test(message) ||
    /DOCTYPE/i.test(message) ||
    /not valid JSON/i.test(message) ||
    /Failed to fetch/i.test(message) ||
    /NetworkError/i.test(message) ||
    /Could not reach the Anixi API/i.test(message) ||
    /API returned an error page/i.test(message)
  ) {
    return 'Could not reach the Anixi API. Confirm Django is running on http://127.0.0.1:8000.';
  }
  return message || fallback;
}

function enabled(): boolean {
  return djangoEnabled();
}

let refreshInFlight: Promise<string | null> | null = null;
let lastRefreshAt = 0;

/** Thrown when the API could not be reached; the stored session is still good. */
export class SessionUnavailableError extends Error {
  constructor() {
    super('Anixi is temporarily unreachable. Please try again in a moment.');
    this.name = 'SessionUnavailableError';
  }
}

type SessionEndedListener = () => void;
const sessionEndedListeners = new Set<SessionEndedListener>();

/** Fires when the refresh cookie is missing or refused. The access token is already cleared. */
export function onSessionEnded(listener: SessionEndedListener): () => void {
  sessionEndedListeners.add(listener);
  return () => {
    sessionEndedListeners.delete(listener);
  };
}

function notifySessionEnded(): void {
  sessionEndedListeners.forEach((listener) => {
    listener();
  });
}

function readCookie(name: string): string {
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : '';
}

function rememberAccess(access: string): void {
  sessionStorage.setItem('anixi_jwt_access', access);
  localStorage.removeItem('anixi_jwt_access');
  localStorage.removeItem('anixi_jwt_refresh');
}

/** null means the server rejected the refresh token; network and 5xx failures throw instead. */
async function refreshAccessToken(refresh?: string | null): Promise<string | null> {
  if (!API_BASE) return null;
  const headers: Record<string, string> = { 'Content-Type': 'application/json', 'X-Client': 'doctor-web' };
  const csrf = readCookie('anixi_csrf');
  if (csrf) headers['X-CSRF-Token'] = csrf;
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/api/v1/auth/refresh/`, {
      method: 'POST',
      credentials: 'include',
      headers,
      body: JSON.stringify(refresh ? { refresh } : {}),
    });
  } catch (error) {
    console.warn('refreshAccessToken failed:', error);
    throw new SessionUnavailableError();
  }
  if (res.status >= 500) throw new SessionUnavailableError();
  try {
    if (!res.ok) return null;
    const json = await readResponseJson<Envelope<{ access: string; refresh?: string }>>(res);
    if (!json.success || !json.data?.access) return null;
    rememberAccess(json.data.access);
    return json.data.access;
  } catch (error) {
    console.warn('refreshAccessToken failed:', error);
    return null;
  }
}

function isJwtExpired(token: string, skewSeconds = 30): boolean {
  try {
    const payloadPart = token.split('.')[1];
    if (!payloadPart) return true;
    const payload = JSON.parse(
      atob(payloadPart.replace(/-/g, '+').replace(/_/g, '/')),
    ) as { exp?: number };
    if (!payload.exp) return false;
    return payload.exp * 1000 <= Date.now() + skewSeconds * 1000;
  } catch {
    return true;
  }
}

/** The account the stored access token belongs to, or null when no one is signed in. */
export function storedSessionUserId(): string | null {
  const token = sessionStorage.getItem('anixi_jwt_access') || localStorage.getItem('anixi_jwt_access');
  const payloadPart = token?.split('.')[1];
  if (!payloadPart) return null;
  try {
    const payload = JSON.parse(
      atob(payloadPart.replace(/-/g, '+').replace(/_/g, '/')),
    ) as { user_id?: string | number };
    return payload.user_id == null ? null : String(payload.user_id);
  } catch {
    return null;
  }
}

async function resolveAccessToken(forceRefresh = false): Promise<string> {
  const storedAccess = sessionStorage.getItem('anixi_jwt_access') || localStorage.getItem('anixi_jwt_access');
  const recentlyRefreshed = Date.now() - lastRefreshAt < 4000;
  if (
    storedAccess &&
    !isJwtExpired(storedAccess) &&
    (!forceRefresh || recentlyRefreshed)
  ) {
    return storedAccess;
  }

  if (!refreshInFlight) {
    // The refresh token lives in the HttpOnly cookie. localStorage is empty after login.
    const storedRefresh = localStorage.getItem('anixi_jwt_refresh');
    refreshInFlight = refreshAccessToken(storedRefresh).finally(() => {
      refreshInFlight = null;
    });
  }

  const refreshed = await refreshInFlight;
  if (refreshed) {
    lastRefreshAt = Date.now();
    return refreshed;
  }
  clearDjangoTokens();
  notifySessionEnded();
  throw new Error('Not signed in');
}

async function authHeaders(forceRefresh = false): Promise<HeadersInit> {
  const token = await resolveAccessToken(forceRefresh);
  return {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
    'X-Client': 'doctor-web',
  };
}

export function isDjangoApiEnabled(): boolean {
  return enabled();
}

/** A fresh access token for WebSocket connections (which cannot send headers). */
export async function djangoAccessToken(): Promise<string> {
  return resolveAccessToken();
}

function slimCompanionContext(
  context?: Record<string, unknown>,
): Record<string, unknown> | undefined {
  if (!context?.practiceSnapshot || typeof context.practiceSnapshot !== 'object') {
    return context;
  }
  return {
    ...context,
    practiceSnapshot: slimPracticeSnapshotForCompanion(
      context.practiceSnapshot as PracticeSnapshot,
    ),
  };
}

export async function djangoCompanionStream(params: {
  message: string;
  context?: Record<string, unknown>;
  threadId?: string;
  agentId?: string;
  onChunk: (chunk: string) => void;
  /** Ayah's structured answer, when she sends one. */
  onResponse?: (response: AyahResponse) => void;
  /** Record ids Ayah cited for the latest answer. */
  onSources?: (sources: string[]) => void;
  signal?: AbortSignal;
}): Promise<void> {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const context = slimCompanionContext(params.context);
  const res = await fetch(`${API_BASE}/api/v1/companion/stream/`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      message: params.message,
      agentId: params.agentId || 'doctor-practice-partner',
      threadId: params.threadId,
      context,
    }),
    signal: params.signal,
  });
  if (!res.ok || !res.body) throw new Error(`Django stream failed: ${res.status}`);
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split('\n\n');
    buffer = parts.pop() ?? '';
    for (const part of parts) {
      for (const rawLine of part.split('\n')) {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (payload === '[DONE]') return;
        const card = parseAyahResponseLine(line);
        if (card) {
          params.onResponse?.(card);
          continue;
        }
        const cited = parseChartSourcesLine(line);
        if (cited) {
          params.onSources?.(cited);
          continue;
        }
        const text = parseCompanionStreamLine(line);
        if (text) params.onChunk(text);
      }
    }
  }
  if (buffer.trim()) {
    for (const rawLine of buffer.split('\n')) {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (payload === '[DONE]') return;
      const card = parseAyahResponseLine(line);
      if (card) {
        params.onResponse?.(card);
        continue;
      }
      const cited = parseChartSourcesLine(line);
      if (cited) {
        params.onSources?.(cited);
        continue;
      }
      const text = parseCompanionStreamLine(line);
      if (text) params.onChunk(text);
    }
  }
}

export type DjangoVoiceTurnResult = {
  transcript: string;
  replyText: string;
  audioBase64?: string | null;
  mimeType?: string | null;
};

export async function djangoVoiceTurn(params: {
  audioBase64?: string;
  mimeType?: string;
  transcript?: string;
  languageCode?: string;
  threadId?: string;
  speakReply?: boolean;
  context?: Record<string, unknown>;
}): Promise<DjangoVoiceTurnResult> {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const context = slimCompanionContext(params.context);
  const res = await fetch(`${API_BASE}/api/v1/companion/voice/turn/`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      ...params,
      context,
      agentId: 'doctor-practice-partner',
    }),
  });
  return djangoJson<DjangoVoiceTurnResult>(res);
}

export type DjangoVoiceStreamEvent =
  | { type: 'transcript'; text: string }
  | { type: 'text-delta'; delta: string }
  | {
      type: 'audio';
      sentenceIndex: number;
      text: string;
      audioBase64: string;
      mimeType: string;
    }
  | { type: 'done'; replyText: string }
  | { type: 'error'; message: string };

export async function djangoVoiceStream(params: {
  audioBase64?: string;
  mimeType?: string;
  transcript?: string;
  languageCode?: string;
  threadId?: string;
  speakReply?: boolean;
  context?: Record<string, unknown>;
  onEvent: (event: DjangoVoiceStreamEvent) => void;
  signal?: AbortSignal;
}): Promise<void> {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const context = slimCompanionContext(params.context);
  const res = await fetch(`${API_BASE}/api/v1/companion/voice/stream/`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      audioBase64: params.audioBase64,
      mimeType: params.mimeType,
      transcript: params.transcript,
      languageCode: params.languageCode,
      threadId: params.threadId,
      speakReply: params.speakReply,
      context,
      agentId: 'doctor-practice-partner',
    }),
    signal: params.signal,
  });
  if (!res.ok || !res.body) throw new Error(`Voice stream failed: ${res.status}`);

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split('\n\n');
    buffer = parts.pop() ?? '';
    for (const part of parts) {
      for (const rawLine of part.split('\n')) {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (payload === '[DONE]') return;
        const parsed = JSON.parse(payload) as DjangoVoiceStreamEvent;
        params.onEvent(parsed);
        if (parsed.type === 'error') {
          throw new Error(parsed.message);
        }
      }
    }
  }
}

export async function djangoSpeakText(params: {
  text: string;
  languageCode?: string;
}): Promise<{ audioBase64: string; mimeType: string }> {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/companion/speak/`, {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  return djangoJson<{ audioBase64: string; mimeType: string }>(res);
}

export async function djangoListDoctorDrafts() {
  if (!enabled()) return [];
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/companion/drafts/`, { headers });
  return (await djangoJson<unknown[]>(res)) ?? [];
}

export type PracticeHandoff = {
  handoffId: string;
  status: 'open' | 'acknowledged' | 'closed' | string;
  urgency: 'routine' | 'urgent' | 'emergency' | string;
  routedTo: string;
  createdAt: string | null;
  patientId: string;
  patientName: string;
  summary: string;
  source: string;
  channel: string;
  acknowledgedAt: string | null;
};

export async function djangoListPracticeHandoffs(status?: 'open' | 'acknowledged' | 'closed') {
  if (!enabled()) return [];
  const qs = status ? `?status=${encodeURIComponent(status)}` : '';
  return djangoRequest<PracticeHandoff[]>(`/api/v1/companion/practice/handoffs/${qs}`);
}

export async function djangoResolvePracticeHandoff(
  handoffId: string,
  decision: 'acknowledge' | 'close',
) {
  if (!enabled()) throw new Error('Django API not configured');
  return djangoRequest<PracticeHandoff>(`/api/v1/companion/practice/handoffs/${handoffId}/`, {
    method: 'POST',
    body: { decision },
  });
}

export type DjangoDashboardWorkspace = {
  activeBoardId: string | null;
  boards: Array<{
    id: string;
    title: string;
    subtitle?: string;
    theme?: string;
    widgets: unknown[];
    createdBy?: string;
  }>;
};

export async function djangoGetDoctorDashboard(): Promise<DjangoDashboardWorkspace> {
  if (!enabled()) {
    return { activeBoardId: null, boards: [] };
  }
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/companion/dashboard/`, { headers });
  return (await djangoJson<DjangoDashboardWorkspace>(res)) ?? { activeBoardId: null, boards: [] };
}

export async function djangoSaveDoctorDashboard(
  workspace: DjangoDashboardWorkspace,
): Promise<DjangoDashboardWorkspace> {
  if (!enabled()) {
    throw new Error('Django API not configured');
  }
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/companion/dashboard/`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      activeBoardId: workspace.activeBoardId,
      boards: workspace.boards,
    }),
  });
  return (await djangoJson<DjangoDashboardWorkspace>(res)) ?? workspace;
}

export async function djangoResolveDoctorDraft(
  draftId: string,
  decision: 'approved' | 'rejected',
  details: { content?: string; reason?: string } = {},
) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/companion/drafts/${draftId}/resolve/`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ decision, ...details }),
  });
  return djangoJson<{
    draftId: string;
    type: string;
    status: string;
    preview?: string;
    payload?: Record<string, unknown>;
    patientId?: string | null;
    appointmentId?: string | null;
    sent?: boolean;
    result?: Record<string, unknown> | null;
  }>(res);
}

export type DraftQuality = {
  daysBack: number;
  decided: number;
  approvedUnchanged: number;
  approvedEdited: number;
  rejected: number;
  unchangedRate: number | null;
  medianMinutesToDecide: number | null;
  pending: number;
};

/** What this clinician did with Ayah's drafts: counted on the server. */
export async function djangoGetDraftQuality(days = 90): Promise<DraftQuality | null> {
  if (!enabled()) return null;
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/companion/drafts/quality/?days=${days}`, { headers });
  return djangoJson<DraftQuality>(res);
}

export type PracticeOutcomeMonth = {
  month: string;
  current: boolean;
  patients: number;
  withReadings: number;
  controlled: number;
  aboveTarget: number;
  newlyControlled: number;
  controlRate: number | null;
  readingCoverage: number | null;
};

export type PracticeOutcomeRecord = {
  practice: { id: string; name: string };
  condition: string;
  definition: string;
  threshold: { systolic: number; diastolic: number };
  months: PracticeOutcomeMonth[];
  ayah: Array<{
    month: string;
    warriorsOnWhatsApp: number;
    readingsOnWhatsApp: number;
    reviewsDrafted: number;
    reviewsApproved: number;
    reviewsRejected: number;
  }>;
  /** Null when this person may not read the practice's charts. */
  aboveTarget: Array<{
    patientId: string;
    displayName: string;
    systolic: number;
    diastolic: number;
    recordedAt: string;
    ayah: string;
    reviewDraftId: string | null;
  }> | null;
  drafts: DraftQuality;
};

/** The practice's blood pressure outcome record, month by month (counted on the server). */
export async function djangoGetPracticeOutcomes(
  months = 12,
  practiceId?: string,
): Promise<PracticeOutcomeRecord> {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const params = new URLSearchParams({ months: String(months) });
  if (practiceId) params.set('practiceId', practiceId);
  const res = await fetch(`${API_BASE}/api/v1/clinical/outcomes/?${params}`, { headers });
  return djangoJson<PracticeOutcomeRecord>(res);
}

export type LabResultRow = {
  id: string;
  analyte: string | null;
  loinc: string | null;
  name: string;
  valueNumeric: number | null;
  valueComparator: string | null;
  valueText: string | null;
  unit: string;
  referenceLow: number | null;
  referenceHigh: number | null;
  referenceText: string | null;
  flag: 'N' | 'H' | 'L' | 'HH' | 'LL' | 'A' | null;
  observedAt: string | null;
  excluded: boolean;
  edited: boolean;
};

export type LabReport = {
  id: string;
  status: 'pending_review' | 'confirmed' | 'rejected';
  source: 'pdf' | 'hl7v2' | 'fhir';
  provider: { code: string; name: string } | null;
  patientId: string | null;
  patientName: string | null;
  patientDetails: { family?: string; given?: string; birthDate?: string; identifiers?: { value: string }[] };
  matchNote: string | null;
  accession: string | null;
  collectedAt: string | null;
  reportedAt: string | null;
  documentId: string | null;
  supersedes: string | null;
  reviewedAt: string | null;
  createdAt: string;
  abnormal: number;
  results?: LabResultRow[];
};

export type LabResultEdit = { id: string; excluded?: boolean; valueNumeric?: string | null; unit?: string };

export type LabConnection = {
  id: string;
  provider: { code: string; name: string };
  channel: 'pdf' | 'hl7v2' | 'fhir';
  practitionerCode: string;
  enabled: boolean;
  lastReceivedAt: string | null;
  lastError: string | null;
  inboundPath: string | null;
  signingSecret?: string;
};

async function labsRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/labs/${path}`, { ...init, headers });
  return djangoJson<T>(res);
}

export const djangoListLabReports = (status = 'pending_review') =>
  labsRequest<{ pending: number; reports: LabReport[] }>(`reports/?status=${encodeURIComponent(status)}`);

export const djangoGetLabReport = (id: string) => labsRequest<LabReport>(`reports/${id}/`);

export const djangoConfirmLabReport = (
  id: string,
  body: { patientId?: string; edits?: LabResultEdit[]; note?: string },
) => labsRequest<LabReport>(`reports/${id}/confirm/`, { method: 'POST', body: JSON.stringify(body) });

export const djangoRejectLabReport = (id: string, note = '') =>
  labsRequest<LabReport>(`reports/${id}/reject/`, { method: 'POST', body: JSON.stringify({ note }) });

/** Read results out of a lab PDF already in the Patient's documents. */
export const djangoLabReportFromDocument = (documentId: string) =>
  labsRequest<LabReport>('reports/from-document/', { method: 'POST', body: JSON.stringify({ documentId }) });

export const djangoListLabProviders = () =>
  labsRequest<{ code: string; name: string; kind: string }[]>('providers/');

export const djangoListLabConnections = (practiceId: string) =>
  labsRequest<LabConnection[]>(`connections/?practiceId=${encodeURIComponent(practiceId)}`);

export const djangoCreateLabConnection = (body: {
  practiceId: string;
  provider: string;
  channel: LabConnection['channel'];
  practitionerCode?: string;
}) => labsRequest<LabConnection>('connections/', { method: 'POST', body: JSON.stringify(body) });

export const djangoUpdateLabConnection = (
  id: string,
  body: { enabled?: boolean; practitionerCode?: string; rotateSecret?: boolean },
) => labsRequest<LabConnection>(`connections/${id}/`, { method: 'PATCH', body: JSON.stringify(body) });

export async function djangoScribeTranscribe(audioBase64: string, mimeType: string) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/companion/scribe/transcribe/`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ audioBase64, mimeType }),
  });
  const json = (await res.json()) as Envelope<{ transcript: string }>;
  return json.data?.transcript ?? '';
}

export async function djangoRegisterDevice(token: string, platform = 'web') {
  if (!enabled()) return;
  const headers = await authHeaders();
  await fetch(`${API_BASE}/api/v1/notifications/devices/`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ token, platform }),
  });
}

export async function djangoListNotifications() {
  if (!enabled() || !API_BASE) return [];
  try {
    const headers = await authHeaders();
    const res = await fetch(`${API_BASE}/api/v1/notifications/`, { headers });
    if (!res.ok) return [];
    return (
      (await djangoJson<
        Array<{
          id: string;
          type: string;
          title: string;
          body: string;
          appointmentId?: string;
          invoiceId?: string;
          read: boolean;
          createdAt: string;
        }>
      >(res)) ?? []
    );
  } catch (error) {
    console.warn('djangoListNotifications failed:', error);
    return [];
  }
}

export async function djangoCreateNotification(payload: {
  type: string;
  title: string;
  body: string;
  appointmentId?: string;
  invoiceId?: string;
  userId?: string;
}) {
  if (!enabled()) return;
  const headers = await authHeaders();
  await fetch(`${API_BASE}/api/v1/notifications/`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
}

export async function djangoSendTransactionalEmail(
  template:
    | 'doctor_onboarding_submitted'
    | 'delegate_invitation'
    | 'caregiver_invitation'
    | 'clinic_live_staff_reminder'
    | 'patient_download_invite',
  to: string,
  context: Record<string, string>,
) {
  if (!enabled()) return false;
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/notifications/email/`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ template, to, context }),
  });
  const json = (await res.json()) as Envelope<{ sent: boolean }>;
  return Boolean(json.success && json.data?.sent);
}

export type DjangoPracticeInvite = {
  id: string;
  practiceId: string;
  practiceName: string;
  email: string;
  displayName?: string;
  role: string;
  permissions: Record<string, unknown>;
  invitedBy: string;
  invitedByName?: string;
  status: string;
  token: string;
  createdAt: string;
  updatedAt: string;
  acceptedAt?: string;
};

async function readResponseJson<T>(res: Response): Promise<T> {
  const text = await res.text();
  const trimmed = text.trim();
  if (!trimmed) {
    throw new Error('Empty response from API');
  }
  const contentType = res.headers.get('content-type') || '';
  if (trimmed.startsWith('<') || contentType.includes('text/html')) {
    const hint =
      res.status >= 500
        ? `Server error (${res.status}). Confirm Django is running and migrations are applied.`
        : `Could not reach the Anixi API (${res.status}). Check REACT_APP_ANIXI_API_URL points at your backend.`;
    throw new Error(hint);
  }
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    throw new Error('The API returned an unexpected response.');
  }
}

function formatApiDetail(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null;
  const detail = (payload as { detail?: unknown }).detail;
  if (typeof detail === 'string' && detail.trim()) return detail.trim();
  if (Array.isArray(detail) && detail.length) {
    return detail.map((entry) => String(entry)).join(' ');
  }
  return null;
}

async function djangoEnvelope<T>(
  res: Response,
): Promise<{ data: T; metadata: Record<string, unknown> | null }> {
  if (res.status === 401) {
    await resolveAccessToken(true);
    throw new Error('Session refreshed. Retry request');
  }
  const json = await readResponseJson<Envelope<T> & { detail?: unknown }>(res);
  if (!json || typeof json !== 'object' || !('success' in json)) {
    const detail = formatApiDetail(json);
    if (res.status === 429) {
      throw new Error(detail || 'Too many requests. Please wait a moment and try again.');
    }
    if (detail) throw new Error(detail);
    throw new Error('The API returned an unexpected response.');
  }
  if (!json.success) throw new Error(formatDjangoError(json.error));
  const metadata =
    json.metadata && typeof json.metadata === 'object'
      ? json.metadata
      : null;
  return { data: json.data, metadata };
}

async function djangoJson<T>(res: Response): Promise<T> {
  const { data } = await djangoEnvelope<T>(res);
  return data;
}

/**
 * Authenticated JSON call for feature services (prescriptions, forms, nursing, ...).
 * Unwraps the `{ success, data, error }` envelope and throws on errors.
 */
export async function djangoRequest<T>(
  path: string,
  init: { method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'; body?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
  if (!enabled() || !API_BASE) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}${path}`, {
    method: init.method ?? 'GET',
    headers,
    signal: init.signal,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  return djangoJson<T>(res);
}

export async function djangoUploadDocument(
  file: Blob,
  purpose:
    | 'doctor-profile'
    | 'practice-logo'
    | 'doctor-logo'
    | 'community-post'
    | 'medical-file'
    | 'appointment-document'
    | 'doctor-credential'
    | 'chart-import',
  filename: string,
  options?: { practiceId?: string | null },
): Promise<{ storageKey: string; url: string; mimeType: string; sizeBytes: number; recordId?: string }> {
  if (!enabled()) throw new Error('Django API not configured');
  const token = await resolveAccessToken();
  const form = new FormData();
  form.append('file', file, filename);
  form.append('purpose', purpose);
  const practiceId = options?.practiceId?.trim();
  if (practiceId) form.append('practiceId', practiceId);
  const res = await fetch(`${API_BASE}/api/v1/documents/upload/`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'X-Client': 'doctor-web',
    },
    body: form,
  });
  return djangoJson(res);
}

export async function djangoUploadMedicalFile(
  file: Blob,
  filename: string,
  options: {
    patientId: string;
    title?: string;
    category?: string;
    notes?: string;
    recordDate?: string;
  },
): Promise<{
  storageKey: string;
  url: string;
  mimeType: string;
  sizeBytes: number;
  recordId?: string;
}> {
  if (!enabled()) throw new Error('Django API not configured');
  const token = await resolveAccessToken();
  const form = new FormData();
  form.append('file', file, filename);
  form.append('purpose', 'medical-file');
  form.append('patientId', options.patientId);
  if (options.title) form.append('title', options.title);
  if (options.category) form.append('category', options.category);
  if (options.notes) form.append('notes', options.notes);
  if (options.recordDate) form.append('recordDate', options.recordDate);
  const res = await fetch(`${API_BASE}/api/v1/documents/upload/`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'X-Client': 'doctor-web',
    },
    body: form,
  });
  return djangoJson(res);
}

export async function djangoDeleteMedicalFile(fileId: string): Promise<void> {
  if (!enabled() || !fileId) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/documents/medical-files/${encodeURIComponent(fileId)}/`,
    { method: 'DELETE', headers },
  );
  await djangoEnvelope(res);
}

export type UnichartPreview = {
  previewId: string;
  status: string;
  emptyPages: number[];
  patient: { id: string; displayName: string } | null;
  fills: string[];
  chart: {
    patientName: string;
    dateOfBirth: string;
    idNumber: string;
    chartId: string;
  };
};

export async function djangoPreviewUnichart(
  file: File,
  options?: { practiceId?: string; client?: 'doctor-web' | 'admin-panel' },
): Promise<UnichartPreview> {
  if (!enabled()) throw new Error('Django API not configured');
  const token = await resolveAccessToken();
  const form = new FormData();
  form.append('file', file, file.name);
  if (options?.practiceId) {
    form.append('practiceId', options.practiceId);
  }
  const res = await fetch(`${API_BASE}/api/v1/patients/unichart/preview/`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'X-Client': options?.client ?? 'doctor-web',
    },
    body: form,
  });
  return djangoJson(res);
}

export async function djangoApplyUnichart(previewId: string): Promise<{
  status: string;
  patientId?: string;
  filled?: string[];
}> {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/patients/unichart/apply/`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ previewId }),
  });
  return djangoJson(res);
}

export type UnichartBatchApplyResult = {
  async?: boolean;
  jobId?: string;
  jobKind?: string;
  totalCharts: number;
  applied: number;
  created?: number;
  alreadyApplied: number;
  unmatched: number;
  ambiguous: number;
  failed: number;
  results: Array<{
    patientName?: string;
    displayName?: string;
    status: string;
    patientId?: string;
    filled?: string[];
    error?: string;
  }>;
};

export async function djangoUnichartBatchApply(
  file: File,
  practiceId: string,
  options?: { async?: boolean },
): Promise<Partial<UnichartBatchApplyResult> & { jobId?: string; status?: string }> {
  if (!enabled()) throw new Error('Django API not configured');
  const token = await resolveAccessToken();
  const form = new FormData();
  form.append('file', file, file.name);
  form.append('practiceId', practiceId);
  if (options?.async) {
    form.append('async', 'true');
  }
  const res = await fetch(`${API_BASE}/api/v1/patients/unichart/batch-apply/`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'X-Client': 'doctor-web',
    },
    body: form,
  });
  return djangoJson(res);
}

export async function djangoPatchDoctorProfile(
  patch: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/auth/doctor-profile/`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify(patch),
  });
  return djangoJson(res);
}

export async function djangoCreatePracticeInvite(
  practiceId: string,
  input: {
    email: string;
    displayName?: string;
    role: string;
    roles?: string[];
    permissions?: PracticePermissions;
    invitedByName?: string;
  },
): Promise<DjangoPracticeInvite> {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/practices/${encodeURIComponent(practiceId)}/invites/`, {
    method: 'POST',
    headers,
    body: JSON.stringify(input),
  });
  const json = (await res.json()) as Envelope<DjangoPracticeInvite>;
  if (!json.success) {
    throw new Error(formatDjangoError(json.error, 'Could not send invitation'));
  }
  return json.data;
}

export async function djangoListPracticeInvites(
  practiceId: string,
  status = 'pending',
): Promise<DjangoPracticeInvite[]> {
  if (!enabled()) return [];
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/practices/${encodeURIComponent(practiceId)}/invites/?status=${encodeURIComponent(status)}`,
    { headers },
  );
  return djangoJson<DjangoPracticeInvite[]>(res);
}

export async function djangoListMyPracticeInvites(
  status = 'pending',
): Promise<DjangoPracticeInvite[]> {
  if (!enabled()) return [];
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/practices/invites/mine/?status=${encodeURIComponent(status)}`,
    { headers },
  );
  return djangoJson<DjangoPracticeInvite[]>(res);
}

export async function djangoPreviewPracticeInvite(
  practiceId: string,
  inviteId: string,
  token: string,
): Promise<DjangoPracticeInvite | null> {
  if (!enabled()) return null;
  const params = new URLSearchParams({ practiceId, inviteId, token });
  const res = await fetch(`${API_BASE}/api/v1/practices/invites/preview/?${params.toString()}`, {
    headers: { 'X-Client': 'doctor-web' },
  });
  if (res.status === 404) return null;
  return djangoJson<DjangoPracticeInvite>(res);
}

export async function djangoGetPracticeInvite(
  practiceId: string,
  inviteId: string,
): Promise<DjangoPracticeInvite | null> {
  if (!enabled()) return null;
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/practices/${encodeURIComponent(practiceId)}/invites/${encodeURIComponent(inviteId)}/`,
    { headers },
  );
  if (res.status === 404) return null;
  return djangoJson<DjangoPracticeInvite>(res);
}

export async function djangoPatchPracticeInvite(
  practiceId: string,
  inviteId: string,
  body: {
    email?: string;
    displayName?: string;
    role?: string;
    roles?: string[];
    permissions?: Record<string, unknown>;
  },
): Promise<DjangoPracticeInvite> {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/practices/${encodeURIComponent(practiceId)}/invites/${encodeURIComponent(inviteId)}/`,
    {
      method: 'PATCH',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
  );
  return djangoJson<DjangoPracticeInvite>(res);
}

export async function djangoResendPracticeInvite(practiceId: string, inviteId: string) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/practices/${encodeURIComponent(practiceId)}/invites/${encodeURIComponent(inviteId)}/resend/`,
    { method: 'POST', headers },
  );
  return djangoJson<DjangoPracticeInvite>(res);
}

export async function djangoRevokePracticeInvite(practiceId: string, inviteId: string) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/practices/${encodeURIComponent(practiceId)}/invites/${encodeURIComponent(inviteId)}/revoke/`,
    { method: 'POST', headers },
  );
  return djangoJson<DjangoPracticeInvite>(res);
}

export async function djangoNotifyClinicLiveInvites(practiceId: string): Promise<number> {
  if (!enabled()) return 0;
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/practices/${encodeURIComponent(practiceId)}/invites/clinic-live-notify/`,
    { method: 'POST', headers },
  );
  const data = await djangoJson<{ sent: number }>(res);
  return data.sent;
}

export async function djangoAcceptPracticeInvite(params: {
  practiceId: string;
  inviteId: string;
  token: string;
}) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/practices/invites/accept/`, {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  return djangoJson<Record<string, unknown>>(res);
}

function assertApiReachable(): void {
  if (!API_BASE) {
    throw new Error(
      'REACT_APP_ANIXI_API_URL is not set. For local dev use http://127.0.0.1:8000 in .env and restart npm run dev.',
    );
  }
}

async function djangoFetch(input: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(input, init);
  } catch {
    const isLocalApi =
      API_BASE.includes('localhost') ||
      API_BASE.includes('127.0.0.1') ||
      API_BASE.includes('.local');
    throw new Error(
      isLocalApi
        ? `Could not reach the API at ${API_BASE}. Start Django (python manage.py runserver) and confirm .env points at your local backend.`
        : `Could not reach the API at ${API_BASE}. Check your internet connection, VPN, or firewall. If this persists, the portal origin may not be allowed by API CORS (contact Anixi ops).`,
    );
  }
}

export async function djangoRegister(params: {
  email: string;
  password: string;
  displayName: string;
  role: 'doctor' | 'patient' | 'caregiver' | 'staff';
  phoneNumber?: string;
  joinIntent?: string;
  popiaConsent?: boolean;
}) {
  if (!enabled()) throw new Error('Django API not configured');
  assertApiReachable();
  const res = await djangoFetch(`${API_BASE}/api/v1/auth/register/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Client': 'doctor-web' },
    body: JSON.stringify({
      email: params.email,
      password: params.password,
      display_name: params.displayName,
      role: params.role,
      phone_number: params.phoneNumber ?? '',
      ...(params.joinIntent ? { joinIntent: params.joinIntent } : {}),
      ...(params.popiaConsent ? { popia_consent: true } : {}),
    }),
  });
  const json = (await res.json()) as Envelope<{
    user: Record<string, unknown>;
    tokens: { access: string; refresh: string };
  }>;
  if (!json.success) throw new Error(formatDjangoError(json.error, 'Registration failed'));
  rememberAccess(json.data.tokens.access);
  return json.data;
}

export async function djangoDeleteAccount() {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/auth/me/delete/`, {
    method: 'DELETE',
    headers,
  });
  const json = (await res.json()) as Envelope<{ deleted: boolean }>;
  if (!json.success) throw new Error(String(json.error ?? 'Delete failed'));
  clearDjangoTokens();
}

export async function djangoLogin(email: string, password: string) {
  if (!enabled()) throw new Error('Django API not configured');
  assertApiReachable();
  const res = await djangoFetch(`${API_BASE}/api/v1/auth/login/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Client': 'doctor-web' },
    body: JSON.stringify({ email, password }),
  });
  const json = (await res.json()) as Envelope<
    | { user: Record<string, unknown>; tokens: { access: string; refresh: string } }
    | { mfaRequired: true; mfaToken: string }
  >;
  if (!json.success) throw new Error(formatDjangoError(json.error, 'Login failed'));
  if ('mfaRequired' in json.data) throw new MfaRequiredError(json.data.mfaToken);
  rememberAccess(json.data.tokens.access);
  return json.data;
}

/** The password was right and the account has an authenticator app: ask for the code next. */
export class MfaRequiredError extends Error {
  constructor(public readonly mfaToken: string) {
    super('Enter the code from your authenticator app.');
    this.name = 'MfaRequiredError';
  }
}

export async function djangoVerifyMfa(mfaToken: string, code: string) {
  if (!enabled()) throw new Error('Django API not configured');
  assertApiReachable();
  const res = await djangoFetch(`${API_BASE}/api/v1/auth/mfa/verify/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Client': 'doctor-web' },
    body: JSON.stringify({ mfaToken, code: code.trim() }),
  });
  const json = (await res.json()) as Envelope<{
    user: Record<string, unknown>;
    tokens: { access: string; refresh: string };
  }>;
  if (!json.success) throw new Error(formatDjangoError(json.error, 'That code did not match.'));
  rememberAccess(json.data.tokens.access);
  return json.data;
}

export async function djangoPasswordResetRequest(email: string) {
  if (!enabled()) throw new Error('Django API not configured');
  assertApiReachable();
  const res = await djangoFetch(`${API_BASE}/api/v1/auth/password-reset/request/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Client': 'doctor-web' },
    body: JSON.stringify({ email: email.trim().toLowerCase() }),
  });
  await djangoJson<{ sent: boolean }>(res);
}

export async function djangoPasswordResetConfirm(oobCode: string, newPassword: string) {
  if (!enabled()) throw new Error('Django API not configured');
  assertApiReachable();
  const res = await djangoFetch(`${API_BASE}/api/v1/auth/password-reset/confirm/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Client': 'doctor-web' },
    body: JSON.stringify({ oob_code: oobCode, new_password: newPassword }),
  });
  return djangoJson<{ changed: boolean }>(res);
}

export async function djangoGetMe() {
  if (!enabled() || !API_BASE) return null;
  try {
    const headers = await authHeaders();
    const res = await fetch(`${API_BASE}/api/v1/auth/me/`, { headers });
    if (!res.ok) return null;
    return await djangoJson<Record<string, unknown>>(res);
  } catch {
    return null;
  }
}

/** Like djangoGetMe, but an unreachable API throws SessionUnavailableError instead of looking signed out. */
export async function djangoGetMeForSession() {
  if (!enabled() || !API_BASE) return null;
  let headers: HeadersInit;
  try {
    headers = await authHeaders();
  } catch (error) {
    if (error instanceof SessionUnavailableError) throw error;
    return null;
  }
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/api/v1/auth/me/`, { headers });
  } catch {
    throw new SessionUnavailableError();
  }
  if (res.status >= 500) throw new SessionUnavailableError();
  if (!res.ok) return null;
  return djangoJson<Record<string, unknown>>(res);
}

export async function djangoPatchMe(patch: Record<string, unknown>) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/auth/me/`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify(patch),
  });
  return djangoJson<Record<string, unknown>>(res);
}

export type AppointmentListQuery = {
  role?: 'doctor' | 'patient';
  practiceId?: string;
  patientId?: string;
  fromDate?: string;
  toDate?: string;
  doctorId?: string;
  facilityId?: string;
  limit?: number;
  includeActions?: boolean;
};

export function buildAppointmentListQuery(
  opts: AppointmentListQuery | 'doctor' | 'patient' = 'doctor',
): string {
  const query = new URLSearchParams();
  if (typeof opts === 'string') {
    query.set('role', opts);
    return query.toString();
  }
  if (opts.practiceId) {
    query.set('practiceId', opts.practiceId);
  } else {
    query.set('role', opts.role || 'doctor');
  }
  if (opts.fromDate) query.set('fromDate', opts.fromDate);
  if (opts.toDate) query.set('toDate', opts.toDate);
  if (opts.patientId) query.set('patientId', opts.patientId);
  if (opts.doctorId) query.set('doctorId', opts.doctorId);
  if (opts.facilityId) query.set('facilityId', opts.facilityId);
  if (opts.limit) query.set('limit', String(opts.limit));
  if (opts.includeActions) query.set('includeActions', '1');
  return query.toString();
}

export async function djangoListAppointments(
  roleOrOpts: 'doctor' | 'patient' | AppointmentListQuery = 'doctor',
) {
  if (!enabled() || !API_BASE) return [];
  try {
    const headers = await authHeaders();
    const qs = buildAppointmentListQuery(roleOrOpts);
    const res = await fetch(`${API_BASE}/api/v1/appointments/?${qs}`, { headers });
    if (!res.ok) return [];
    return (await djangoJson<Array<Record<string, unknown>>>(res)) ?? [];
  } catch (error) {
    console.warn('djangoListAppointments failed:', error);
    return [];
  }
}

/** One appointment, with post-consult actions for clinicians. null when it does not exist. */
export async function djangoGetAppointment(appointmentId: string) {
  if (!enabled() || !API_BASE) return null;
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/appointments/${encodeURIComponent(appointmentId)}/`,
    { headers },
  );
  if (res.status === 404) return null;
  return djangoJson<Record<string, unknown>>(res);
}

export async function djangoCancelAppointment(appointmentId: string) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/appointments/${appointmentId}/cancel/`, {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
  return djangoJson<{ cancelled: boolean }>(res);
}

export async function djangoPatchAppointment(
  appointmentId: string,
  patch: Record<string, unknown>,
) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/appointments/${appointmentId}/`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify(patch),
  });
  return djangoJson<{ updated: boolean }>(res);
}

export async function djangoAttachAppointmentDocument(
  appointmentId: string,
  payload: {
    storageKey: string;
    title?: string;
    fileName?: string;
    mimeType?: string;
    fileSize?: number;
  },
) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/documents/appointments/${encodeURIComponent(appointmentId)}/documents/`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    },
  );
  return djangoJson<Record<string, unknown>>(res);
}

export type DjangoRosterMetricRow = {
  patientId: string;
  displayName?: string;
  adherence?: { taken?: number; missed?: number; pending?: number; rate?: number | null };
  vitalsReadings?: number;
  moodCheckIns?: number;
  documentCount?: number;
};

export async function djangoListRosterMetrics(daysBack = 30): Promise<{
  daysBack: number;
  patientCount: number;
  patients: DjangoRosterMetricRow[];
} | null> {
  if (!enabled()) return null;
  try {
    const headers = await authHeaders();
    const res = await fetch(
      `${API_BASE}/api/v1/clinical/roster-metrics/?daysBack=${encodeURIComponent(String(daysBack))}`,
      { headers },
    );
    return djangoJson(res);
  } catch {
    return null;
  }
}

export type DjangoBpControl = {
  daysBack: number;
  threshold: { systolic: number; diastolic: number };
  patientCount: number;
  patientsWithReadings: number;
  controlledCount: number;
  uncontrolledCount: number;
  uncontrolled: Array<{
    patientId: string;
    displayName: string;
    systolic: number;
    diastolic: number;
    recordedAt: string | null;
  }>;
};

/** Latest recorded BP per visible patient, split by the <140/90 control target. */
export async function djangoGetBpControl(daysBack = 90): Promise<DjangoBpControl> {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/clinical/bp-control/?daysBack=${encodeURIComponent(String(daysBack))}`,
    { headers },
  );
  return djangoJson<DjangoBpControl>(res);
}

export type DjangoPanelPatient = {
  patientId: string;
  displayName?: string;
  email?: string;
  phoneNumber?: string;
  idNumber?: string;
  identificationType?: 'national_id' | 'passport' | 'other';
  fileNumber?: string;
  mrn?: string;
  source?: string;
  practiceId?: string | null;
  status?: string;
  createdAt?: string | null;
  updatedAt?: string | null;
};

export async function djangoListPatientPanel() {
  if (!enabled() || !API_BASE) return [];
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/patients/panel/`, { headers });
  return (await djangoJson<DjangoPanelPatient[]>(res)) ?? [];
}

/** Panel patient matched by name, contact, file number, MRN, National ID or passport. */
export type DjangoPatientSearchResult = {
  patientId: string;
  displayName: string;
  email: string;
  idNumber: string;
  identificationType?: 'national_id' | 'passport' | 'other';
  fileNumber: string;
  mrn: string;
};

export async function djangoSearchPatientPanel(query: string, signal?: AbortSignal) {
  if (!enabled() || !API_BASE) return [];
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/patients/panel/search/?q=${encodeURIComponent(query)}`,
    { headers, signal },
  );
  return (await djangoJson<DjangoPatientSearchResult[]>(res)) ?? [];
}

export async function djangoRemoveFromPanel(patientId: string) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/patients/panel/`, {
    method: 'DELETE',
    headers,
    body: JSON.stringify({ patientId }),
  });
  return djangoJson<{ removed: boolean; links: number }>(res);
}

export async function djangoListCareMessages() {
  if (!enabled() || !API_BASE) return [];
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/messaging/care-messages/`, { headers });
  if (!res.ok) return [];
  return (await djangoJson<Array<Record<string, unknown>>>(res)) ?? [];
}

export async function djangoSendCareMessage(params: {
  patientId: string;
  subject?: string;
  body: string;
}) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/messaging/care-messages/`, {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  return djangoJson<Record<string, unknown>>(res);
}

export async function djangoListCaregiverLinkedPatients() {
  if (!enabled() || !API_BASE) return [];
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/patients/caregiver/linked-patients/`, { headers });
  if (!res.ok) return [];
  return (await djangoJson<Array<Record<string, unknown>>>(res)) ?? [];
}

/** Links this caregiver to every warrior who nominated their own sign-in email. */
export async function djangoLinkCaregiverToNominations(): Promise<number> {
  if (!enabled() || !API_BASE) return 0;
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/patients/caregiver/link/`, {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
  const data = await djangoJson<{ linked: number }>(res);
  return Number(data?.linked ?? 0);
}

export async function djangoGetCaregiverPatientSummary(patientId: string) {
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/patients/caregiver/patients/${encodeURIComponent(patientId)}/summary/`,
    { headers },
  );
  return djangoJson<Record<string, unknown>>(res);
}

export async function djangoUnlinkCaregiverPatient(patientId: string): Promise<void> {
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/patients/caregiver/patients/${encodeURIComponent(patientId)}/unlink/`,
    { method: 'POST', headers, body: JSON.stringify({}) },
  );
  await djangoJson(res);
}

export async function djangoGetCaregiverProfile() {
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/patients/caregiver/profile/`, { headers });
  return djangoJson<Record<string, unknown>>(res);
}

export async function djangoPatchCaregiverProfile(patch: Record<string, unknown>) {
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/patients/caregiver/profile/`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify(patch),
  });
  return djangoJson<Record<string, unknown>>(res);
}

const sharingListCache = new Map<
  string,
  { expiresAt: number; rows: Array<Record<string, unknown>> }
>();
const sharingListInflight = new Map<string, Promise<Array<Record<string, unknown>>>>();

export async function djangoListSharingRequests(role: 'clinician' | 'patient' = 'clinician') {
  if (!enabled() || !API_BASE) return [];
  const cached = sharingListCache.get(role);
  if (cached && cached.expiresAt > Date.now()) return cached.rows;
  const pending = sharingListInflight.get(role);
  if (pending) return pending;
  const request = (async () => {
    try {
      const headers = await authHeaders();
      const res = await fetch(`${API_BASE}/api/v1/patients/sharing/?role=${role}`, { headers });
      if (!res.ok) return [];
      const rows = (await djangoJson<Array<Record<string, unknown>>>(res)) ?? [];
      sharingListCache.set(role, { expiresAt: Date.now() + 12_000, rows });
      return rows;
    } catch (error) {
      console.warn('djangoListSharingRequests failed:', error);
      return [];
    } finally {
      sharingListInflight.delete(role);
    }
  })();
  sharingListInflight.set(role, request);
  return request;
}

export async function djangoResolveSharing(requestId: string, decision: 'approved' | 'rejected') {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/patients/sharing/${requestId}/resolve/`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ decision }),
  });
  return djangoJson<{ status: string }>(res);
}

export async function djangoListMyPractices() {
  if (!enabled()) return [];
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/practices/mine/`, { headers });
  return djangoJson<Array<Record<string, unknown>>>(res);
}

export async function djangoGetPracticeSession(): Promise<{
  practice: Record<string, unknown>;
  member: Record<string, unknown>;
  bookingPolicy: Record<string, unknown>;
} | null> {
  if (!enabled()) return null;
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/practices/mine/session/`, { headers });
  if (res.status === 404 || res.status === 403) return null;
  const body = await djangoJson<{
    practice: Record<string, unknown>;
    member: Record<string, unknown>;
    bookingPolicy: Record<string, unknown>;
  } | null>(res);
  return body;
}

export async function djangoListInvoices(practiceId?: string) {
  if (!enabled()) return [];
  try {
    const headers = await authHeaders();
    const qs = practiceId ? `?practiceId=${encodeURIComponent(practiceId)}` : '';
    const res = await fetch(`${API_BASE}/api/v1/billing/invoices/${qs}`, { headers });
    if (!res.ok) return [];
    return (await djangoJson<Array<Record<string, unknown>>>(res)) ?? [];
  } catch (error) {
    console.warn('djangoListInvoices failed:', error);
    return [];
  }
}

/** Like djangoListInvoices, but surfaces 403s so callers never show a refused list as zero. */
export async function djangoListInvoicesStrict(practiceId?: string) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const qs = practiceId ? `?practiceId=${encodeURIComponent(practiceId)}` : '';
  const res = await fetch(`${API_BASE}/api/v1/billing/invoices/${qs}`, { headers });
  return (await djangoJson<Array<Record<string, unknown>>>(res)) ?? [];
}

export async function djangoCreateInvoice(payload: Record<string, unknown>) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/billing/invoices/`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  return djangoJson<Record<string, unknown>>(res);
}

export async function djangoGetInvoice(invoiceId: string) {
  if (!enabled()) return null;
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/billing/invoices/${encodeURIComponent(invoiceId)}/`,
    { headers },
  );
  if (!res.ok) return null;
  return djangoJson<Record<string, unknown>>(res);
}

export async function djangoPatchInvoice(
  invoiceId: string,
  patch: Record<string, unknown>,
) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/billing/invoices/${encodeURIComponent(invoiceId)}/`,
    {
      method: 'PATCH',
      headers,
      body: JSON.stringify(patch),
    },
  );
  return djangoJson<Record<string, unknown>>(res);
}

export async function djangoListClaims(practiceId: string) {
  if (!enabled()) return [];
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/billing/claims/?practiceId=${encodeURIComponent(practiceId)}`,
    { headers },
  );
  return djangoJson<Array<Record<string, unknown>>>(res);
}

export async function djangoCreateClaim(payload: Record<string, unknown>) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/billing/claims/`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  return djangoJson<Record<string, unknown>>(res);
}

export async function djangoPatchClaim(claimId: string, patch: Record<string, unknown>) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/billing/claims/${encodeURIComponent(claimId)}/`,
    {
      method: 'PATCH',
      headers,
      body: JSON.stringify(patch),
    },
  );
  return djangoJson<Record<string, unknown>>(res);
}

export async function djangoMarkConversationRead(conversationId: string) {
  if (!enabled()) return;
  const headers = await authHeaders();
  await fetch(
    `${API_BASE}/api/v1/messaging/conversations/${encodeURIComponent(conversationId)}/read/`,
    { method: 'POST', headers, body: JSON.stringify({}) },
  );
}

export async function djangoListRecordShares(role: 'doctor' | 'patient' = 'doctor') {
  if (!enabled() || !API_BASE) return [];
  try {
    const headers = await authHeaders();
    const res = await fetch(
      `${API_BASE}/api/v1/patients/record-shares/?role=${encodeURIComponent(role)}`,
      { headers },
    );
    if (!res.ok) return [];
    return (await djangoJson<Array<Record<string, unknown>>>(res)) ?? [];
  } catch (error) {
    console.warn('djangoListRecordShares failed:', error);
    return [];
  }
}

export async function djangoResolveRecordShare(
  shareId: string,
  decision: 'approved' | 'declined',
  reason?: string,
) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/patients/record-shares/${encodeURIComponent(shareId)}/resolve/`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({ decision, reason }),
    },
  );
  return djangoJson<Record<string, unknown>>(res);
}

export type DjangoRosterImportRow = {
  patientId: string;
  displayName: string;
  email?: string | null;
  phone?: string | null;
  mrn?: string | null;
  activationCode: string;
  status: string;
};

export async function djangoImportRoster(
  rows: Array<Record<string, unknown>>,
  practiceId?: string,
) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/patients/roster/import/`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      rows,
      ...(practiceId ? { practiceId } : {}),
    }),
  });
  return djangoJson<{
    imported: number;
    skipped: number;
    practiceId?: string;
    clinicCode?: string;
    rows: DjangoRosterImportRow[];
  }>(res);
}

export type DjangoBulkImportJob = {
  jobId: string;
  jobKind?: 'roster_csv' | 'unichart_pdf';
  status: 'pending' | 'processing' | 'completed' | 'failed';
  totalRows: number;
  processedRows: number;
  importedCount: number;
  skippedCount: number;
  errorCount: number;
  errors: Array<{ chunk?: string; message: string }>;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
};

/** Upload a CSV file for batched Celery processing. Returns a job to poll. */
/** Extract roster rows from a clinic PDF and queue a background import job. */
export async function djangoImportRosterPdf(
  file: File,
  practiceId: string,
): Promise<{ jobId: string; totalRows: number; skippedParse: number; status: string }> {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  delete (headers as Record<string, string>)['Content-Type'];

  const form = new FormData();
  form.append('file', file, file.name);
  form.append('practiceId', practiceId);

  const res = await fetch(`${API_BASE}/api/v1/patients/roster/import-pdf/`, {
    method: 'POST',
    headers,
    body: form,
  });
  return djangoJson<{ jobId: string; totalRows: number; skippedParse: number; status: string }>(res);
}

export async function djangoImportRosterCsv(
  file: File,
  practiceId: string,
): Promise<{ jobId: string; totalRows: number; skippedParse: number; status: string }> {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  delete (headers as Record<string, string>)['Content-Type'];

  const form = new FormData();
  form.append('file', file);
  form.append('practiceId', practiceId);

  const res = await fetch(`${API_BASE}/api/v1/patients/roster/import-csv/`, {
    method: 'POST',
    headers,
    body: form,
  });
  return djangoJson<{ jobId: string; totalRows: number; skippedParse: number; status: string }>(res);
}

/** Poll a bulk import job's progress. */
export async function djangoGetImportJobStatus(jobId: string): Promise<DjangoBulkImportJob> {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/patients/roster/import-jobs/${encodeURIComponent(jobId)}/`, { headers });
  return djangoJson<DjangoBulkImportJob>(res);
}

/** Get the results CSV download URL for a completed job. */
export function djangoImportJobResultsCsvUrl(jobId: string): string {
  return `${API_BASE}/api/v1/patients/roster/import-jobs/${encodeURIComponent(jobId)}/results.csv`;
}

export async function djangoRotateClinicCode(practiceId: string): Promise<{ clinicCode: string; practiceName: string }> {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/practices/${encodeURIComponent(practiceId)}/clinic-code/rotate/`, {
    method: 'POST',
    headers,
  });
  return djangoJson<{ clinicCode: string; practiceName: string }>(res);
}

export type DjangoPracticePatient = {
  patientId: string;
  displayName: string;
  /** Patient app avatar (community profile), when set by the patient. */
  profileImageUrl?: string | null;
  email: string;
  phoneNumber?: string;
  phoneE164?: string | null;
  whatsappStatus?: 'verified' | 'reachable' | 'not_on_whatsapp' | 'unknown' | 'invalid';
  practiceId?: string | null;
  assignedDoctorId?: string | null;
  activationCode?: string | null;
  clinicCode?: string | null;
  status?: string;
  source?: string;
  isActive?: boolean;
  dateOfBirth?: string | null;
  gender?: string;
  idNumber?: string;
  identificationType?: 'national_id' | 'passport' | 'other';
  fileNumber?: string;
  medicalAidName?: string;
  medicalAidNumber?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  address?: string;
  bloodGroup?: string;
  weight?: string;
  allergies?: string[];
  previousHealthConditions?: string[];
  previousSurgeries?: string[];
  previousMedications?: string[];
  preferredHospital?: string;
  language?: string;
  maritalStatus?: string;
  occupation?: string;
  employmentStatus?: string;
  planOption?: string;
  medicalAidGroup?: string;
  medicalAidAuthNumber?: string;
  insuredRelationship?: string;
  chartId?: string;
  unichartChartName?: string;
  mrn?: string;
  unichartAge?: string;
  race?: string;
  homePhone?: string;
  workPhone?: string;
  guarantorName?: string;
  guarantorPhone?: string;
  guarantorRelationship?: string;
  guarantorRemarks?: string;
  contactStatus?: string;
  institution?: string;
  pastMedicalHistoryText?: string;
  familyHistoryText?: string;
  socialHistoryText?: string;
  masterProblemsList?: string[];
  activeProblems?: string[];
  recentUnichartEncounters?: Array<{ number?: string; date?: string; type?: string }>;
  hasCaregiver?: boolean;
  caregiverEmail?: string;
  createdAt?: string | null;
  updatedAt?: string | null;
};

export type PracticePatientListQuery = {
  q?: string;
  page?: number;
  limit?: number;
  facilityId?: string;
};

export type PracticePatientListResult = {
  rows: DjangoPracticePatient[];
  total: number;
  page: number;
  limit: number;
};

export async function djangoListPracticePatients(
  practiceId: string,
  options?: PracticePatientListQuery,
): Promise<PracticePatientListResult> {
  const page = options?.page ?? 1;
  const limit = options?.limit ?? 50;
  if (!enabled()) {
    return { rows: [], total: 0, page, limit };
  }
  const headers = await authHeaders();
  const params = new URLSearchParams();
  params.set('page', String(page));
  params.set('limit', String(limit));
  if (options?.q?.trim()) params.set('q', options.q.trim());
  if (options?.facilityId) params.set('facilityId', options.facilityId);
  const res = await fetch(
    `${API_BASE}/api/v1/patients/practice/${encodeURIComponent(practiceId)}/?${params}`,
    { headers },
  );
  const { data, metadata } = await djangoEnvelope<DjangoPracticePatient[]>(res);
  const rows = Array.isArray(data) ? data : [];
  return {
    rows,
    total: Number(metadata?.total ?? rows.length) || 0,
    page: Number(metadata?.page ?? page) || page,
    limit: Number(metadata?.limit ?? limit) || limit,
  };
}

export async function djangoAssignPracticePatient(
  practiceId: string,
  patientId: string,
  assignedDoctorId: string | null,
) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/patients/practice/${encodeURIComponent(practiceId)}/${encodeURIComponent(patientId)}/assign/`,
    {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ assignedDoctorId: assignedDoctorId ?? '' }),
    },
  );
  return djangoJson<DjangoPracticePatient>(res);
}

export async function djangoBulkPatientAppInvites(
  practiceId: string,
  payload: {
    channels?: string;
    patientIds?: string[];
    allMatching?: boolean;
    q?: string;
    dryRun?: boolean;
  },
) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/patients/practice/${encodeURIComponent(practiceId)}/app-invites/`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({
        channels: payload.channels ?? 'whatsapp',
        patientIds: payload.patientIds ?? [],
        allMatching: Boolean(payload.allMatching),
        q: payload.q ?? '',
        dryRun: Boolean(payload.dryRun),
      }),
    },
  );
  return djangoJson<{
    ok?: boolean;
    dryRun?: boolean;
    channels?: string[];
    recipientCount?: number;
    previewText?: string;
    appDownloadUrl?: string;
    whatsappTemplate?: string | null;
    whatsappSendMode?: string | null;
    willQueue?: boolean;
    queued?: boolean;
    batches?: number;
    sentWhatsapp?: number;
    sentEmail?: number;
    failed?: number;
    skipped?: number;
    results?: Array<{
      patientId: string;
      displayName?: string;
      channel: string;
      success: boolean;
      error?: string;
    }>;
  }>(res);
}

export async function djangoBulkAssignPracticePatients(
  practiceId: string,
  payload: {
    assignedDoctorId: string | null;
    patientIds?: string[];
    allMatching?: boolean;
    q?: string;
  },
) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/patients/practice/${encodeURIComponent(practiceId)}/assign/`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({
        assignedDoctorId: payload.assignedDoctorId ?? '',
        patientIds: payload.patientIds ?? [],
        allMatching: Boolean(payload.allMatching),
        q: payload.q ?? '',
      }),
    },
  );
  return djangoJson<{ assigned: number; assignedDoctorId: string | null }>(res);
}

export async function djangoGetPracticePatientAccount(practiceId: string, patientId: string) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/patients/practice/${encodeURIComponent(practiceId)}/${encodeURIComponent(patientId)}/`,
    { headers },
  );
  return djangoJson<DjangoPracticePatient>(res);
}

export async function djangoPatchPracticePatientAccount(
  practiceId: string,
  patientId: string,
  patch: Record<string, unknown>,
) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/patients/practice/${encodeURIComponent(practiceId)}/${encodeURIComponent(patientId)}/`,
    {
      method: 'PATCH',
      headers,
      body: JSON.stringify(patch),
    },
  );
  return djangoJson<DjangoPracticePatient>(res);
}

export async function djangoListPharmacyOrders() {
  if (!enabled()) return [];
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/marketplace/pharmacy-orders/`, { headers });
  if (!res.ok) return [];
  return djangoJson<Array<Record<string, unknown>>>(res);
}

/** Published pharmacies (approved Market partners) a prescription can be sent to. */
export async function djangoListPharmacies() {
  if (!enabled()) return [];
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/marketplace/pharmacies/`, { headers });
  return djangoJson<Array<Record<string, unknown>>>(res);
}

export async function djangoCreatePharmacyOrder(payload: Record<string, unknown>) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/marketplace/pharmacy-orders/`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  return djangoJson<Record<string, unknown>>(res);
}

export async function djangoListClinicAuditLogs(practiceId: string, limit = 100) {
  if (!enabled()) return [];
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/practices/${encodeURIComponent(practiceId)}/audit-logs/?limit=${limit}`,
    { headers },
  );
  if (!res.ok) return [];
  return djangoJson<Array<Record<string, unknown>>>(res);
}

export async function djangoMarkNotificationRead(notificationId: string) {
  if (!enabled()) return;
  const headers = await authHeaders();
  await fetch(`${API_BASE}/api/v1/notifications/${notificationId}/read/`, {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
}

export function clearDjangoTokens() {
  sessionStorage.removeItem('anixi_jwt_access');
  localStorage.removeItem('anixi_jwt_access');
  localStorage.removeItem('anixi_jwt_refresh');
}

/** Blacklist the refresh token on the server, then drop local tokens. Best effort. */
export async function revokeDjangoSession(): Promise<void> {
  const refresh = localStorage.getItem('anixi_jwt_refresh');
  if (enabled()) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json', 'X-Client': 'doctor-web' };
    const csrf = readCookie('anixi_csrf');
    if (csrf) headers['X-CSRF-Token'] = csrf;
    try {
      await fetch(`${API_BASE}/api/v1/auth/logout/`, {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify(refresh ? { refresh } : {}),
      });
    } catch {
      // Offline: the refresh token still expires on its own.
    }
  }
  clearDjangoTokens();
}

const clinicOnboardingKey = (userId: string) => `anixi_clinic_onboarding_complete_${userId}`;

export async function markClinicOnboardingComplete(userId: string) {
  localStorage.setItem(clinicOnboardingKey(userId), '1');
  if (!enabled()) return;
  try {
    await djangoPatchMe({ clinicOnboardingComplete: true });
  } catch (error) {
    console.warn('markClinicOnboardingComplete failed to persist:', error);
  }
}

export function readClinicOnboardingComplete(userId: string): boolean {
  return localStorage.getItem(clinicOnboardingKey(userId)) === '1';
}

export async function djangoFetchTeleconsultToken(appointmentId: string) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/appointments/${appointmentId}/teleconsult/token/`,
    { method: 'POST', headers, body: JSON.stringify({}) },
  );
  return djangoJson<{
    serverUrl: string;
    token: string;
    roomName: string;
    ayahTakingNotes?: boolean;
    ayahSessionId?: string | null;
  }>(res);
}

export async function djangoListConversations() {
  if (!enabled()) return [];
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/messaging/conversations/`, { headers });
  return djangoJson<Array<Record<string, unknown>>>(res);
}

export async function djangoGetOrCreateConversation(params: {
  patientId: string;
  clinicianId?: string;
}) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/messaging/conversations/`, {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  return djangoJson<Record<string, unknown>>(res);
}

export async function djangoListMessages(conversationId: string) {
  if (!enabled()) return [];
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/messaging/conversations/${conversationId}/messages/`,
    { headers },
  );
  return djangoJson<Array<Record<string, unknown>>>(res);
}

export async function djangoSendMessage(conversationId: string, text: string) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/messaging/conversations/${conversationId}/messages/`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({ body: text }),
    },
  );
  return djangoJson<Record<string, unknown>>(res);
}

export async function djangoCreateSharingRequest(params: {
  clinicianId: string;
  patientId?: string;
  message?: string;
}) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/patients/sharing/`, {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  return djangoJson<{ id: string }>(res);
}

export async function djangoFetchPractice(practiceId: string) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/practices/${practiceId}/`, { headers });
  return djangoJson<Record<string, unknown>>(res);
}

async function djangoPublicJson<T>(res: Response): Promise<T> {
  const json = await readResponseJson<Envelope<T>>(res);
  if (!json || typeof json !== 'object' || !('success' in json)) {
    throw new Error('The API returned an unexpected response.');
  }
  if (!json.success) throw new Error(formatDjangoError(json.error));
  return json.data;
}

export async function djangoListPublicClinics(): Promise<Array<Record<string, unknown>>> {
  if (!enabled() || !API_BASE) return [];
  const res = await fetch(`${API_BASE}/api/v1/practices/public/`, {
    headers: { 'X-Client': 'doctor-web' },
  });
  return djangoPublicJson<Array<Record<string, unknown>>>(res);
}

export async function djangoGetPublicClinic(
  practiceId: string,
): Promise<Record<string, unknown> | null> {
  if (!enabled() || !API_BASE || !practiceId) return null;
  const res = await fetch(
    `${API_BASE}/api/v1/practices/public/${encodeURIComponent(practiceId)}/`,
    { headers: { 'X-Client': 'doctor-web' } },
  );
  if (res.status === 404) return null;
  return djangoPublicJson<Record<string, unknown>>(res);
}

export async function djangoListMedicalSchemes(search?: string) {
  if (!enabled()) return [];
  const qs = new URLSearchParams();
  if (search?.trim()) qs.set('q', search.trim());
  qs.set('limit', '200');
  const res = await fetch(`${API_BASE}/api/v1/catalog/medical-schemes/?${qs.toString()}`, {
    headers: { 'X-Client': 'doctor-web' },
  });
  return djangoPublicJson<
    Array<{ id: string; slug: string; name: string; shortName: string; category: string }>
  >(res);
}

export async function djangoGetPracticeAcceptedSchemes(practiceId: string) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/practices/${encodeURIComponent(practiceId)}/accepted-schemes/`,
    { headers },
  );
  return djangoJson<{
    acceptedSchemes: Array<{ id: string; slug: string; name: string; shortName: string; category: string }>;
    configureAcceptedSchemes: boolean;
  }>(res);
}

export async function djangoListMedicalSchemePlans(schemeSlug: string) {
  if (!enabled()) return [];
  const qs = new URLSearchParams();
  qs.set('schemeSlug', schemeSlug);
  qs.set('limit', '200');
  const res = await fetch(`${API_BASE}/api/v1/catalog/medical-scheme-plans/?${qs.toString()}`, {
    headers: { 'X-Client': 'doctor-web' },
  });
  return djangoPublicJson<
    Array<{ id: string; slug: string; name: string; schemeSlug: string; schemeName: string }>
  >(res);
}

export async function djangoPutPracticeAcceptedSchemes(
  practiceId: string,
  schemeSlugs: string[],
  planSlugs?: string[],
) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const payload: { schemeSlugs: string[]; planSlugs?: string[] } = { schemeSlugs };
  if (planSlugs !== undefined) payload.planSlugs = planSlugs;
  const res = await fetch(
    `${API_BASE}/api/v1/practices/${encodeURIComponent(practiceId)}/accepted-schemes/`,
    {
      method: 'PUT',
      headers,
      body: JSON.stringify(payload),
    },
  );
  return djangoJson<{
    acceptedSchemes: Array<{ id: string; slug: string; name: string; shortName: string; category: string }>;
    acceptedPlans: Array<{ id: string; slug: string; name: string; schemeSlug: string; schemeName: string }>;
    configureAcceptedSchemes: boolean;
  }>(res);
}

export async function djangoPatchPractice(practiceId: string, patch: Record<string, unknown>) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/practices/${practiceId}/`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify(patch),
  });
  return djangoJson<Record<string, unknown>>(res);
}

export async function djangoFetchPracticeMembers(practiceId: string) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/practices/${practiceId}/members/`, { headers });
  return djangoJson<Array<Record<string, unknown>>>(res);
}

export async function djangoGetPracticeMemberAccount(practiceId: string, userId: string) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/practices/${encodeURIComponent(practiceId)}/members/${encodeURIComponent(userId)}/`,
    { headers },
  );
  return djangoJson<Record<string, unknown>>(res);
}

export async function djangoPatchPracticeMember(
  practiceId: string,
  userId: string,
  patch: Record<string, unknown>,
) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/practices/${encodeURIComponent(practiceId)}/members/${encodeURIComponent(userId)}/`,
    {
      method: 'PATCH',
      headers,
      body: JSON.stringify(patch),
    },
  );
  return djangoJson<Record<string, unknown>>(res);
}

export async function djangoDeactivatePracticeMember(practiceId: string, userId: string) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/practices/${encodeURIComponent(practiceId)}/members/${encodeURIComponent(userId)}/`,
    { method: 'DELETE', headers },
  );
  return djangoJson<Record<string, unknown>>(res);
}

export async function djangoGetPracticeStats(practiceId: string) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/practices/${encodeURIComponent(practiceId)}/stats/`,
    { headers },
  );
  return djangoJson<Record<string, unknown>>(res);
}

export async function djangoGetPracticePatientEncounterSummaries(
  practiceId: string,
  patientId: string,
) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/practices/${encodeURIComponent(practiceId)}/patients/${encodeURIComponent(patientId)}/encounter-summaries/`,
    { headers },
  );
  return djangoJson<{
    appointments: Array<Record<string, unknown>>;
    unichartEncounters: Array<{ number?: string; date?: string; type?: string }>;
  }>(res);
}

export type DjangoPracticeClinicalMetrics = {
  daysBack: number;
  patientCount: number;
  patientsWithAdherenceData?: number;
  needingAttention: number;
  avgAdherence: number | null;
  vitalsReadings?: number;
  vitalsUrgentPatients: number;
  vitalsWarningPatients: number;
  appointments: {
    total: number;
    completed: number;
    pending: number;
    cancelled: number;
    completionRate: number;
  };
  labsDocuments: number;
  symptomCheckIns: number;
  activeTreatments: number;
  chronicPatients: number;
  attentionPatients?: Array<{
    patientId: string;
    displayName?: string;
    adherenceRate?: number;
    reason?: string;
  }>;
};

export async function djangoGetPracticeClinicalMetrics(
  practiceId: string,
  daysBack = 30,
): Promise<DjangoPracticeClinicalMetrics> {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/practices/${encodeURIComponent(practiceId)}/clinical-metrics/?daysBack=${encodeURIComponent(String(daysBack))}`,
    { headers },
  );
  return djangoJson<DjangoPracticeClinicalMetrics>(res);
}

export async function djangoGetPracticeScheduleMap(practiceId: string) {
  if (!enabled()) return { daySchedules: {}, weeklyHours: {} };
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/practices/${encodeURIComponent(practiceId)}/schedule/`,
    { headers },
  );
  return djangoJson<{
    daySchedules?: Record<string, Record<string, unknown>>;
    weeklyHours?: Record<string, unknown>;
  }>(res);
}

export async function djangoGetBookingPolicy(practiceId: string) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/practices/${practiceId}/booking-policy/`, { headers });
  return djangoJson<Record<string, unknown>>(res);
}

export async function djangoUpdateBookingPolicy(practiceId: string, patch: Record<string, unknown>) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/practices/${practiceId}/booking-policy/`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify(patch),
  });
  return djangoJson<Record<string, unknown>>(res);
}

export async function djangoGetBookableBlocks(practiceId: string, doctorId?: string) {
  if (!enabled()) return [];
  const headers = await authHeaders();
  const qs = doctorId ? `?doctorId=${encodeURIComponent(doctorId)}` : '';
  const res = await fetch(`${API_BASE}/api/v1/practices/${practiceId}/bookable-blocks/${qs}`, { headers });
  return djangoJson<Array<Record<string, unknown>>>(res);
}

export async function djangoEnsureDefaultClinicalHours(
  practiceId: string,
  options?: { fillMissingWeekdays?: boolean },
) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/practices/${encodeURIComponent(practiceId)}/bookable-blocks/ensure-defaults/`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({
        fillMissingWeekdays: options?.fillMissingWeekdays !== false,
      }),
    },
  );
  return djangoJson<{
    createdBlocks: number;
    cliniciansUpdated: number;
    standardWeekdays: Array<{ dayOfWeek: number; startTime: string; endTime: string }>;
    blocks: Array<Record<string, unknown>>;
  }>(res);
}

export async function djangoGetSoftBlocks(practiceId: string, doctorId?: string) {
  if (!enabled()) return [];
  const headers = await authHeaders();
  const qs = doctorId ? `?doctorId=${encodeURIComponent(doctorId)}` : '';
  const res = await fetch(`${API_BASE}/api/v1/practices/${practiceId}/soft-blocks/${qs}`, { headers });
  return djangoJson<Array<Record<string, unknown>>>(res);
}

export async function djangoProvisionPractice(options?: Record<string, unknown>) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/practices/provision/`, {
    method: 'POST',
    headers,
    body: JSON.stringify(options ?? {}),
  });
  return djangoJson<Record<string, unknown>>(res);
}

export async function djangoChangePassword(currentPassword: string, newPassword: string) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/auth/change-password/`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ currentPassword, newPassword }),
  });
  return djangoJson<{ changed: boolean }>(res);
}

export async function djangoEndTeleconsult(appointmentId: string) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/appointments/${appointmentId}/teleconsult/end/`,
    { method: 'POST', headers, body: JSON.stringify({}) },
  );
  return djangoJson<{ ended: boolean }>(res);
}

export async function djangoCreateBookableBlock(
  practiceId: string,
  payload: Record<string, unknown>,
) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/practices/${encodeURIComponent(practiceId)}/bookable-blocks/`,
    { method: 'POST', headers, body: JSON.stringify(payload) },
  );
  return djangoJson<Record<string, unknown>>(res);
}

export async function djangoUpdateBookableBlock(
  practiceId: string,
  blockId: string,
  patch: Record<string, unknown>,
) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/practices/${encodeURIComponent(practiceId)}/bookable-blocks/${encodeURIComponent(blockId)}/`,
    { method: 'PATCH', headers, body: JSON.stringify(patch) },
  );
  return djangoJson<Record<string, unknown>>(res);
}

export async function djangoDeleteBookableBlock(practiceId: string, blockId: string) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/practices/${encodeURIComponent(practiceId)}/bookable-blocks/${encodeURIComponent(blockId)}/`,
    { method: 'DELETE', headers },
  );
  return djangoJson<{ deleted: boolean }>(res);
}

export async function djangoCreateSoftBlock(
  practiceId: string,
  payload: Record<string, unknown>,
) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/practices/${encodeURIComponent(practiceId)}/soft-blocks/`,
    { method: 'POST', headers, body: JSON.stringify(payload) },
  );
  return djangoJson<Record<string, unknown>>(res);
}

export async function djangoDeleteSoftBlock(practiceId: string, blockId: string) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/practices/${encodeURIComponent(practiceId)}/soft-blocks/${encodeURIComponent(blockId)}/`,
    { method: 'DELETE', headers },
  );
  return djangoJson<{ deleted: boolean }>(res);
}

export async function djangoGetPatientChart(patientId: string) {
  if (!enabled()) return null;
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/patients/${encodeURIComponent(patientId)}/chart/`,
    { headers },
  );
  if (!res.ok) return null;
  return djangoJson<Record<string, unknown>>(res);
}

export async function djangoListMedicalFiles(patientId: string) {
  if (!enabled() || !API_BASE) return [];
  try {
    const headers = await authHeaders();
    const res = await fetch(
      `${API_BASE}/api/v1/documents/medical-files/?patientId=${encodeURIComponent(patientId)}`,
      { headers },
    );
    if (!res.ok) return [];
    return (await djangoJson<Array<Record<string, unknown>>>(res)) ?? [];
  } catch (error) {
    console.warn('djangoListMedicalFiles failed:', error);
    return [];
  }
}

export async function djangoAutoMatchRoster() {
  if (!enabled()) return { matched: false };
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/patients/roster/auto-match/`, {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
  return djangoJson<{ matched: boolean }>(res);
}

export async function djangoBookAppointment(payload: Record<string, unknown>) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/appointments/book/`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  return djangoJson<{ appointmentId: string }>(res);
}

export async function djangoListWellnessProviders(category?: string) {
  if (!enabled()) return [];
  const headers = await authHeaders();
  const qs = category ? `?category=${encodeURIComponent(category)}` : '';
  const res = await fetch(`${API_BASE}/api/v1/community/wellness-providers/${qs}`, { headers });
  return djangoJson<Array<Record<string, unknown>>>(res);
}

export async function djangoListMyEmployers() {
  if (!enabled()) return [];
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/employers/mine/`, { headers });
  return djangoJson<Array<Record<string, unknown>>>(res);
}

export async function djangoCreateEmployer(input: {
  name: string;
  industry?: string;
  city?: string;
  province?: string;
  employeeTarget?: number;
}) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/employers/`, {
    method: 'POST',
    headers,
    body: JSON.stringify(input),
  });
  return djangoJson<Record<string, unknown>>(res);
}

export async function djangoListEmployerEnrollments(employerId: string) {
  if (!enabled()) return [];
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/employers/${encodeURIComponent(employerId)}/enrollments/`,
    { headers },
  );
  if (!res.ok) return [];
  return djangoJson<Array<Record<string, unknown>>>(res);
}

export async function djangoAddEmployerEnrollment(
  employerId: string,
  input: { email: string; displayName?: string },
) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/employers/${encodeURIComponent(employerId)}/enrollments/`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify(input),
    },
  );
  return djangoJson<Record<string, unknown>>(res);
}

const mediaUrlCache = new Map<string, { url: string; expiresAt: number }>();

function mediaUrlExpiry(token: string): number {
  try {
    const payloadPart = token.split('.')[1];
    if (!payloadPart) return Date.now() + 60_000;
    const payload = JSON.parse(
      atob(payloadPart.replace(/-/g, '+').replace(/_/g, '/')),
    ) as { exp?: number };
    if (!payload.exp) return Date.now() + 4 * 60_000;
    return payload.exp * 1000 - 60_000;
  } catch {
    return Date.now() + 60_000;
  }
}

export async function djangoFetchDocumentUrl(
  storageKey: string,
  forceRefresh = false,
): Promise<string | null> {
  if (!enabled() || !storageKey) return null;
  const key = extractMediaStorageKey(storageKey) || storageKey;
  if (!forceRefresh) {
    const cached = mediaUrlCache.get(key);
    if (cached && cached.expiresAt > Date.now()) return cached.url;
  }
  const token = await resolveAccessToken(forceRefresh);
  const url = `${API_BASE}/api/v1/documents/media/${encodeMediaStorageKey(key)}/?access=${encodeURIComponent(token)}`;
  mediaUrlCache.set(key, { url, expiresAt: mediaUrlExpiry(token) });
  return url;
}

/** Open a protected document in a new tab with a fresh access token. */
export async function djangoOpenMediaDocument(
  urlOrKey: string | null | undefined,
): Promise<void> {
  const trimmed = urlOrKey?.trim();
  if (!trimmed) return;

  const key = extractMediaStorageKey(trimmed) ?? trimmed;
  const url = await djangoFetchDocumentUrl(key, true);
  if (!url) return;
  window.open(url, '_blank', 'noopener,noreferrer');
}

/** Extract the storage key from an API media URL (with or without ?access= token). */
export function djangoMediaUrlToStorageKey(
  url: string | null | undefined,
): string | undefined {
  const trimmed = url?.trim();
  if (!trimmed) return undefined;
  return extractMediaStorageKey(trimmed) ?? trimmed;
}

/** Append JWT access token to API media URLs so `<img>` tags can load protected files. */
export async function djangoResolveMediaUrl(
  url: string | null | undefined,
): Promise<string | undefined> {
  const trimmed = url?.trim();
  if (!trimmed) return undefined;
  if (isDirectBrowserMediaUrl(trimmed)) return trimmed;

  const key = extractMediaStorageKey(trimmed);
  if (!key) return trimmed;
  return (await djangoFetchDocumentUrl(key)) ?? trimmed;
}

export async function enrichDoctorMediaUrls<
  T extends { role: string; logoUrl?: string; profileImageUrl?: string },
>(user: T): Promise<T> {
  if (user.role !== 'doctor') return user;
  return {
    ...user,
    logoUrl: await djangoResolveMediaUrl(user.logoUrl),
    profileImageUrl: await djangoResolveMediaUrl(user.profileImageUrl),
  };
}

// --- Support requests -------------------------------------------------------

export async function djangoCreateSupportRequest(params: {
  doctorId: string;
  subject: string;
  message: string;
}) {
  if (!enabled()) return { id: 'support-placeholder' };
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/support/`, {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  if (!res.ok) throw new Error(`Support request failed: ${res.status}`);
  return djangoJson<{ id: string }>(res);
}

export async function djangoListSupportRequests(
  doctorId: string,
  limit = 50,
) {
  if (!enabled()) return [];
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/support/?doctorId=${encodeURIComponent(doctorId)}&limit=${limit}`,
    { headers },
  );
  if (!res.ok) return [];
  return djangoJson<Array<Record<string, unknown>>>(res);
}

// --- Patient chart / logs ---------------------------------------------------

export async function djangoGetPatientDayLogs(
  patientId: string,
  date: string,
) {
  if (!enabled()) return null;
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/patients/${encodeURIComponent(patientId)}/logs/${encodeURIComponent(date)}/`,
    { headers },
  );
  if (!res.ok) return null;
  return djangoJson<Record<string, unknown>>(res);
}

export type DjangoAdherenceRecord = {
  id: string;
  userId?: string;
  type?: string;
  itemType?: string;
  itemId?: string;
  medicationName?: string;
  dosage?: string;
  dosageUnit?: string;
  scheduledTime?: string;
  scheduledFor?: string;
  status?: string;
  takenTime?: string;
  recordedAt?: string;
  createdAt?: string;
  notes?: string;
  unit?: string;
  recordedValue?: unknown;
};

export async function djangoListAdherence(
  patientId: string,
  params?: {
    fromDate?: string;
    toDate?: string;
    type?: 'medication' | 'vital' | 'mood';
    limit?: number;
  },
): Promise<DjangoAdherenceRecord[]> {
  if (!enabled()) return [];
  try {
    const headers = await authHeaders();
    const qs = new URLSearchParams();
    if (params?.fromDate) qs.set('fromDate', params.fromDate);
    if (params?.toDate) qs.set('toDate', params.toDate);
    if (params?.type) qs.set('type', params.type);
    qs.set('limit', String(params?.limit ?? 200));
    const res = await fetch(
      `${API_BASE}/api/v1/clinical/${encodeURIComponent(patientId)}/adherence/?${qs}`,
      { headers },
    );
    if (!res.ok) return [];
    return (await djangoJson<DjangoAdherenceRecord[]>(res)) ?? [];
  } catch (error) {
    console.warn('djangoListAdherence failed:', patientId, error);
    return [];
  }
}

export type DjangoMoodEntry = {
  id: string;
  userId?: string;
  mood?: number;
  score?: number;
  note?: string;
  notes?: string;
  checkType?: string;
  recordedAt?: string;
  createdAt?: string;
};

export async function djangoListMood(
  patientId: string,
  params?: {
    fromDate?: string;
    toDate?: string;
    limit?: number;
  },
): Promise<DjangoMoodEntry[]> {
  if (!enabled()) return [];
  const headers = await authHeaders();
  const qs = new URLSearchParams();
  if (params?.fromDate) qs.set('fromDate', params.fromDate);
  if (params?.toDate) qs.set('toDate', params.toDate);
  qs.set('limit', String(params?.limit ?? 100));
  const res = await fetch(
    `${API_BASE}/api/v1/clinical/${encodeURIComponent(patientId)}/mood/?${qs}`,
    { headers },
  );
  return djangoJson<DjangoMoodEntry[]>(res);
}

export async function djangoSaveMoodEntry(
  patientId: string,
  payload: {
    mood?: number | string;
    score?: number;
    note?: string;
    notes?: string;
    checkType?: string;
    recordedAt?: string;
    date?: string;
  },
): Promise<DjangoMoodEntry> {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/clinical/${encodeURIComponent(patientId)}/mood/`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    },
  );
  return djangoJson<DjangoMoodEntry>(res);
}

// --- Queue arrival status ---------------------------------------------------

export async function djangoUpdateArrivalStatus(
  appointmentId: string,
  arrivalStatus: string,
  checkedInBy?: string,
) {
  if (!enabled()) return { updated: false };
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/appointments/${encodeURIComponent(appointmentId)}/arrival/`,
    {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ arrivalStatus, checkedInBy }),
    },
  );
  if (!res.ok) throw new Error(`Arrival update failed: ${res.status}`);
  return djangoJson<{ updated: boolean }>(res);
}

// --- Practice daily schedule -----------------------------------------------

export async function djangoGetPracticeDailySchedule(
  practiceId: string,
  date: string,
) {
  if (!enabled()) return null;
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/practices/${encodeURIComponent(practiceId)}/schedule/${encodeURIComponent(date)}/`,
    { headers },
  );
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Schedule fetch failed: ${res.status}`);
  return djangoJson<Record<string, unknown>>(res);
}

export async function djangoSetPracticeDailySchedule(
  practiceId: string,
  date: string,
  payload: Record<string, unknown>,
) {
  if (!enabled()) return { updated: false };
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/practices/${encodeURIComponent(practiceId)}/schedule/${encodeURIComponent(date)}/`,
    {
      method: 'PUT',
      headers,
      body: JSON.stringify(payload),
    },
  );
  if (!res.ok) throw new Error(`Schedule save failed: ${res.status}`);
  return djangoJson<Record<string, unknown>>(res);
}

export async function djangoDeletePracticeDailySchedule(
  practiceId: string,
  date: string,
) {
  if (!enabled()) return { deleted: false };
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/practices/${encodeURIComponent(practiceId)}/schedule/${encodeURIComponent(date)}/`,
    { method: 'DELETE', headers },
  );
  if (!res.ok) throw new Error(`Schedule delete failed: ${res.status}`);
  return djangoJson<{ deleted: boolean }>(res);
}

export async function djangoSearchDoctors(filters: {
  medicalSpecialty?: string;
  practiceCity?: string;
  maxResults?: number;
}) {
  if (!enabled()) return [];
  const params = new URLSearchParams();
  if (filters.medicalSpecialty?.trim()) {
    params.set('specialty', filters.medicalSpecialty.trim());
  }
  if (filters.practiceCity?.trim()) {
    params.set('city', filters.practiceCity.trim());
  }
  params.set('limit', String(filters.maxResults ?? 20));
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/auth/doctors/directory/?${params}`, { headers });
  return djangoJson<Array<Record<string, unknown>>>(res);
}

export type MarketplacePartnerApplication = {
  id: string;
  partnerType: 'wellness' | 'pharmacy';
  businessName: string;
  category?: string | null;
  tagline?: string | null;
  description?: string | null;
  email: string;
  phone?: string | null;
  city?: string | null;
  province?: string | null;
  address?: string | null;
  deliveryAvailable?: boolean;
  offerings?: Array<{ name: string; description?: string; price?: string | null }>;
  website?: string | null;
  registrationNumber?: string | null;
  operatingHours?: string | null;
  country?: string | null;
  status: 'pending' | 'approved' | 'rejected';
  rejectionReason?: string | null;
  createdAt?: string | null;
};

export async function djangoSubmitMarketplacePartnerApplication(
  payload: Record<string, unknown>,
) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/marketplace/partner-applications/`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return djangoJson<MarketplacePartnerApplication>(res);
}

export async function djangoGetMyMarketplacePartnerApplication() {
  if (!enabled()) return null;
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/marketplace/partner-applications/me/`, {
    headers,
  });
  return djangoJson<MarketplacePartnerApplication | null>(res);
}

export type PartnerOffering = {
  name: string;
  description?: string;
  price?: string | null;
};

export type PartnerListing = {
  applicationId: string;
  partnerType: 'wellness' | 'pharmacy';
  listingId: string;
  businessName: string;
  category?: string | null;
  tagline?: string | null;
  description?: string | null;
  email?: string | null;
  phone?: string | null;
  city?: string | null;
  province?: string | null;
  address?: string | null;
  deliveryAvailable?: boolean;
  published: boolean;
  verified: boolean;
  offerings: PartnerOffering[];
  website?: string | null;
  registrationNumber?: string | null;
  operatingHours?: string | null;
  country?: string | null;
  status: string;
};

export type PartnerOrder = {
  id: string;
  pharmacyId?: string | null;
  pharmacyName?: string | null;
  pharmacyEmail?: string | null;
  status?: string | null;
  source?: string | null;
  prescriptionText?: string | null;
  lineItems?: Array<{
    name: string;
    description?: string;
    price?: string | null;
    quantity?: number;
  }>;
  notes?: string | null;
  deliveryRequested?: boolean;
  appointmentId?: string | null;
  doctorName?: string | null;
  doctorEmail?: string | null;
  patientName?: string | null;
  patientPhone?: string | null;
  patientEmail?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
};

export async function djangoGetPartnerListing() {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/marketplace/partner/listing/me/`, { headers });
  return djangoJson<PartnerListing>(res);
}

export async function djangoUpdatePartnerListing(payload: Partial<PartnerListing>) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/api/v1/marketplace/partner/listing/me/`, {
    method: 'PATCH',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return djangoJson<PartnerListing>(res);
}

export async function djangoGetPartnerOrders(status?: string) {
  if (!enabled()) return [];
  const headers = await authHeaders();
  const qs = status ? `?status=${encodeURIComponent(status)}` : '';
  const res = await fetch(`${API_BASE}/api/v1/marketplace/partner/orders/${qs}`, { headers });
  return djangoJson<PartnerOrder[]>(res);
}

export async function djangoGetPartnerOrder(orderId: string) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/marketplace/partner/orders/${encodeURIComponent(orderId)}/`,
    { headers },
  );
  return djangoJson<PartnerOrder>(res);
}

export async function djangoUpdatePartnerOrderStatus(orderId: string, status: string) {
  if (!enabled()) throw new Error('Django API not configured');
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/api/v1/marketplace/partner/orders/${encodeURIComponent(orderId)}/`,
    {
      method: 'PATCH',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    },
  );
  return djangoJson<PartnerOrder>(res);
}

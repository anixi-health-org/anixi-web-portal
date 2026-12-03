import type { AyahResponse } from '../lib/ayahResponse';
import {
  djangoCompanionStream,
  djangoListDoctorDrafts,
  djangoResolveDoctorDraft,
  isDjangoApiEnabled,
} from './djangoApiService';

/** Record ids on the open screen. Keys match what the server accepts in `pageContext.ids`. */
export type PageContextIds = {
  patientId?: string;
  appointmentId?: string;
  invoiceId?: string;
  claimId?: string;
  referralId?: string;
  prescriptionId?: string;
  medicationId?: string;
  sessionId?: string;
  conversationId?: string;
  memberId?: string;
  roomId?: string;
  screeningDayId?: string;
  programmeId?: string;
  orderId?: string;
  documentId?: string;
  noteId?: string;
  formId?: string;
  shiftId?: string;
  agencyId?: string;
  planId?: string;
  goalId?: string;
  entryId?: string;
};

/** Which screen the person has open, so "this" and "here" mean something to Ayah. */
export type PageContext = {
  route: string;
  screen: string;
  ids: PageContextIds;
};

export type AskAnixiContext = {
  /** The screen open when the message was sent. Sent unchanged to the companion stream. */
  pageContext?: PageContext;
  patientId?: string;
  appointmentId?: string;
  patientName?: string;
  practiceId?: string;
  practiceSnapshot?: Record<string, unknown>;
  patientSnapshot?: Record<string, unknown>;
  dashboardIntent?: string;
  clinicDate?: string;
  clinicTimezone?: string;
  voiceLanguage?: string;
  voiceMode?: boolean;
  onboardingFlow?: string;
  onboardingStep?: string | number;
  onboardingStepLabel?: string;
  onboardingStepId?: string;
  /** When set, Ayah returns here after the doctor approves a clinical_report draft. */
  returnPath?: string;
  /** Signals Ayah to run the H&P report drafting workflow. */
  draftIntent?: 'clinical_report' | 'clinical_note' | 'message_reply';
  visitNote?: string;
  scribeSummary?: string;
  unichartPreviewId?: string;
  unichartPreviewStatus?: string;
  unichartPreviewPatientId?: string;
  importJobId?: string;
  importJobStatus?: string;
  unichartBatchApplied?: number;
  unichartBatchTotal?: number;
  /** Portal already ran UniCharts OCR/import — agent must not ask for the file again. */
  unichartImportSummary?: string;
  /** Portal surface — echoed in Django runtime brief. */
  clientSurface?: string;
  preferredLanguage?: string;
  /** Copilot JSON / billing helpers */
  responseFormat?: 'json' | string;
  query?: string;
  noteSnippet?: string;
  patientMessage?: string;
};

export type DoctorAgentDraft = {
  id: string;
  type: string;
  status: string;
  preview?: string;
  payload?: Record<string, unknown>;
  patientId?: string;
  appointmentId?: string;
  /** True when the clinician may reword the text before approving. */
  editable?: boolean;
};

/** The clinician's own wording (editable drafts) and why they discarded it. */
export type DraftDecisionDetails = { content?: string; reason?: string };

export type ResolvedDoctorDraftResult = {
  draftId: string;
  preview?: string;
  payload?: Record<string, unknown>;
  type?: string;
  patientId?: string | null;
  appointmentId?: string | null;
  status?: string;
  sent?: boolean;
  /** What approving did (for example the appointment or patient it created). */
  result?: Record<string, unknown> | null;
};

function normalizeDoctorDraft(row: Record<string, unknown>): DoctorAgentDraft {
  const preview =
    (typeof row.preview === 'string' && row.preview) ||
    (typeof row.content === 'string' && row.content) ||
    '';
  return {
    id: String(row.id),
    type: String(row.type ?? ''),
    status: String(row.status ?? ''),
    preview,
    payload: (row.payload as Record<string, unknown> | undefined) ?? {},
    patientId: row.patientId != null ? String(row.patientId) : undefined,
    appointmentId: row.appointmentId != null ? String(row.appointmentId) : undefined,
    editable: row.editable === true,
  };
}

export function formatAskAnixiError(err: unknown): string {
  if (err instanceof Error) {
    if (err.name === 'AbortError') return 'Request cancelled';
    if (/Start Mastra locally|Ayah cloud proxy is not configured/.test(err.message)) {
      if (process.env.NODE_ENV === 'production' || process.env.REACT_APP_AYAH_USE_CLOUD_ONLY === 'true') {
        return 'Ayah is temporarily unavailable. Please try again in a moment.';
      }
      return err.message;
    }
    if (/^network error$/i.test(err.message) || err.message === 'Failed to fetch') {
      if (process.env.NODE_ENV === 'production' || process.env.REACT_APP_AYAH_USE_CLOUD_ONLY === 'true') {
        return 'Cannot reach Ayah right now. Check your connection and try again.';
      }
      return 'Cannot reach Ayah. Start Mastra locally: cd anixi-agents && npm run dev';
    }
    return err.message;
  }
  return 'Ayah is unavailable right now. Please try again.';
}

export async function streamAskAnixi(params: {
  message: string;
  context?: AskAnixiContext;
  threadId?: string;
  agentId?: string;
  onChunk: (text: string) => void;
  /** Ayah's structured answer, rendered as a card instead of her streamed text. */
  onResponse?: (response: AyahResponse) => void;
  onSources?: (sources: string[]) => void;
  signal?: AbortSignal;
}): Promise<void> {
  // Django path owns the companion stream once REACT_APP_ANIXI_API_URL is set.
  if (isDjangoApiEnabled()) {
    await djangoCompanionStream({
      message: params.message,
      context: params.context,
      threadId: params.threadId,
      agentId: params.agentId,
      onChunk: params.onChunk,
      onResponse: params.onResponse,
      onSources: params.onSources,
      signal: params.signal,
    });
    return;
  }

  // Firebase Auth is gone. There is no currentFirebaseUser to mint an ID token, and
  // the old Mastra cloud/local paths relied on Firebase Functions + an ID token.
  // Without a Django backend configured the stream is unavailable.
  throw new Error(
    'Ayah is not available. Set REACT_APP_ANIXI_API_URL to enable the Django companion stream, or start Mastra locally.',
  );
}

export async function listDoctorPendingDrafts(): Promise<DoctorAgentDraft[]> {
  if (isDjangoApiEnabled()) {
    const rows = (await djangoListDoctorDrafts()) as Record<string, unknown>[];
    return rows.map(normalizeDoctorDraft);
  }
  // Firebase Functions path removed.
  return [];
}

export async function resolveDoctorDraft(
  draftId: string,
  decision: 'approved' | 'rejected',
  details: DraftDecisionDetails = {},
): Promise<ResolvedDoctorDraftResult> {
  if (isDjangoApiEnabled()) {
    const result = await djangoResolveDoctorDraft(draftId, decision, details);
    return {
      draftId,
      status: result?.status,
      type: result?.type,
      preview: result?.preview,
      payload: result?.payload,
      patientId: result?.patientId ?? null,
      appointmentId: result?.appointmentId ?? null,
      sent: result?.sent,
      result: result?.result ?? null,
    };
  }
  // Firebase Functions path removed.
  return { draftId, status: decision === 'approved' ? 'approved' : 'rejected' };
}

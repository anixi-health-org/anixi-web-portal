/**
 * Clinical forms: practice templates and per-Warrior responses (Django API only).
 */
import type { FormAnswers, FormField } from '../lib/clinicalForms';
import { djangoRequest } from './djangoApiService';

const BASE = '/api/v1/clinical-forms';

export interface FormTemplate {
  id: string;
  practiceId: string;
  title: string;
  description: string;
  fields: FormField[];
  version: number;
  active: boolean;
  createdBy: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  responseCount?: number;
}

export type FormResponseStatus = 'draft' | 'completed';

export interface FormResponse {
  id: string;
  templateId: string;
  templateVersion: number;
  title: string;
  fields: FormField[];
  patientId: string;
  practiceId: string;
  appointmentId: string | null;
  answers: FormAnswers;
  status: FormResponseStatus;
  createdBy: string | null;
  createdByName: string | null;
  completedBy: string | null;
  completedByName: string | null;
  completedAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface TemplateInput {
  title: string;
  description: string;
  fields: FormField[];
}

export async function listPracticeTemplates(
  practiceId: string,
  options: { activeOnly?: boolean } = {},
): Promise<{ templates: FormTemplate[]; canManage: boolean }> {
  const query = options.activeOnly ? '?active=true' : '';
  const data = await djangoRequest<{ templates: FormTemplate[]; canManage: boolean }>(
    `${BASE}/practices/${encodeURIComponent(practiceId)}/templates/${query}`,
  );
  return { templates: data?.templates ?? [], canManage: Boolean(data?.canManage) };
}

export function createTemplate(practiceId: string, input: TemplateInput): Promise<FormTemplate> {
  return djangoRequest<FormTemplate>(`${BASE}/practices/${encodeURIComponent(practiceId)}/templates/`, {
    method: 'POST',
    body: input,
  });
}

export function updateTemplate(
  templateId: string,
  patch: Partial<TemplateInput> & { active?: boolean },
): Promise<FormTemplate> {
  return djangoRequest<FormTemplate>(`${BASE}/templates/${encodeURIComponent(templateId)}/`, {
    method: 'PATCH',
    body: patch,
  });
}

export async function listPatientResponses(
  patientId: string,
  options: { appointmentId?: string } = {},
): Promise<FormResponse[]> {
  const query = options.appointmentId
    ? `?appointmentId=${encodeURIComponent(options.appointmentId)}`
    : '';
  const data = await djangoRequest<FormResponse[]>(
    `${BASE}/patients/${encodeURIComponent(patientId)}/responses/${query}`,
  );
  return data ?? [];
}

export function startResponse(
  patientId: string,
  input: { templateId: string; appointmentId?: string | null; answers?: FormAnswers },
): Promise<FormResponse> {
  return djangoRequest<FormResponse>(`${BASE}/patients/${encodeURIComponent(patientId)}/responses/`, {
    method: 'POST',
    body: input,
  });
}

export function getResponse(responseId: string): Promise<FormResponse> {
  return djangoRequest<FormResponse>(`${BASE}/responses/${encodeURIComponent(responseId)}/`);
}

export function saveResponseDraft(responseId: string, answers: FormAnswers): Promise<FormResponse> {
  return djangoRequest<FormResponse>(`${BASE}/responses/${encodeURIComponent(responseId)}/`, {
    method: 'PATCH',
    body: { answers },
  });
}

export function completeResponse(responseId: string, answers: FormAnswers): Promise<FormResponse> {
  return djangoRequest<FormResponse>(`${BASE}/responses/${encodeURIComponent(responseId)}/complete/`, {
    method: 'POST',
    body: { answers },
  });
}

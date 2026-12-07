import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeftIcon,
  CheckCircleIcon,
  DocumentTextIcon,
  PencilSquareIcon,
  PrinterIcon,
} from '@heroicons/react/24/outline';
import { useAuth } from '../hooks/AuthContext';
import { useNavigateWithFallback } from '../hooks/useNavigateWithFallback';
import { PageHeader, PageShell } from '../components/page-layout';
import { DetailPageSkeleton } from '../components/ui';
import { getPatientForDoctorView } from '../services/patientManagementService';
import {
  completeResponse,
  listPatientResponses,
  listPracticeTemplates,
  saveResponseDraft,
  startResponse,
  type FormResponse,
  type FormTemplate,
} from '../services/clinicalFormsService';
import {
  formatAnswer,
  isInputField,
  normalizeAnswers,
  parseNumberInput,
  validateAnswers,
  type FormAnswerValue,
  type FormField,
} from '../lib/clinicalForms';

type AnswerState = Record<string, FormAnswerValue | undefined>;

const PRINT_ROOT_ID = 'clinical-form-print';
const PRINT_CSS = `@media print {
  body * { visibility: hidden !important; }
  #${PRINT_ROOT_ID}, #${PRINT_ROOT_ID} * { visibility: visible !important; }
  #${PRINT_ROOT_ID} { position: absolute; left: 0; top: 0; width: 100%; padding: 24px; }
}`;

const inputClass =
  'w-full rounded-lg border border-[#e1e7ef] bg-white px-3 py-2 text-sm text-[#0E2340] focus:border-anixi-green focus:outline-none focus:ring-1 focus:ring-anixi-green';

function formatDateTime(iso: string | null): string {
  if (!iso) return '';
  return new Date(iso).toLocaleString('en-ZA', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const PatientFormsPage: React.FC = () => {
  const { navigateBack } = useNavigateWithFallback();
  const { patientId } = useParams<{ patientId: string }>();
  const [searchParams] = useSearchParams();
  const appointmentId = searchParams.get('appointmentId');
  const { user, practiceSession } = useAuth();
  const practiceId = practiceSession?.practice?.id ?? null;
  const practiceName = practiceSession?.practice?.name ?? '';

  const [patientName, setPatientName] = useState('');
  const [templates, setTemplates] = useState<FormTemplate[]>([]);
  const [responses, setResponses] = useState<FormResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [starting, setStarting] = useState(false);
  const [open, setOpen] = useState<FormResponse | null>(null);

  const load = useCallback(async () => {
    if (!patientId) return;
    setLoading(true);
    setError(null);
    try {
      const [rows, tpl] = await Promise.all([
        listPatientResponses(patientId),
        practiceId ? listPracticeTemplates(practiceId, { activeOnly: true }) : Promise.resolve(null),
      ]);
      setResponses(rows);
      setTemplates(tpl?.templates ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load forms for this Patient.');
    } finally {
      setLoading(false);
    }
  }, [patientId, practiceId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!user?.id || !patientId) return;
    let cancelled = false;
    getPatientForDoctorView(user.id, patientId)
      .then((p) => {
        if (!cancelled && p?.displayName) setPatientName(p.displayName.trim());
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [user?.id, patientId]);

  const replaceResponse = (next: FormResponse) => {
    setResponses((rows) => {
      const exists = rows.some((r) => r.id === next.id);
      return exists ? rows.map((r) => (r.id === next.id ? next : r)) : [next, ...rows];
    });
    setOpen(next);
  };

  const start = async () => {
    if (!patientId || !selectedTemplateId) return;
    setStarting(true);
    setError(null);
    try {
      const created = await startResponse(patientId, {
        templateId: selectedTemplateId,
        appointmentId: appointmentId || null,
      });
      replaceResponse(created);
      setSelectedTemplateId('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start the form.');
    } finally {
      setStarting(false);
    }
  };

  const drafts = useMemo(() => responses.filter((r) => r.status === 'draft'), [responses]);
  const completed = useMemo(() => responses.filter((r) => r.status === 'completed'), [responses]);

  if (!patientId) {
    return (
      <PageShell>
        <div className="rounded-[12px] border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          Patient ID not found
        </div>
      </PageShell>
    );
  }

  if (loading) {
    return (
      <PageShell>
        <DetailPageSkeleton />
      </PageShell>
    );
  }

  return (
    <PageShell>
      <style>{PRINT_CSS}</style>
      <button
        type="button"
        onClick={() => (open ? setOpen(null) : navigateBack(`/patient-profile/${patientId}`))}
        className="mb-4 inline-flex h-9 items-center gap-2 rounded-[10px] border border-[#e1e7ef] bg-white px-3 text-sm font-medium text-[#344256] hover:border-[#427160]/40 hover:text-[#427160]"
      >
        <ArrowLeftIcon className="h-4 w-4" />
        {open ? 'Back to forms' : 'Back to Patient Profile'}
      </button>

      {error ? (
        <div className="mb-4 rounded-[12px] border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>
      ) : null}

      {open ? (
        <FormResponseView
          key={open.id}
          response={open}
          patientName={patientName}
          practiceName={practiceName}
          onChanged={replaceResponse}
        />
      ) : (
        <>
          <PageHeader
            title="Clinical forms"
            description={
              patientName
                ? `Forms completed for ${patientName} by your practice.`
                : 'Forms completed for this Patient by your practice.'
            }
          />

          <section className="mb-6 rounded-[20px] border border-[#D8DEE5] bg-white p-5 shadow-sm">
            <p className="font-semibold text-[#0E2340]">Start a form</p>
            {appointmentId ? (
              <p className="mt-1 text-xs text-[#65758b]">This form will be linked to the selected appointment.</p>
            ) : null}
            {templates.length === 0 ? (
              <p className="mt-2 text-sm text-[#65758b]">
                Your practice has no active forms yet. Forms are set up under Practice settings, Forms.
              </p>
            ) : (
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <select
                  className={`${inputClass} sm:max-w-md`}
                  aria-label="Form to start"
                  value={selectedTemplateId}
                  onChange={(e) => setSelectedTemplateId(e.target.value)}
                >
                  <option value="">Choose a form</option>
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!selectedTemplateId || starting}
                  onClick={() => void start()}
                  className="rounded-lg bg-anixi-green px-4 py-2 text-sm font-semibold text-white hover:brightness-105 disabled:opacity-50"
                >
                  {starting ? 'Starting...' : 'Start form'}
                </button>
              </div>
            )}
          </section>

          <ResponseList title="Drafts" rows={drafts} onOpen={setOpen} empty="No drafts in progress." />
          <ResponseList title="Completed" rows={completed} onOpen={setOpen} empty="No completed forms yet." />
        </>
      )}
    </PageShell>
  );
};

const ResponseList: React.FC<{
  title: string;
  rows: FormResponse[];
  empty: string;
  onOpen: (r: FormResponse) => void;
}> = ({ title, rows, empty, onOpen }) => (
  <section className="mb-6">
    <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-[#65758b]">{title}</h3>
    {rows.length === 0 ? (
      <p className="rounded-xl border border-dashed border-[#d8dee5] p-4 text-sm text-[#65758b]">{empty}</p>
    ) : (
      <ul className="divide-y divide-[#eef1f5] rounded-xl border border-[#e1e7ef] bg-white">
        {rows.map((r) => (
          <li key={r.id}>
            <button
              type="button"
              onClick={() => onOpen(r)}
              className="flex w-full items-center justify-between gap-3 p-4 text-left hover:bg-[#f8fafc]"
            >
              <span className="flex min-w-0 items-center gap-3">
                <DocumentTextIcon className="h-5 w-5 shrink-0 text-[#4D6159]" />
                <span className="min-w-0">
                  <span className="block truncate font-medium text-[#0E2340]">{r.title}</span>
                  <span className="block text-xs text-[#65758b]">
                    {r.status === 'completed'
                      ? `Completed ${formatDateTime(r.completedAt)}${r.completedByName ? ` by ${r.completedByName}` : ''}`
                      : `Started ${formatDateTime(r.createdAt)}${r.createdByName ? ` by ${r.createdByName}` : ''}`}
                    {r.appointmentId ? ' · Linked to appointment' : ''}
                  </span>
                </span>
              </span>
              {r.status === 'completed' ? (
                <CheckCircleIcon className="h-5 w-5 shrink-0 text-emerald-600" />
              ) : (
                <PencilSquareIcon className="h-5 w-5 shrink-0 text-[#8FA0B6]" />
              )}
            </button>
          </li>
        ))}
      </ul>
    )}
  </section>
);

const FormResponseView: React.FC<{
  response: FormResponse;
  patientName: string;
  practiceName: string;
  onChanged: (r: FormResponse) => void;
}> = ({ response, patientName, practiceName, onChanged }) => {
  const [answers, setAnswers] = useState<AnswerState>(() => ({ ...response.answers }));
  const [numberText, setNumberText] = useState<Record<string, string>>(() => {
    const out: Record<string, string> = {};
    response.fields.forEach((f) => {
      const v = response.answers[f.id];
      if (f.type === 'number' && typeof v === 'number') out[f.id] = String(v);
    });
    return out;
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<'save' | 'complete' | null>(null);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const readOnly = response.status === 'completed';

  const setAnswer = (id: string, value: FormAnswerValue | undefined) => {
    setAnswers((a) => ({ ...a, [id]: value }));
    setErrors((e) => {
      if (!e[id]) return e;
      const { [id]: _removed, ...rest } = e;
      return rest;
    });
  };

  const save = async () => {
    const problems = validateAnswers(response.fields, answers, { requireComplete: false });
    setErrors(problems);
    if (Object.keys(problems).length) return;
    setBusy('save');
    setMessage(null);
    try {
      const next = await saveResponseDraft(response.id, normalizeAnswers(response.fields, answers));
      onChanged(next);
      setMessage({ kind: 'ok', text: 'Draft saved.' });
    } catch (e) {
      setMessage({ kind: 'error', text: e instanceof Error ? e.message : 'Could not save the draft.' });
    } finally {
      setBusy(null);
    }
  };

  const complete = async () => {
    const problems = validateAnswers(response.fields, answers, { requireComplete: true });
    setErrors(problems);
    setConfirming(false);
    if (Object.keys(problems).length) {
      setMessage({ kind: 'error', text: 'Please fix the highlighted fields before completing.' });
      return;
    }
    setBusy('complete');
    setMessage(null);
    try {
      const next = await completeResponse(response.id, normalizeAnswers(response.fields, answers));
      onChanged(next);
    } catch (e) {
      setMessage({ kind: 'error', text: e instanceof Error ? e.message : 'Could not complete the form.' });
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <PageHeader
        title={response.title}
        description={
          readOnly
            ? `Completed ${formatDateTime(response.completedAt)}${response.completedByName ? ` by ${response.completedByName}` : ''}. Completed forms cannot be changed.`
            : 'Draft. Save as you go, then complete when the form is final.'
        }
        actions={
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-lg border border-[#e1e7ef] bg-white px-3 py-2 text-sm font-medium text-[#344256] hover:border-anixi-green/40"
          >
            <PrinterIcon className="h-4 w-4" />
            Print
          </button>
        }
      />

      {message ? (
        <div
          className={`mb-4 rounded-lg border p-3 text-sm ${
            message.kind === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {message.text}
        </div>
      ) : null}

      <div className="rounded-[20px] border border-[#D8DEE5] bg-white p-5 shadow-sm sm:p-6">
        <div className="space-y-5">
          {response.fields.map((field) =>
            !isInputField(field) ? (
              <h3 key={field.id} className="border-b border-[#eef1f5] pb-1 pt-2 font-semibold text-[#0E2340]">
                {field.label}
              </h3>
            ) : (
              <div key={field.id}>
                <label
                  htmlFor={`ff-${field.id}`}
                  className="mb-1 block text-sm font-medium text-[#344256]"
                >
                  {field.label}
                  {field.required ? <span className="ml-0.5 text-red-600">*</span> : null}
                </label>
                {field.help ? <p className="mb-1.5 text-xs text-[#65758b]">{field.help}</p> : null}
                {readOnly ? (
                  <p className="whitespace-pre-wrap text-sm text-[#0E2340]">
                    {formatAnswer(field, response.answers[field.id])}
                  </p>
                ) : (
                  <FieldInput
                    field={field}
                    value={answers[field.id]}
                    numberText={numberText[field.id] ?? ''}
                    onNumberText={(raw) => {
                      setNumberText((t) => ({ ...t, [field.id]: raw }));
                      setAnswer(field.id, parseNumberInput(raw));
                    }}
                    onChange={(v) => setAnswer(field.id, v)}
                  />
                )}
                {errors[field.id] ? <p className="mt-1 text-xs text-red-600">{errors[field.id]}</p> : null}
              </div>
            ),
          )}
        </div>

        {!readOnly ? (
          <div className="mt-6 flex flex-wrap items-center justify-end gap-2 border-t border-[#eef1f5] pt-4">
            {confirming ? (
              <>
                <span className="mr-auto text-sm text-[#344256]">
                  Complete this form? It will be locked and cannot be edited.
                </span>
                <button
                  type="button"
                  onClick={() => setConfirming(false)}
                  className="rounded-lg px-3 py-2 text-sm font-medium text-[#65758b] hover:text-[#0E2340]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void complete()}
                  className="rounded-lg bg-anixi-green px-4 py-2 text-sm font-semibold text-white hover:brightness-105 disabled:opacity-60"
                >
                  {busy === 'complete' ? 'Completing...' : 'Yes, complete'}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void save()}
                  className="rounded-lg border border-[#e1e7ef] bg-white px-4 py-2 text-sm font-medium text-[#344256] hover:border-anixi-green/40 disabled:opacity-60"
                >
                  {busy === 'save' ? 'Saving...' : 'Save draft'}
                </button>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => setConfirming(true)}
                  className="rounded-lg bg-anixi-green px-4 py-2 text-sm font-semibold text-white hover:brightness-105 disabled:opacity-60"
                >
                  Complete form
                </button>
              </>
            )}
          </div>
        ) : null}
      </div>

      <PrintLayout
        response={response}
        answers={readOnly ? response.answers : normalizeAnswers(response.fields, answers)}
        patientName={patientName}
        practiceName={practiceName}
      />
    </>
  );
};

const FieldInput: React.FC<{
  field: FormField;
  value: FormAnswerValue | undefined;
  numberText: string;
  onNumberText: (raw: string) => void;
  onChange: (v: FormAnswerValue | undefined) => void;
}> = ({ field, value, numberText, onNumberText, onChange }) => {
  const id = `ff-${field.id}`;
  switch (field.type) {
    case 'text':
      return (
        <input
          id={id}
          className={inputClass}
          maxLength={2000}
          value={typeof value === 'string' ? value : ''}
          onChange={(e) => onChange(e.target.value)}
        />
      );
    case 'textarea':
      return (
        <textarea
          id={id}
          className={inputClass}
          rows={4}
          maxLength={20000}
          value={typeof value === 'string' ? value : ''}
          onChange={(e) => onChange(e.target.value)}
        />
      );
    case 'number':
      return (
        <input
          id={id}
          className={`${inputClass} max-w-xs`}
          inputMode="decimal"
          value={numberText}
          onChange={(e) => onNumberText(e.target.value)}
        />
      );
    case 'date':
      return (
        <input
          id={id}
          type="date"
          className={`${inputClass} max-w-xs`}
          value={typeof value === 'string' ? value : ''}
          onChange={(e) => onChange(e.target.value || undefined)}
        />
      );
    case 'checkbox':
      return (
        <label className="inline-flex items-center gap-2 text-sm text-[#344256]">
          <input id={id} type="checkbox" checked={value === true} onChange={(e) => onChange(e.target.checked)} />
          Yes
        </label>
      );
    case 'yes_no':
      return (
        <div className="flex gap-4" role="radiogroup" aria-label={field.label}>
          {(['yes', 'no'] as const).map((opt) => (
            <label key={opt} className="inline-flex items-center gap-2 text-sm text-[#344256]">
              <input
                type="radio"
                name={id}
                checked={value === opt}
                onChange={() => onChange(opt)}
              />
              {opt === 'yes' ? 'Yes' : 'No'}
            </label>
          ))}
          {value === 'yes' || value === 'no' ? (
            <button type="button" className="text-xs text-[#65758b] underline" onClick={() => onChange(undefined)}>
              Clear
            </button>
          ) : null}
        </div>
      );
    case 'select':
      return (
        <select
          id={id}
          className={`${inputClass} max-w-md`}
          value={typeof value === 'string' ? value : ''}
          onChange={(e) => onChange(e.target.value || undefined)}
        >
          <option value="">Choose an option</option>
          {(field.options ?? []).map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      );
    case 'multiselect': {
      const selected = Array.isArray(value) ? value : [];
      return (
        <div className="flex flex-col gap-1.5">
          {(field.options ?? []).map((o) => (
            <label key={o} className="inline-flex items-center gap-2 text-sm text-[#344256]">
              <input
                type="checkbox"
                checked={selected.includes(o)}
                onChange={(e) =>
                  onChange(e.target.checked ? [...selected, o] : selected.filter((s) => s !== o))
                }
              />
              {o}
            </label>
          ))}
        </div>
      );
    }
    default:
      return null;
  }
};

const PrintLayout: React.FC<{
  response: FormResponse;
  answers: Record<string, FormAnswerValue>;
  patientName: string;
  practiceName: string;
}> = ({ response, answers, patientName, practiceName }) => (
  <div id={PRINT_ROOT_ID} className="hidden print:block" style={{ color: '#000', fontSize: 12 }}>
    {practiceName ? <p style={{ fontSize: 11, marginBottom: 4 }}>{practiceName}</p> : null}
    <h1 style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>{response.title}</h1>
    <table style={{ marginBottom: 16, fontSize: 11 }}>
      <tbody>
        {patientName ? (
          <tr>
            <td style={{ paddingRight: 12 }}>Patient</td>
            <td>{patientName}</td>
          </tr>
        ) : null}
        <tr>
          <td style={{ paddingRight: 12 }}>Status</td>
          <td>{response.status === 'completed' ? 'Completed' : 'Draft, not final'}</td>
        </tr>
        {response.completedAt ? (
          <tr>
            <td style={{ paddingRight: 12 }}>Completed</td>
            <td>
              {formatDateTime(response.completedAt)}
              {response.completedByName ? ` by ${response.completedByName}` : ''}
            </td>
          </tr>
        ) : null}
        <tr>
          <td style={{ paddingRight: 12 }}>Form version</td>
          <td>{response.templateVersion}</td>
        </tr>
      </tbody>
    </table>
    {response.fields.map((field) =>
      !isInputField(field) ? (
        <h2
          key={field.id}
          style={{ fontSize: 14, fontWeight: 700, borderBottom: '1px solid #999', margin: '14px 0 6px' }}
        >
          {field.label}
        </h2>
      ) : (
        <div key={field.id} style={{ marginBottom: 8, breakInside: 'avoid' }}>
          <div style={{ fontWeight: 600 }}>{field.label}</div>
          <div style={{ whiteSpace: 'pre-wrap' }}>{formatAnswer(field, answers[field.id])}</div>
        </div>
      ),
    )}
  </div>
);

export default PatientFormsPage;

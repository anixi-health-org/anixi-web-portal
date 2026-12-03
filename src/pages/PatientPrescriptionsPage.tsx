import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowDownTrayIcon,
  ArrowLeftIcon,
  DocumentTextIcon,
  PlusIcon,
  PrinterIcon,
  TrashIcon,
} from '@heroicons/react/24/outline';
import clsx from 'clsx';
import { useAuth } from '../hooks/useAuth';
import { getPatientForDoctorView } from '../services/patientManagementService';
import {
  cancelPrescription,
  createPrescriptionDraft,
  issuePrescription,
  listPatientPrescriptions,
  updatePrescriptionDraft,
  type PrescriptionDraftInput,
  type PrescriptionStatus,
  type StandalonePrescription,
} from '../services/prescriptionService';
import {
  downloadStandalonePrescriptionPdf,
  printStandalonePrescriptionPdf,
} from '../services/standalonePrescriptionPdfService';
import {
  addPrescriptionItem,
  emptyPrescriptionItem,
  formatPrescriptionItemLine,
  normalizePrescriptionItems,
  parseCodeList,
  removePrescriptionItem,
  summarizePrescriptionItems,
  updatePrescriptionItem,
  validatePrescriptionDraft,
  type PrescriptionItem,
  type PrescriptionItemField,
} from '../lib/prescriptionItems';
import { formatName } from '../utils/dataFormatter';
import { AskAyahPageButton } from '../components/ayah/AskAyahPageButton';
import type { Doctor, Patient } from '../types';

type EditorState = {
  id: string | null;
  items: PrescriptionItem[];
  notes: string;
  icd10: string;
  nappi: string;
};

const ITEM_COLUMNS: { key: PrescriptionItemField; label: string; placeholder: string; wide?: boolean }[] = [
  { key: 'name', label: 'Medicine', placeholder: 'Medicine name', wide: true },
  { key: 'strength', label: 'Strength', placeholder: 'e.g. 5 mg' },
  { key: 'dose', label: 'Dose', placeholder: 'e.g. 1 tablet' },
  { key: 'frequency', label: 'Frequency', placeholder: 'e.g. once daily' },
  { key: 'duration', label: 'Duration', placeholder: 'e.g. 30 days' },
  { key: 'quantity', label: 'Quantity', placeholder: 'e.g. 30' },
  { key: 'repeats', label: 'Repeats', placeholder: 'e.g. 5' },
];

const STATUS_STYLES: Record<PrescriptionStatus, string> = {
  draft: 'bg-amber-50 text-amber-800 border-amber-200',
  issued: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  cancelled: 'bg-slate-100 text-slate-600 border-slate-200',
};

const STATUS_LABELS: Record<PrescriptionStatus, string> = {
  draft: 'Draft',
  issued: 'Issued',
  cancelled: 'Cancelled',
};

const inputClass =
  'w-full rounded-lg border border-[#e1e7ef] bg-white px-3 py-2 text-sm text-[#0E2340] shadow-sm placeholder:text-[#8FA0B6] focus:border-anixi-green focus:outline-none focus:ring-1 focus:ring-anixi-green';
const secondaryButton =
  'inline-flex h-9 items-center gap-2 rounded-lg border border-[#e1e7ef] bg-white px-3.5 text-sm font-medium text-[#344256] shadow-sm transition hover:border-[#c5cdd8] hover:text-[#0E2340] disabled:cursor-not-allowed disabled:opacity-50';
const primaryButton =
  'inline-flex h-9 items-center gap-2 rounded-lg bg-anixi-green px-3.5 text-sm font-semibold text-white shadow-sm transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50';

function newEditor(): EditorState {
  return { id: null, items: [emptyPrescriptionItem()], notes: '', icd10: '', nappi: '' };
}

function editorFrom(rx: StandalonePrescription): EditorState {
  return {
    id: rx.id,
    items: rx.items.length ? rx.items : [emptyPrescriptionItem()],
    notes: rx.notes,
    icd10: rx.icd10Codes.join(', '),
    nappi: rx.nappiCodes.join(', '),
  };
}

function editorPayload(editor: EditorState): PrescriptionDraftInput {
  return {
    items: normalizePrescriptionItems(editor.items),
    notes: editor.notes.trim(),
    icd10Codes: parseCodeList(editor.icd10),
    nappiCodes: parseCodeList(editor.nappi),
  };
}

function formatDate(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('en-ZA', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Africa/Johannesburg',
  });
}

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

export const PatientPrescriptionsPage: React.FC = () => {
  const navigate = useNavigate();
  const { patientId } = useParams<{ patientId: string }>();
  const { user, practiceSession } = useAuth();
  const canPrescribe = user?.role === 'doctor';

  const [patient, setPatient] = useState<Patient | null>(null);
  const [prescriptions, setPrescriptions] = useState<StandalonePrescription[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmIssueId, setConfirmIssueId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<{ id: string; reason: string } | null>(null);

  const loadPrescriptions = useCallback(async (id: string) => {
    const rows = await listPatientPrescriptions(id);
    setPrescriptions(rows);
  }, []);

  useEffect(() => {
    if (!user?.id || !patientId) return;
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const found = await getPatientForDoctorView(user.id, patientId);
        if (cancelled) return;
        if (!found) {
          setLoadError('Patient not found or you do not have access to this record.');
          return;
        }
        setPatient(found);
        const rows = await listPatientPrescriptions(found.id);
        if (!cancelled) setPrescriptions(rows);
      } catch (err) {
        if (!cancelled) setLoadError(errorMessage(err, 'Failed to load prescriptions.'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [user?.id, patientId]);

  const patientName = formatName(patient?.displayName) || patient?.email || 'Patient';

  const replaceRow = (row: StandalonePrescription) => {
    setPrescriptions((prev) => {
      const exists = prev.some((p) => p.id === row.id);
      return exists ? prev.map((p) => (p.id === row.id ? row : p)) : [row, ...prev];
    });
  };

  const saveEditor = async (): Promise<StandalonePrescription | null> => {
    if (!editor || !patient) return null;
    const check = validatePrescriptionDraft(editor.items, editor.icd10, editor.nappi, false);
    if (!check.ok) {
      setNotice({ type: 'error', text: check.message });
      return null;
    }
    const payload = editorPayload(editor);
    const saved = editor.id
      ? await updatePrescriptionDraft(editor.id, payload)
      : await createPrescriptionDraft(patient.id, payload);
    replaceRow(saved);
    setEditor(editorFrom(saved));
    return saved;
  };

  const handleSaveDraft = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const saved = await saveEditor();
      if (saved) setNotice({ type: 'success', text: 'Draft saved.' });
    } catch (err) {
      setNotice({ type: 'error', text: errorMessage(err, 'Could not save the draft.') });
    } finally {
      setBusy(false);
    }
  };

  const handleIssueFromEditor = async () => {
    if (!editor) return;
    const check = validatePrescriptionDraft(editor.items, editor.icd10, editor.nappi, true);
    if (!check.ok) {
      setNotice({ type: 'error', text: check.message });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const saved = await saveEditor();
      if (!saved) return;
      const issued = await issuePrescription(saved.id);
      replaceRow(issued);
      setEditor(null);
      setConfirmIssueId(null);
      setNotice({ type: 'success', text: 'Prescription issued. It can now be printed or downloaded.' });
    } catch (err) {
      setNotice({ type: 'error', text: errorMessage(err, 'Could not issue the prescription.') });
    } finally {
      setBusy(false);
    }
  };

  const handleIssueExisting = async (id: string) => {
    setBusy(true);
    setNotice(null);
    try {
      const issued = await issuePrescription(id);
      replaceRow(issued);
      setConfirmIssueId(null);
      if (editor?.id === id) setEditor(null);
      setNotice({ type: 'success', text: 'Prescription issued. It can now be printed or downloaded.' });
    } catch (err) {
      setNotice({ type: 'error', text: errorMessage(err, 'Could not issue the prescription.') });
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async () => {
    if (!cancelTarget) return;
    const reason = cancelTarget.reason.trim();
    if (!reason) {
      setNotice({ type: 'error', text: 'Give a reason to cancel this prescription.' });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const row = await cancelPrescription(cancelTarget.id, reason);
      replaceRow(row);
      setCancelTarget(null);
      if (editor?.id === row.id) setEditor(null);
      setNotice({ type: 'success', text: 'Prescription cancelled.' });
    } catch (err) {
      setNotice({ type: 'error', text: errorMessage(err, 'Could not cancel the prescription.') });
    } finally {
      setBusy(false);
    }
  };

  const pdfParams = (rx: StandalonePrescription) => ({
    prescription: rx,
    currentDoctor: user?.role === 'doctor' ? (user as Doctor) : null,
    practice: practiceSession?.practice,
    patientName,
    medicalAidName: patient?.medicalAid?.provider || undefined,
    medicalAidNumber: patient?.medicalAid?.memberNumber || undefined,
  });

  const handlePdf = async (rx: StandalonePrescription, mode: 'download' | 'print') => {
    setNotice(null);
    try {
      if (mode === 'download') await downloadStandalonePrescriptionPdf(pdfParams(rx));
      else await printStandalonePrescriptionPdf(pdfParams(rx));
    } catch (err) {
      setNotice({ type: 'error', text: errorMessage(err, 'Could not build the prescription PDF.') });
    }
  };

  const handleRefresh = async () => {
    if (!patient) return;
    try {
      await loadPrescriptions(patient.id);
    } catch (err) {
      setNotice({ type: 'error', text: errorMessage(err, 'Failed to refresh prescriptions.') });
    }
  };

  const backToProfile = () => navigate(patientId ? `/patient-profile/${patientId}` : '/patients');

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f5f7fa] px-4 py-6 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-5xl animate-pulse space-y-4">
          <div className="h-8 w-48 rounded bg-slate-200" />
          <div className="h-32 rounded-xl bg-white" />
          <div className="h-32 rounded-xl bg-white" />
        </div>
      </div>
    );
  }

  if (loadError || !patient) {
    return (
      <div className="min-h-screen bg-[#f5f7fa] px-4 py-6 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-5xl">
          <button type="button" onClick={backToProfile} className={secondaryButton}>
            <ArrowLeftIcon className="h-4 w-4" /> Back
          </button>
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {loadError || 'Patient not found'}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f5f7fa] px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl">
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={backToProfile}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#e1e7ef] bg-white text-[#65758b] shadow-sm transition hover:border-[#c5cdd8] hover:text-[#0E2340]"
              aria-label="Back to patient details"
            >
              <ArrowLeftIcon className="h-4 w-4" />
            </button>
            <div>
              <h1 className="text-[22px] font-bold tracking-tight text-[#0E2340]">Prescriptions</h1>
              <p className="mt-0.5 text-[13px] text-[#65758b]">
                {patientName}. Scripts are kept separate from consultation notes.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
          <AskAyahPageButton
            prompt="Draft a prescription from the current record only. Label it as an AI-generated draft. Do not issue or send it."
            context={{ patientId: patient.id, patientName }}
            label="Ask Ayah to draft"
          />
          {canPrescribe && !editor ? (
            <button
              type="button"
              className={primaryButton}
              onClick={() => {
                setNotice(null);
                setEditor(newEditor());
              }}
            >
              <PlusIcon className="h-4 w-4" /> New prescription
            </button>
          ) : null}
          </div>
        </div>

        {notice ? (
          <div
            role="status"
            className={clsx(
              'mb-4 rounded-lg border px-4 py-3 text-sm',
              notice.type === 'error'
                ? 'border-red-200 bg-red-50 text-red-700'
                : 'border-emerald-200 bg-emerald-50 text-emerald-800',
            )}
          >
            {notice.text}
          </div>
        ) : null}

        {editor ? (
          <section className="mb-6 rounded-xl border border-[#e1e7ef] bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-[#0E2340]">
                {editor.id ? 'Edit draft prescription' : 'New prescription'}
              </h2>
              <span className="text-xs text-[#65758b]">Drafts can be edited. Issued scripts are locked.</span>
            </div>

            <div className="space-y-4">
              {editor.items.map((item, index) => (
                <div key={index} className="rounded-lg border border-[#e1e7ef] bg-[#f8fafc] p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#8FA0B6]">
                      Medicine {index + 1}
                    </p>
                    {editor.items.length > 1 ? (
                      <button
                        type="button"
                        onClick={() => setEditor({ ...editor, items: removePrescriptionItem(editor.items, index) })}
                        className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:text-red-700"
                        aria-label={`Remove medicine ${index + 1}`}
                      >
                        <TrashIcon className="h-4 w-4" /> Remove
                      </button>
                    ) : null}
                  </div>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {ITEM_COLUMNS.map((col) => (
                      <label key={col.key} className={clsx('block', col.wide && 'col-span-2')}>
                        <span className="mb-1 block text-xs font-medium text-[#344256]">{col.label}</span>
                        <input
                          type="text"
                          className={inputClass}
                          value={item[col.key]}
                          placeholder={col.placeholder}
                          maxLength={255}
                          onChange={(e) =>
                            setEditor({
                              ...editor,
                              items: updatePrescriptionItem(editor.items, index, col.key, e.target.value),
                            })
                          }
                        />
                      </label>
                    ))}
                    <label className="col-span-2 block sm:col-span-4">
                      <span className="mb-1 block text-xs font-medium text-[#344256]">Instructions</span>
                      <input
                        type="text"
                        className={inputClass}
                        value={item.instructions}
                        placeholder="e.g. Take with food"
                        maxLength={1000}
                        onChange={(e) =>
                          setEditor({
                            ...editor,
                            items: updatePrescriptionItem(editor.items, index, 'instructions', e.target.value),
                          })
                        }
                      />
                    </label>
                  </div>
                </div>
              ))}

              <button
                type="button"
                className={secondaryButton}
                onClick={() => setEditor({ ...editor, items: addPrescriptionItem(editor.items) })}
              >
                <PlusIcon className="h-4 w-4" /> Add medicine
              </button>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-[#344256]">ICD-10 codes</span>
                  <input
                    type="text"
                    className={inputClass}
                    value={editor.icd10}
                    placeholder="e.g. I10, E11.9"
                    onChange={(e) => setEditor({ ...editor, icd10: e.target.value })}
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-[#344256]">NAPPI codes</span>
                  <input
                    type="text"
                    className={inputClass}
                    value={editor.nappi}
                    placeholder="e.g. 7001234-001"
                    onChange={(e) => setEditor({ ...editor, nappi: e.target.value })}
                  />
                </label>
              </div>

              <label className="block">
                <span className="mb-1 block text-xs font-medium text-[#344256]">Notes for the pharmacist</span>
                <textarea
                  className={clsx(inputClass, 'min-h-[80px]')}
                  value={editor.notes}
                  maxLength={4000}
                  onChange={(e) => setEditor({ ...editor, notes: e.target.value })}
                />
              </label>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-[#e1e7ef] pt-4">
              <button
                type="button"
                className={secondaryButton}
                disabled={busy}
                onClick={() => {
                  setEditor(null);
                  setConfirmIssueId(null);
                }}
              >
                Close
              </button>
              <button type="button" className={secondaryButton} disabled={busy} onClick={handleSaveDraft}>
                Save draft
              </button>
              {confirmIssueId === (editor.id ?? 'new') ? (
                <>
                  <span className="text-xs text-[#65758b]">Issued scripts cannot be edited. Issue now?</span>
                  <button type="button" className={secondaryButton} disabled={busy} onClick={() => setConfirmIssueId(null)}>
                    Not yet
                  </button>
                  <button type="button" className={primaryButton} disabled={busy} onClick={handleIssueFromEditor}>
                    Confirm and issue
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className={primaryButton}
                  disabled={busy}
                  onClick={() => setConfirmIssueId(editor.id ?? 'new')}
                >
                  Issue prescription
                </button>
              )}
            </div>
          </section>
        ) : null}

        <section className="rounded-xl border border-[#e1e7ef] bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-[#e1e7ef] px-5 py-4">
            <div className="flex items-center gap-2">
              <DocumentTextIcon className="h-5 w-5 text-anixi-green" />
              <h2 className="font-heading text-lg font-semibold text-gray-900">Prescription history</h2>
            </div>
            <button type="button" className="text-sm font-medium text-[#65758b] hover:text-[#0E2340]" onClick={handleRefresh}>
              Refresh
            </button>
          </div>

          {prescriptions.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-[#65758b]">
              No prescriptions for this patient yet.
            </p>
          ) : (
            <ul className="divide-y divide-[#e1e7ef]">
              {prescriptions.map((rx) => {
                const isMine = rx.prescriberId === user?.id;
                const when = rx.status === 'issued' ? rx.issuedAt : rx.status === 'cancelled' ? rx.cancelledAt : rx.createdAt;
                return (
                  <li key={rx.id} className="px-5 py-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={clsx(
                              'inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
                              STATUS_STYLES[rx.status],
                            )}
                          >
                            {STATUS_LABELS[rx.status]}
                          </span>
                          <span className="text-xs text-[#65758b]">{formatDate(when)}</span>
                          {rx.prescriberName ? (
                            <span className="text-xs text-[#65758b]">by {rx.prescriberName}</span>
                          ) : null}
                        </div>
                        <p className="mt-1.5 font-semibold text-[#0E2340]">{summarizePrescriptionItems(rx.items)}</p>
                        <ul className="mt-1 space-y-0.5 text-[13px] text-[#344256]">
                          {rx.items.map((item, i) => (
                            <li key={i}>{formatPrescriptionItemLine(item)}</li>
                          ))}
                        </ul>
                        {rx.icd10Codes.length || rx.nappiCodes.length ? (
                          <p className="mt-1 text-xs text-[#65758b]">
                            {[
                              rx.icd10Codes.length ? `ICD-10: ${rx.icd10Codes.join(', ')}` : '',
                              rx.nappiCodes.length ? `NAPPI: ${rx.nappiCodes.join(', ')}` : '',
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        ) : null}
                        {rx.status === 'cancelled' && rx.cancelledReason ? (
                          <p className="mt-1 text-xs text-slate-600">Reason: {rx.cancelledReason}</p>
                        ) : null}
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        {rx.status === 'draft' && canPrescribe && isMine ? (
                          <>
                            <button
                              type="button"
                              className={secondaryButton}
                              disabled={busy}
                              onClick={() => {
                                setNotice(null);
                                setConfirmIssueId(null);
                                setEditor(editorFrom(rx));
                              }}
                            >
                              Edit
                            </button>
                            {confirmIssueId === rx.id && editor?.id !== rx.id ? (
                              <button
                                type="button"
                                className={primaryButton}
                                disabled={busy}
                                onClick={() => handleIssueExisting(rx.id)}
                              >
                                Confirm issue
                              </button>
                            ) : (
                              <button
                                type="button"
                                className={primaryButton}
                                disabled={busy || rx.items.length === 0}
                                onClick={() => setConfirmIssueId(rx.id)}
                              >
                                Issue
                              </button>
                            )}
                          </>
                        ) : null}
                        {rx.status === 'issued' ? (
                          <>
                            <button type="button" className={secondaryButton} onClick={() => handlePdf(rx, 'print')}>
                              <PrinterIcon className="h-4 w-4" /> Print
                            </button>
                            <button type="button" className={secondaryButton} onClick={() => handlePdf(rx, 'download')}>
                              <ArrowDownTrayIcon className="h-4 w-4" /> PDF
                            </button>
                          </>
                        ) : null}
                        {rx.status !== 'cancelled' && canPrescribe && cancelTarget?.id !== rx.id ? (
                          <button
                            type="button"
                            className="inline-flex h-9 items-center rounded-lg px-3 text-sm font-medium text-red-600 hover:bg-red-50"
                            disabled={busy}
                            onClick={() => setCancelTarget({ id: rx.id, reason: '' })}
                          >
                            Cancel script
                          </button>
                        ) : null}
                      </div>
                    </div>

                    {cancelTarget?.id === rx.id ? (
                      <div className="mt-3 flex flex-col gap-2 rounded-lg border border-red-200 bg-red-50/50 p-3 sm:flex-row sm:items-center">
                        <input
                          type="text"
                          className={inputClass}
                          placeholder="Reason for cancelling (required)"
                          value={cancelTarget.reason}
                          maxLength={1000}
                          onChange={(e) => setCancelTarget({ id: rx.id, reason: e.target.value })}
                        />
                        <div className="flex shrink-0 gap-2">
                          <button type="button" className={secondaryButton} disabled={busy} onClick={() => setCancelTarget(null)}>
                            Keep
                          </button>
                          <button
                            type="button"
                            className="inline-flex h-9 items-center rounded-lg bg-red-600 px-3.5 text-sm font-semibold text-white shadow-sm hover:bg-red-700 disabled:opacity-50"
                            disabled={busy || !cancelTarget.reason.trim()}
                            onClick={handleCancel}
                          >
                            Cancel prescription
                          </button>
                        </div>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
};

export default PatientPrescriptionsPage;

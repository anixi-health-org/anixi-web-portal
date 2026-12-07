import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  FileText,
  Plus,
  Printer,
  Send,
} from 'lucide-react';
import {
  CreateClinicInvoiceModal,
  type CreateInvoiceDraft,
} from '../components/invoices/CreateClinicInvoiceModal';
import { useAuth } from '../hooks/useAuth';
import { useClinicInheritedDoctor } from '../hooks/useClinicInheritedDoctor';
import { useDoctorCurrency } from '../hooks/useDoctorCurrency';
import {
  createManualInvoice,
  createPracticeInvoice,
  getInvoicesByDoctor,
  updateInvoiceStatus,
  resendInvoice,
} from '../services/invoiceService';
import { getDoctorPatients } from '../services/patientManagementService';
import { listPracticeClinicians } from '../services/practiceSettingsService';
import type { PracticeMember } from '../types';
import {
  buildClinicInvoicePdfContext,
  generateInvoicePDF,
  buildInvoiceLetterhead,
} from '../services/invoicePdfService';
import { Invoice, InvoiceStatus } from '../types';
import { isManagedOrgType } from '../lib/doctorAccess';
import { Toast, InvoicePageSkeleton } from '../components/ui';
import { LetterheadSetupBanner } from '../components/invoices/LetterheadSetupBanner';
import { userFacingLoadError } from '../services/djangoApiService';
import { resolveDocumentLetterhead } from '../services/letterheadService';

interface Summary {
  issued: number;
  outstanding: number;
  paid: number;
  total: number;
}

const STATUS_STYLES: Record<InvoiceStatus, string> = {
  issued: 'bg-blue-50 text-blue-700 border-blue-100',
  outstanding: 'bg-amber-50 text-amber-800 border-amber-100',
  paid: 'bg-emerald-50 text-emerald-700 border-emerald-100',
};

const StatusIcon: React.FC<{ status: InvoiceStatus }> = ({ status }) => {
  const cls = 'h-4 w-4 shrink-0';
  switch (status) {
    case 'issued':
      return <Send className={cls} />;
    case 'outstanding':
      return <Clock className={cls} />;
    case 'paid':
      return <CheckCircle2 className={cls} />;
    default:
      return <FileText className={cls} />;
  }
};

function recalculateSummary(list: Invoice[]): Summary {
  return {
    issued: list.filter((i) => i.status === 'issued').reduce((sum, i) => sum + i.totalAmount, 0),
    outstanding: list
      .filter((i) => i.status === 'outstanding')
      .reduce((sum, i) => sum + i.totalAmount, 0),
    paid: list.filter((i) => i.status === 'paid').reduce((sum, i) => sum + i.totalAmount, 0),
    total: list.reduce((sum, i) => sum + i.totalAmount, 0),
  };
}

const SUMMARY_CARDS = [
  {
    key: 'issued' as const,
    label: 'Total Issued',
    color: 'text-blue-600',
    bg: 'bg-blue-50',
    dot: 'bg-blue-500',
  },
  {
    key: 'outstanding' as const,
    label: 'Outstanding',
    color: 'text-amber-600',
    bg: 'bg-amber-50',
    dot: 'bg-amber-500',
  },
  {
    key: 'paid' as const,
    label: 'Paid',
    color: 'text-emerald-600',
    bg: 'bg-emerald-50',
    dot: 'bg-emerald-500',
  },
  {
    key: 'total' as const,
    label: 'Total',
    color: 'text-[#0E2340]',
    bg: 'bg-[#0E2340]',
    dot: 'bg-[#0E2340]',
  },
];

export const InvoicesTab: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { doctor, practice } = useClinicInheritedDoctor();
  const { formatAmount } = useDoctorCurrency();
  const practiceId = practice?.id;
  const managedPractice = isManagedOrgType(practice?.orgType) && Boolean(practiceId);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [summary, setSummary] = useState<Summary>({
    issued: 0,
    outstanding: 0,
    paid: 0,
    total: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<InvoiceStatus | 'all'>('all');
  const [toast, setToast] = useState<{
    visible: boolean;
    message: string;
    type: 'success' | 'error';
  }>({
    visible: false,
    message: '',
    type: 'success',
  });
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [clinicians, setClinicians] = useState<PracticeMember[]>([]);
  const [assignedPatients, setAssignedPatients] = useState<Array<{ id: string; label: string }>>([]);

  const loadData = useCallback(async () => {
    if (!doctor?.id) {
      setIsLoading(false);
      return;
    }

    try {
      setIsLoading(true);
      setError(null);
      const allInvoices = await getInvoicesByDoctor(doctor.id);
      setInvoices(allInvoices);
      setSummary(recalculateSummary(allInvoices));
    } catch (err) {
      const message = userFacingLoadError(err, 'Could not load invoices');
      setError(message);
    } finally {
      setIsLoading(false);
    }
  }, [doctor?.id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!managedPractice || !practiceId) {
      setClinicians([]);
      return;
    }
    void listPracticeClinicians(practiceId)
      .then(setClinicians)
      .catch(() => setClinicians([]));
  }, [managedPractice, practiceId]);

  useEffect(() => {
    if (managedPractice || !doctor?.id) {
      setAssignedPatients([]);
      return;
    }
    void getDoctorPatients(doctor.id)
      .then((patients) =>
        setAssignedPatients(
          patients.map((patient) => ({
            id: patient.id,
            label: patient.displayName || patient.email || 'Patient',
          })),
        ),
      )
      .catch(() => setAssignedPatients([]));
  }, [managedPractice, doctor?.id]);

  const assignedPatientOptions = useMemo(
    () => (managedPractice ? undefined : assignedPatients),
    [assignedPatients, managedPractice],
  );

  const defaultDoctorId = doctor?.id ?? user?.id ?? '';

  const handleCreateInvoice = async (draft: CreateInvoiceDraft) => {
    setCreating(true);
    try {
      const payload = {
        patientId: draft.patientId,
        doctorId: draft.doctorId,
        description: draft.description,
        amount: draft.amount,
        quantity: draft.quantity,
        currency: draft.currency,
        icd10Code: draft.icd10Code,
        notes: draft.notes,
        bankDetailsNote: draft.bankDetailsNote,
        dueInDays: draft.dueInDays,
        doctor,
        practice,
      };
      const created = managedPractice
        ? await createPracticeInvoice({
            ...payload,
            practiceId: practiceId!,
            bhfPracticeNumber: practice?.bhfPracticeNumber,
          })
        : await createManualInvoice(payload);
      setCreateOpen(false);
      setToast({ visible: true, message: 'Invoice created', type: 'success' });
      await loadData();
      navigate(`/invoices/${created.id}`);
    } catch (err) {
      setToast({
        visible: true,
        message: err instanceof Error ? err.message : 'Could not create invoice',
        type: 'error',
      });
    } finally {
      setCreating(false);
    }
  };

  useEffect(() => {
    if (!toast.visible) return;
    const timer = setTimeout(() => {
      setToast({ visible: false, message: '', type: 'success' });
    }, 3000);
    return () => clearTimeout(timer);
  }, [toast.visible]);

  const handleMarkAsPaid = async (invoiceId: string) => {
    setUpdatingId(invoiceId);
    try {
      await updateInvoiceStatus(invoiceId, 'paid');
      setInvoices((prev) => {
        const next = prev.map((inv) =>
          inv.id === invoiceId ? { ...inv, status: 'paid' as InvoiceStatus } : inv
        );
        setSummary(recalculateSummary(next));
        return next;
      });
      setToast({ visible: true, message: 'Invoice marked as paid', type: 'success' });
    } catch {
      setToast({ visible: true, message: 'Failed to update invoice', type: 'error' });
    } finally {
      setUpdatingId(null);
    }
  };

  const handleMarkAsOutstanding = async (invoiceId: string) => {
    setUpdatingId(invoiceId);
    try {
      await updateInvoiceStatus(invoiceId, 'outstanding');
      setInvoices((prev) => {
        const next = prev.map((inv) =>
          inv.id === invoiceId ? { ...inv, status: 'outstanding' as InvoiceStatus } : inv
        );
        setSummary(recalculateSummary(next));
        return next;
      });
      setToast({ visible: true, message: 'Invoice marked as outstanding', type: 'success' });
    } catch {
      setToast({ visible: true, message: 'Failed to update invoice', type: 'error' });
    } finally {
      setUpdatingId(null);
    }
  };

  const handleResendInvoice = async (invoiceId: string) => {
    setUpdatingId(invoiceId);
    try {
      await resendInvoice(invoiceId);
      setToast({ visible: true, message: 'Marked as resent', type: 'success' });
    } catch {
      setToast({ visible: true, message: 'Failed to resend invoice', type: 'error' });
    } finally {
      setUpdatingId(null);
    }
  };

  const handleDownloadPDF = async (invoice: Invoice) => {
    setUpdatingId(invoice.id);
    try {
      const managed = isManagedOrgType(practice?.orgType);
      const { letterhead, logoDataUrl } = await resolveDocumentLetterhead({
        doctorId: invoice.doctorId,
        practiceId: managed ? practice?.id : undefined,
        treatingClinicianName: invoice.doctorName,
        fallback: buildInvoiceLetterhead({
          doctor,
          practice,
          treatingClinicianName: invoice.doctorName,
        }),
      });
      const pdfContext = managed
        ? await buildClinicInvoicePdfContext(practice, invoice.patientId)
        : {};
      await generateInvoicePDF(invoice, { ...letterhead, logoDataUrl }, pdfContext);
    } catch {
      setToast({ visible: true, message: 'Failed to generate PDF', type: 'error' });
    } finally {
      setUpdatingId(null);
    }
  };

  const filteredInvoices =
    filter === 'all' ? invoices : invoices.filter((inv) => inv.status === filter);

  if (isLoading) {
    return <InvoicePageSkeleton />;
  }

  return (
    <>
      {toast.visible && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast({ visible: false, message: '', type: 'success' })}
        />
      )}

      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <p className="max-w-2xl text-[13px] leading-relaxed text-[#65758b]">
          {isManagedOrgType(practice?.orgType)
            ? 'Clinic invoices use organisation letterhead. Hospital and clinic billing is managed by the practice, not by individual employed doctors.'
            : 'Private practice invoices use your own letterhead, BHF number, and banking details.'}
        </p>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          disabled={!doctor?.id || (!managedPractice && assignedPatients.length === 0)}
          className="btn-primary h-10 shrink-0 px-4 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus className="h-4 w-4" aria-hidden />
          Create invoice
        </button>
      </div>

      {error && (
        <div className="mb-5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
          {error}
        </div>
      )}

      <LetterheadSetupBanner doctor={doctor} practice={practice} className="mb-5" />

      {/* Summary cards */}
      <div className="mb-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
        {SUMMARY_CARDS.map(({ key, label, dot }) => (
          <div
            key={key}
            className={`relative overflow-hidden rounded-xl border border-[#e1e7ef] px-5 py-4 shadow-sm ${
              key === 'total' ? 'bg-[#0E2340]' : 'bg-white'
            }`}
          >
            <p className={`text-[11px] font-semibold uppercase tracking-wider ${
              key === 'total' ? 'text-white/60' : 'text-[#8FA0B6]'
            }`}>
              {label}
            </p>
            <p className={`mt-2 text-[22px] font-bold tabular-nums ${
              key === 'total' ? 'text-white' : 'text-[#0E2340]'
            }`}>
              {formatAmount(summary[key])}
            </p>
            <span className={`absolute right-4 top-4 inline-block h-2 w-2 rounded-full ${
              key === 'total' ? 'bg-white/30' : dot
            }`} />
          </div>
        ))}
      </div>

      {/* Invoice list */}
      <div className="overflow-hidden rounded-xl border border-[#e1e7ef] bg-white shadow-sm">
        <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <h2 className="text-[15px] font-semibold text-[#0E2340]">All invoices</h2>
            <span className="rounded-md bg-[#f0f4f8] px-2 py-0.5 text-xs font-semibold tabular-nums text-[#65758b]">
              {filteredInvoices.length}
            </span>
          </div>
          <div className="flex gap-1 rounded-lg bg-[#f0f4f8] p-1">
            {(['all', 'issued', 'outstanding', 'paid'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setFilter(status)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-all ${
                  filter === status
                    ? 'bg-white text-[#0E2340] shadow-sm'
                    : 'text-[#65758b] hover:text-[#344256]'
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        <div className="border-t border-[#e1e7ef]">
          {filteredInvoices.length === 0 ? (
            <div className="px-6 py-20 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#f0f4f8]">
                <FileText className="h-7 w-7 text-[#8FA0B6]" />
              </div>
              <p className="mt-4 text-[15px] font-semibold text-[#0E2340]">No invoices yet</p>
              <p className="mx-auto mt-1.5 max-w-xs text-[13px] leading-relaxed text-[#65758b]">
                Open an appointment, choose Manage appointment, then Invoice. Track Issued,
                Outstanding, and Paid status from this list.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[#eef2f6]">
              {filteredInvoices.map((invoice) => (
                <li key={invoice.id} className="px-5 py-4 transition hover:bg-[#fafbfc]">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusIcon status={invoice.status} />
                        <h3 className="text-sm font-semibold text-[#0E2340]">{invoice.invoiceNumber}</h3>
                        <span
                          className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold capitalize ${STATUS_STYLES[invoice.status]}`}
                        >
                          {invoice.status}
                        </span>
                      </div>
                      <p className="mt-1 text-[13px] text-[#65758b]">
                        Issued {new Date(invoice.issuedAt).toLocaleDateString('en-GB')}
                        {invoice.dueDate
                          ? ` · Due ${new Date(invoice.dueDate).toLocaleDateString('en-GB')}`
                          : ''}
                        {invoice.paidAt
                          ? ` · Paid ${new Date(invoice.paidAt).toLocaleDateString('en-GB')}`
                          : ''}
                      </p>
                      <div className="mt-3 space-y-1 rounded-lg bg-[#f8fafc] px-3.5 py-2.5 text-[13px] text-[#65758b]">
                        {invoice.lineItems.map((item, idx) => (
                          <div key={idx} className="flex justify-between gap-3">
                            <span>
                              {item.description} ×{item.quantity}
                            </span>
                            <span className="font-medium tabular-nums text-[#344256]">
                              {formatAmount(item.amount * item.quantity, invoice.currency)}
                            </span>
                          </div>
                        ))}
                      </div>
                      {invoice.notes ? (
                        <p className="mt-2 text-xs italic text-[#94a3b8]">Notes: {invoice.notes}</p>
                      ) : null}
                    </div>

                    <div className="flex shrink-0 flex-col items-stretch gap-3 sm:items-end">
                      <p className="text-right text-lg font-bold tabular-nums text-[#0E2340]">
                        {formatAmount(invoice.totalAmount, invoice.currency)}
                      </p>
                      <div className="flex flex-wrap gap-1.5 sm:justify-end">
                        {invoice.status !== 'paid' && (
                          <button
                            type="button"
                            onClick={() => void handleMarkAsPaid(invoice.id)}
                            disabled={updatingId === invoice.id}
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-medium text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Mark paid
                          </button>
                        )}
                        {invoice.status === 'paid' && (
                          <button
                            type="button"
                            onClick={() => void handleMarkAsOutstanding(invoice.id)}
                            disabled={updatingId === invoice.id}
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 text-xs font-medium text-amber-800 transition hover:bg-amber-100 disabled:opacity-50"
                          >
                            <Clock className="h-3.5 w-3.5" />
                            Outstanding
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleResendInvoice(invoice.id)}
                          disabled={updatingId === invoice.id}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#e1e7ef] bg-white px-3 text-xs font-medium text-[#344256] shadow-sm transition hover:border-[#c5cdd8] hover:text-[#0E2340] disabled:opacity-50"
                        >
                          <Send className="h-3.5 w-3.5" />
                          Resend
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDownloadPDF(invoice)}
                          disabled={updatingId === invoice.id}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#e1e7ef] bg-white px-3 text-xs font-medium text-[#344256] shadow-sm transition hover:border-[#c5cdd8] hover:text-[#0E2340] disabled:opacity-50"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          PDF
                        </button>
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Info banner */}
      <div className="mt-5 flex gap-3 rounded-xl border border-[#d4e0d8] bg-[#f0f5f2] px-5 py-4">
        <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-anixi-green/10 text-anixi-green">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>
        </span>
        <p className="text-[13px] leading-relaxed text-[#344256]">
          <span className="font-semibold">How it works:</span> Use{' '}
          <span className="font-semibold">Create invoice</span> for a patient directly, or create
          from an appointment under Manage appointment → Invoice. Track Issued, Outstanding, and Paid
          status and resend invoices to patients. Anixi does not process payments: patients pay you
          directly by EFT using the reference on the invoice.
        </p>
      </div>

      <CreateClinicInvoiceModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        practiceId={managedPractice ? practiceId : undefined}
        practice={practice}
        doctor={doctor}
        clinicians={clinicians}
        defaultDoctorId={defaultDoctorId}
        assignedPatientOptions={assignedPatientOptions}
        showClinicianSelect={managedPractice && clinicians.length > 1}
        creating={creating}
        onSubmit={handleCreateInvoice}
      />
    </>
  );
};

/** @deprecated Use InvoicesTab inside InvoicesReferralsPage */
export const InvoicesPage = InvoicesTab;

export default InvoicesTab;

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, Printer } from 'lucide-react';
import { PageHeader, PageShell } from '../../components/page-layout';
import { Toast, InvoicePageSkeleton } from '../../components/ui';
import { LetterheadSetupBanner } from '../../components/invoices/LetterheadSetupBanner';
import {
  CreateClinicInvoiceModal,
  type CreateInvoiceDraft,
} from '../../components/invoices/CreateClinicInvoiceModal';
import { TabBar, TabPill } from '../../components/ui/TabPill';
import { clinicButtonClasses } from '../../components/clinic/clinicButtonStyles';
import { useAuth } from '../../hooks/AuthContext';
import { useDoctorCurrency } from '../../hooks/useDoctorCurrency';
import {
  createPracticeInvoice,
  getInvoicesForPractice,
  updateInvoiceStatus,
} from '../../services/invoiceService';
import {
  buildClinicInvoicePdfContext,
  buildInvoiceLetterhead,
  generateInvoicePDF,
} from '../../services/invoicePdfService';
import { listPracticeClinicians } from '../../services/practiceSettingsService';
import { Invoice, InvoiceStatus, PracticeMember } from '../../types';
import { resolveDocumentLetterhead } from '../../services/letterheadService';

const STATUS_STYLES: Record<InvoiceStatus, string> = {
  issued: 'bg-blue-50 text-blue-700 border-blue-100',
  outstanding: 'bg-amber-50 text-amber-800 border-amber-100',
  paid: 'bg-emerald-50 text-emerald-700 border-emerald-100',
};

const INVOICES_POLL_MS = 30_000;

function recalculateSummary(list: Invoice[]) {
  return {
    issued: list.filter((i) => i.status === 'issued').reduce((sum, i) => sum + i.totalAmount, 0),
    outstanding: list
      .filter((i) => i.status === 'outstanding')
      .reduce((sum, i) => sum + i.totalAmount, 0),
    paid: list.filter((i) => i.status === 'paid').reduce((sum, i) => sum + i.totalAmount, 0),
    total: list.reduce((sum, i) => sum + i.totalAmount, 0),
  };
}

function matchesSearch(invoice: Invoice, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const haystack = [
    invoice.invoiceNumber,
    invoice.patientName,
    invoice.doctorName,
    invoice.status,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return haystack.includes(q);
}

type Props = { embedded?: boolean };

export const ClinicAdminInvoicesPage: React.FC<Props> = ({ embedded = false }) => {
  const navigate = useNavigate();
  const { user, practiceSession } = useAuth();
  const { formatAmount } = useDoctorCurrency();
  const practice = practiceSession?.practice;
  const practiceId = practice?.id;
  const doctor = user?.role === 'doctor' ? user : null;
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [clinicians, setClinicians] = useState<PracticeMember[]>([]);
  const [filter, setFilter] = useState<InvoiceStatus | 'all'>('all');
  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [defaultDoctorId, setDefaultDoctorId] = useState('');
  const [toast, setToast] = useState<{ visible: boolean; message: string; type: 'success' | 'error' }>(
    { visible: false, message: '', type: 'success' },
  );

  const loadData = useCallback(async (background = false) => {
    if (!practiceId) {
      if (!background) setIsLoading(false);
      return;
    }
    try {
      if (!background) {
        setIsLoading(true);
        setError(null);
      }
      const [all, doctors] = await Promise.all([
        getInvoicesForPractice(practiceId),
        listPracticeClinicians(practiceId),
      ]);
      setInvoices(all);
      setClinicians(doctors);
      if (doctors.length === 1) {
        setDefaultDoctorId(doctors[0].uid);
      }
    } catch (err) {
      if (!background) {
        setError(err instanceof Error ? err.message : 'Failed to load clinic invoices');
      }
    } finally {
      if (!background) setIsLoading(false);
    }
  }, [practiceId]);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  useEffect(() => {
    if (!practiceId) return undefined;
    const refresh = () => {
      if (document.visibilityState === 'visible') void loadData(true);
    };
    const timer = window.setInterval(refresh, INVOICES_POLL_MS);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [practiceId, loadData]);

  useEffect(() => {
    if (!toast.visible) return;
    const timer = setTimeout(() => setToast({ visible: false, message: '', type: 'success' }), 3000);
    return () => clearTimeout(timer);
  }, [toast.visible]);

  const summary = useMemo(() => recalculateSummary(invoices), [invoices]);
  const visible = useMemo(() => {
    const byStatus = filter === 'all' ? invoices : invoices.filter((invoice) => invoice.status === filter);
    return byStatus.filter((invoice) => matchesSearch(invoice, search));
  }, [filter, invoices, search]);

  const handleStatus = async (invoiceId: string, status: InvoiceStatus) => {
    setUpdatingId(invoiceId);
    try {
      await updateInvoiceStatus(invoiceId, status);
      setToast({ visible: true, message: `Invoice marked ${status}`, type: 'success' });
      await loadData(true);
    } catch {
      setToast({ visible: true, message: 'Could not update invoice', type: 'error' });
    } finally {
      setUpdatingId(null);
    }
  };

  const handleCreate = async (draft: CreateInvoiceDraft) => {
    if (!practiceId) return;
    setCreating(true);
    try {
      const created = await createPracticeInvoice({
        practiceId,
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
        bhfPracticeNumber: practice?.bhfPracticeNumber,
        doctor,
        practice,
      });
      setCreateOpen(false);
      setToast({ visible: true, message: 'Invoice created', type: 'success' });
      await loadData(true);
      navigate(`/clinic/invoices/${created.id}`);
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

  const handleDownloadPDF = async (invoice: Invoice) => {
    setUpdatingId(invoice.id);
    try {
      const { letterhead, logoDataUrl } = await resolveDocumentLetterhead({
        doctorId: invoice.doctorId,
        practiceId: practice?.id,
        treatingClinicianName: invoice.doctorName,
        fallback: buildInvoiceLetterhead({
          doctor,
          practice,
          treatingClinicianName: invoice.doctorName,
        }),
      });
      const pdfContext = await buildClinicInvoicePdfContext(practice, invoice.patientId);
      await generateInvoicePDF(invoice, { ...letterhead, logoDataUrl }, pdfContext);
    } catch {
      setToast({ visible: true, message: 'Failed to generate PDF', type: 'error' });
    } finally {
      setUpdatingId(null);
    }
  };

  const createButton = (
    <button
      type="button"
      disabled={!practiceId || isLoading}
      onClick={() => setCreateOpen(true)}
      className={clinicButtonClasses('primary', 'md', 'inline-flex gap-2')}
    >
      <Plus className="h-4 w-4" aria-hidden />
      Create invoice
    </button>
  );

  const body = (
    <>
      {embedded ? (
        <div className="mb-5 flex justify-end">{createButton}</div>
      ) : (
        <PageHeader
          title="Invoices"
          description="Create, view, and edit clinic invoices. Totals refresh automatically."
          actions={createButton}
        />
      )}

      <LetterheadSetupBanner doctor={doctor} practice={practice} className="mb-5" />

      {isLoading ? (
        <InvoicePageSkeleton />
      ) : error ? (
        <p className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
      ) : (
        <>
          <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              ['Issued', summary.issued],
              ['Outstanding', summary.outstanding],
              ['Paid', summary.paid],
              ['Total', summary.total],
            ].map(([label, value]) => (
              <div
                key={String(label)}
                className="clinic-panel-pad !p-4"
              >
                <p className="text-xs font-medium uppercase tracking-wide text-[#65758b]">{label as string}</p>
                <p className="mt-1 text-lg font-semibold text-[#1a4d4d]">{formatAmount(value as number)}</p>
              </div>
            ))}
          </div>

          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-3">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search invoice #, patient, or clinician"
              className="glass-input min-w-0 w-full flex-1 rounded-xl border px-3 py-2.5 text-sm shadow-none ring-0 focus:ring-0"
            />
            <TabBar className="shrink-0 !mb-0">
              {(['all', 'issued', 'outstanding', 'paid'] as const).map((key) => (
                <TabPill
                  key={key}
                  active={filter === key}
                  onClick={() => setFilter(key)}
                  className="capitalize rounded-[10px]"
                >
                  {key}
                </TabPill>
              ))}
            </TabBar>
          </div>

          {visible.length === 0 ? (
            <p className="clinic-panel-pad border border-dashed border-[var(--glass-edge)] px-5 py-10 text-center text-sm text-[#65758b]">
              {invoices.length === 0 ? (
                <>
                  No clinic invoices yet.{' '}
                  <button
                    type="button"
                    onClick={() => setCreateOpen(true)}
                    className="font-semibold text-anixi-green underline"
                  >
                    Create one
                  </button>{' '}
                  or they will appear after a consult is billed to this practice.
                </>
              ) : (
                'No invoices match this filter or search.'
              )}
            </p>
          ) : (
            <div className="clinic-table-shell overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead className="clinic-table-head">
                  <tr>
                    <th className="px-4 py-3 font-semibold text-[#65758b]">Invoice</th>
                    <th className="px-4 py-3 font-semibold text-[#65758b]">Patient</th>
                    <th className="px-4 py-3 font-semibold text-[#65758b]">Clinician</th>
                    <th className="px-4 py-3 font-semibold text-[#65758b]">Amount</th>
                    <th className="px-4 py-3 font-semibold text-[#65758b]">Status</th>
                    <th className="px-4 py-3 text-right font-semibold text-[#65758b]">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--glass-edge)] bg-white/50">
                  {visible.map((invoice) => (
                    <tr key={invoice.id} className="hover:bg-white/70">
                      <td className="px-4 py-3">
                        <Link
                          to={`/clinic/invoices/${invoice.id}`}
                          className="font-semibold text-anixi-green hover:underline"
                        >
                          {invoice.invoiceNumber}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-[#344256]">{invoice.patientName || '—'}</td>
                      <td className="px-4 py-3 text-[#65758b]">{invoice.doctorName || '—'}</td>
                      <td className="px-4 py-3 font-medium text-[#1a4d4d]">
                        {formatAmount(invoice.totalAmount)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                            STATUS_STYLES[invoice.status] || 'bg-gray-50 text-gray-700 border-gray-100'
                          }`}
                        >
                          {invoice.status}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap justify-end gap-2">
                          <Link
                            to={`/clinic/invoices/${invoice.id}`}
                            className={clinicButtonClasses('outline', 'sm')}
                          >
                            View
                          </Link>
                          <Link
                            to={`/clinic/invoices/${invoice.id}`}
                            state={{ edit: true }}
                            className={clinicButtonClasses('secondary', 'sm')}
                          >
                            Edit
                          </Link>
                          <button
                            type="button"
                            disabled={updatingId === invoice.id}
                            onClick={() => void handleDownloadPDF(invoice)}
                            className={clinicButtonClasses('outline', 'sm')}
                          >
                            <Printer className="h-3.5 w-3.5" aria-hidden />
                            PDF
                          </button>
                          {invoice.status !== 'paid' ? (
                            <button
                              type="button"
                              disabled={updatingId === invoice.id}
                              onClick={() => void handleStatus(invoice.id, 'paid')}
                              className={clinicButtonClasses('primary', 'sm')}
                            >
                              Mark paid
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={updatingId === invoice.id}
                              onClick={() => void handleStatus(invoice.id, 'outstanding')}
                              className={clinicButtonClasses('outline', 'sm')}
                            >
                              Mark outstanding
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      <CreateClinicInvoiceModal
        open={createOpen}
        practiceId={practiceId}
        practice={practice}
        doctor={doctor}
        clinicians={clinicians}
        defaultDoctorId={defaultDoctorId}
        creating={creating}
        onClose={() => setCreateOpen(false)}
        onSubmit={handleCreate}
      />

      {toast.visible ? (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast({ visible: false, message: '', type: 'success' })}
        />
      ) : null}
    </>
  );

  if (embedded) return body;
  return (
    <PageShell maxWidth="full" className="py-6 sm:py-8">
      {body}
    </PageShell>
  );
};

export default ClinicAdminInvoicesPage;

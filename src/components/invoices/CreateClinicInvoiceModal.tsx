import React, { useEffect, useMemo, useState } from 'react';
import { ClinicFormModal } from '../clinic/ClinicFormModal';
import { PracticePatientPicker } from '../clinic/PracticePatientPicker';
import { clinicButtonClasses } from '../clinic/clinicButtonStyles';
import { memberDisplayLabel } from '../../services/practiceMemberService';
import { invoiceOptionsFromPracticeContext } from '../../services/invoiceService';
import { COMMON_ICD10_CODES, computeVatBreakdown } from '../../lib/southAfrica';
import { useDoctorCurrency } from '../../hooks/useDoctorCurrency';
import type { Doctor, Practice, PracticeMember } from '../../types';

const fieldClass =
  'glass-input w-full rounded-xl border px-3 py-2.5 text-sm shadow-none ring-0 focus:ring-0';

const labelClass = 'mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#65758b]';

const DUE_OPTIONS = [
  { days: 7, label: '7 days' },
  { days: 14, label: '14 days' },
  { days: 30, label: '30 days' },
  { days: 60, label: '60 days' },
] as const;

export type CreateInvoiceDraft = {
  patientId: string;
  doctorId: string;
  description: string;
  amount: number;
  quantity: number;
  currency: string;
  icd10Code?: string;
  notes?: string;
  bankDetailsNote?: string;
  dueInDays: number;
};

type AssignedPatientOption = { id: string; label: string };

type Props = {
  open: boolean;
  practiceId: string | undefined;
  practice: Practice | null | undefined;
  doctor: Doctor | null | undefined;
  clinicians: PracticeMember[];
  defaultDoctorId: string;
  creating: boolean;
  assignedPatientOptions?: AssignedPatientOption[];
  showClinicianSelect?: boolean;
  onClose: () => void;
  onSubmit: (draft: CreateInvoiceDraft) => void | Promise<void>;
};

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-[#e1e7ef] bg-[#fafbfc]">
      <div className="border-b border-[#eef2f6] px-4 py-3">
        <p className="text-sm font-semibold text-[#0E2340]">{title}</p>
        {hint ? <p className="mt-0.5 text-xs leading-relaxed text-[#65758b]">{hint}</p> : null}
      </div>
      <div className="space-y-4 px-4 py-4">{children}</div>
    </section>
  );
}

export function CreateClinicInvoiceModal({
  open,
  practiceId,
  practice,
  doctor,
  clinicians,
  defaultDoctorId,
  creating,
  assignedPatientOptions,
  showClinicianSelect = true,
  onClose,
  onSubmit,
}: Props) {
  const { currency: profileCurrency, formatAmount } = useDoctorCurrency();
  const [patientId, setPatientId] = useState('');
  const [doctorId, setDoctorId] = useState(defaultDoctorId);
  const [description, setDescription] = useState('Consultation');
  const [amount, setAmount] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [currency, setCurrency] = useState('ZAR');
  const [icd10Code, setIcd10Code] = useState('');
  const [notes, setNotes] = useState('');
  const [bankDetailsNote, setBankDetailsNote] = useState(
    'Pay by EFT using the payment reference on the PDF. Anixi does not collect card payments.',
  );
  const [dueInDays, setDueInDays] = useState<number>(30);
  const [formError, setFormError] = useState<string | null>(null);

  const billingOpts = useMemo(
    () => invoiceOptionsFromPracticeContext(doctor, practice, undefined, practiceId),
    [doctor, practice, practiceId],
  );
  const vatRate = billingOpts.vatRate ?? 0;

  const amountNum = parseFloat(amount);
  const qtyNum = Math.max(1, parseInt(quantity, 10) || 1);
  const vatPreview = useMemo(() => {
    if (Number.isNaN(amountNum) || amountNum <= 0) return null;
    return computeVatBreakdown(amountNum * qtyNum, vatRate);
  }, [amountNum, qtyNum, vatRate]);

  const selectedIcd = COMMON_ICD10_CODES.find((entry) => entry.code === icd10Code);

  useEffect(() => {
    if (!open) return;
    setPatientId('');
    setDoctorId(defaultDoctorId);
    setDescription('Consultation');
    setAmount('');
    setQuantity('1');
    setCurrency(profileCurrency || 'ZAR');
    setIcd10Code('');
    setNotes('');
    setBankDetailsNote(
      billingOpts.bankDetailsNote ||
        'Pay by EFT using the payment reference on the PDF. Anixi does not collect card payments.',
    );
    setDueInDays(30);
    setFormError(null);
  }, [open, defaultDoctorId, profileCurrency, billingOpts.bankDetailsNote]);

  const canSubmit =
    Boolean(patientId && doctorId && amount && Number(amount) > 0) && !Number.isNaN(qtyNum) && qtyNum >= 1;

  const trySubmit = () => {
    setFormError(null);
    if (!patientId) {
      setFormError('Choose a patient for this invoice.');
      return;
    }
    if (!doctorId) {
      setFormError('Select the treating clinician.');
      return;
    }
    const amt = parseFloat(amount);
    if (Number.isNaN(amt) || amt <= 0) {
      setFormError('Enter a valid amount greater than zero (exclusive of VAT).');
      return;
    }
    if (!description.trim()) {
      setFormError('Add a line description (e.g. consultation fee).');
      return;
    }
    void onSubmit({
      patientId,
      doctorId,
      description: description.trim(),
      amount: amt,
      quantity: qtyNum,
      currency,
      icd10Code: icd10Code || undefined,
      notes: notes.trim() || undefined,
      bankDetailsNote: bankDetailsNote.trim() || undefined,
      dueInDays,
    });
  };

  return (
    <ClinicFormModal
      open={open}
      size="lg"
      title="Create invoice"
      description="Issue a new invoice without linking an appointment. Amounts are exclusive of VAT; totals update as you type."
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={creating} className={clinicButtonClasses('ghost', 'md')}>
            Cancel
          </button>
          <button
            type="submit"
            form="create-clinic-invoice-form"
            disabled={creating || !canSubmit}
            className={clinicButtonClasses('primary', 'md')}
          >
            {creating ? 'Creating…' : 'Create invoice'}
          </button>
        </>
      }
    >
      <form
        id="create-clinic-invoice-form"
        className="max-h-[min(58vh,520px)] space-y-4 overflow-y-auto pr-1"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          trySubmit();
        }}
      >
        {formError ? (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">
            {formError}
          </div>
        ) : null}

        <Section title="Who to bill" hint="Warrior on your roster or assigned to you.">
          {assignedPatientOptions ? (
            <div>
              <label htmlFor="invoice-patient-assigned" className={labelClass}>
                Patient
              </label>
              <select
                id="invoice-patient-assigned"
                value={patientId}
                onChange={(e) => setPatientId(e.target.value)}
                className={fieldClass}
              >
                <option value="">Select patient</option>
                {assignedPatientOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          ) : practiceId ? (
            <div>
              <span className={labelClass}>Patient</span>
              <PracticePatientPicker
                practiceId={practiceId}
                value={patientId}
                required={false}
                onChange={(id) => setPatientId(id)}
              />
              <p className="mt-1.5 text-xs text-[#65758b]">Search the clinic roster by name, email, or phone.</p>
            </div>
          ) : null}
          {showClinicianSelect && clinicians.length > 0 ? (
            <div>
              <label htmlFor="clinic-invoice-doctor" className={labelClass}>
                Treating clinician
              </label>
              <select
                id="clinic-invoice-doctor"
                value={doctorId}
                onChange={(e) => setDoctorId(e.target.value)}
                className={fieldClass}
              >
                <option value="">Select clinician</option>
                {clinicians.map((member) => (
                  <option key={member.uid} value={member.uid}>
                    {memberDisplayLabel(member, practice?.ownerId)}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
        </Section>

        <Section
          title="Line item"
          hint={
            vatRate > 0
              ? 'Unit amounts are ex VAT. VAT is added on save when a VAT number is on file.'
              : 'No VAT is added when no VAT number is configured.'
          }
        >
          <div>
            <label htmlFor="clinic-invoice-description" className={labelClass}>
              Description
            </label>
            <input
              id="clinic-invoice-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Consultation / procedure fee"
              className={fieldClass}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-1">
              <label htmlFor="clinic-invoice-qty" className={labelClass}>
                Qty
              </label>
              <input
                id="clinic-invoice-qty"
                type="number"
                min={1}
                step={1}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className={fieldClass}
              />
            </div>
            <div className="sm:col-span-1">
              <label htmlFor="clinic-invoice-amount" className={labelClass}>
                Unit amount (ex VAT)
              </label>
              <input
                id="clinic-invoice-amount"
                type="number"
                min="0.01"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                inputMode="decimal"
                className={fieldClass}
              />
            </div>
            <div className="sm:col-span-1">
              <label htmlFor="clinic-invoice-currency" className={labelClass}>
                Currency
              </label>
              <select
                id="clinic-invoice-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className={fieldClass}
              >
                <option value="ZAR">ZAR</option>
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="GBP">GBP</option>
              </select>
            </div>
          </div>
          {vatPreview ? (
            <div className="rounded-lg border border-[#e1e7ef] bg-white px-3 py-2.5 text-sm text-[#344256]">
              <div className="flex justify-between gap-4">
                <span>Subtotal (ex VAT)</span>
                <span className="tabular-nums">{formatAmount(vatPreview.subtotal, currency)}</span>
              </div>
              {vatRate > 0 ? (
                <div className="mt-1 flex justify-between gap-4">
                  <span>VAT ({Math.round(vatRate * 100)}%)</span>
                  <span className="tabular-nums">{formatAmount(vatPreview.vatAmount, currency)}</span>
                </div>
              ) : null}
              <div className="mt-1.5 flex justify-between gap-4 border-t border-[#eef2f6] pt-1.5 font-semibold text-[#0E2340]">
                <span>{vatRate > 0 ? 'Total (incl. VAT)' : 'Total'}</span>
                <span className="tabular-nums">{formatAmount(vatPreview.total, currency)}</span>
              </div>
            </div>
          ) : null}
        </Section>

        <Section title="Clinical & admin" hint="Optional fields printed or stored on the invoice.">
          <div>
            <label htmlFor="clinic-invoice-icd10" className={labelClass}>
              ICD-10 (optional)
            </label>
            <select
              id="clinic-invoice-icd10"
              value={icd10Code}
              onChange={(e) => setIcd10Code(e.target.value)}
              className={fieldClass}
            >
              <option value="">None</option>
              {COMMON_ICD10_CODES.map((entry) => (
                <option key={entry.code} value={entry.code}>
                  {entry.code} — {entry.description}
                </option>
              ))}
            </select>
            {selectedIcd ? (
              <p className="mt-1 text-xs text-[#65758b]">{selectedIcd.description}</p>
            ) : null}
          </div>
          <div>
            <label htmlFor="clinic-invoice-due" className={labelClass}>
              Payment due
            </label>
            <select
              id="clinic-invoice-due"
              value={dueInDays}
              onChange={(e) => setDueInDays(Number(e.target.value))}
              className={fieldClass}
            >
              {DUE_OPTIONS.map((opt) => (
                <option key={opt.days} value={opt.days}>
                  {opt.label} from issue date
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="clinic-invoice-notes" className={labelClass}>
              Internal notes (optional)
            </label>
            <textarea
              id="clinic-invoice-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              placeholder="Visible on the invoice record, not sent as a separate message"
              className={`${fieldClass} resize-y`}
            />
          </div>
        </Section>

        <Section title="Payment instructions" hint="Shown on the PDF; EFT reference is generated when the invoice is created.">
          <div>
            <label htmlFor="clinic-invoice-bank-note" className={labelClass}>
              EFT / bank note
            </label>
            <textarea
              id="clinic-invoice-bank-note"
              value={bankDetailsNote}
              onChange={(e) => setBankDetailsNote(e.target.value)}
              rows={2}
              className={`${fieldClass} resize-y`}
            />
          </div>
          <p className="text-xs leading-relaxed text-[#65758b]">
            Profile VAT: {billingOpts.vatNumber || doctor?.vatNumber || 'not set'} · BHF:{' '}
            {billingOpts.bhfPracticeNumber || doctor?.practiceNumberBhf || 'not set'} · HPCSA:{' '}
            {billingOpts.hpcsaNumber || doctor?.licenseNumber || 'not set'}
          </p>
        </Section>
      </form>
    </ClinicFormModal>
  );
}

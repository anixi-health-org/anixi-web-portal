import { Doctor, Invoice, InvoiceLineItem, InvoiceStatus, Practice } from '../types';
import { COMMON_ICD10_CODES, SA_VAT_RATE, computeVatBreakdown, vatRateFor } from '../lib/southAfrica';
import {
  bankingDetailsNoteFromProfile,
  normalizeBillingProfile,
} from '../lib/practiceBillingProfile';
import { sendPatientNotification } from './notificationService';
import { createDoctorNotification } from './doctorNotificationService';
import {
  djangoCreateInvoice,
  djangoGetInvoice,
  djangoListInvoices,
  djangoListInvoicesStrict,
  djangoPatchInvoice,
  isDjangoApiEnabled,
} from './djangoApiService';
import { isManagedOrgType } from '../lib/doctorAccess';

export interface CreateInvoiceOptions {
  vatRate?: number;
  vatNumber?: string;
  bhfPracticeNumber?: string;
  hpcsaNumber?: string;
  paymentReference?: string;
  bankDetailsNote?: string;
  diagnosisCodes?: string[];
  practiceId?: string;
}

export const invoiceOptionsFromDoctor = (
  doctor: Doctor | null | undefined,
  appointmentId?: string,
  practiceId?: string,
): CreateInvoiceOptions => {
  const paymentReference = appointmentId
    ? `ANIXI-${appointmentId.slice(0, 8).toUpperCase()}`
    : undefined;
  return {
    vatRate: vatRateFor(doctor?.vatNumber),
    vatNumber: doctor?.vatNumber || undefined,
    bhfPracticeNumber: doctor?.practiceNumberBhf || undefined,
    hpcsaNumber: doctor?.licenseNumber || undefined,
    paymentReference,
    bankDetailsNote:
      'Pay by EFT using the payment reference above. Anixi does not collect card payments.',
    practiceId: practiceId || undefined,
  };
};

export const invoiceOptionsFromPracticeContext = (
  doctor: Doctor | null | undefined,
  practice: Practice | null | undefined,
  appointmentId?: string,
  practiceId?: string,
): CreateInvoiceOptions => {
  const base = invoiceOptionsFromDoctor(
    doctor,
    appointmentId,
    practiceId || practice?.id,
  );
  if (!practice || !isManagedOrgType(practice.orgType)) return base;
  const billing = normalizeBillingProfile(practice.billingProfile);
  const vatNumber = billing.vatNumber || base.vatNumber;
  return {
    ...base,
    bhfPracticeNumber: practice.bhfPracticeNumber || base.bhfPracticeNumber,
    vatNumber,
    vatRate: vatRateFor(vatNumber),
    bankDetailsNote: bankingDetailsNoteFromProfile(billing) || base.bankDetailsNote,
  };
};

function toNumber(value: unknown, fallback = 0): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function normalizeLineItems(raw: unknown): InvoiceLineItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((entry) => {
    const item = (entry ?? {}) as Record<string, unknown>;
    return {
      ...item,
      description: String(item.description ?? 'Consultation'),
      quantity: toNumber(item.quantity, 1),
      amount: toNumber(item.amount ?? item.unitAmount ?? item.price),
    } as InvoiceLineItem;
  });
}

function mapDjangoInvoice(row: Record<string, unknown>, doctorId: string): Invoice {
  const amountCents = Number(row.amountCents);
  const fallbackTotal = Number.isFinite(amountCents) ? amountCents / 100 : 0;
  return mapInvoiceDoc(String(row.id ?? ''), {
    ...row,
    doctorId: String(row.doctorId ?? doctorId),
    doctorName: row.doctorName,
    patientName: row.patientName,
    practiceId: row.practiceId ? String(row.practiceId) : undefined,
    totalAmount: row.totalAmount ?? fallbackTotal,
  });
}

function mapInvoiceStatus(raw: unknown): InvoiceStatus {
  const status = String(raw || 'issued');
  if (status === 'paid') return 'paid';
  if (status === 'outstanding' || status === 'overdue') return 'outstanding';
  if (status === 'sent' || status === 'draft' || status === 'issued') return 'issued';
  return 'issued';
}

function mapInvoiceDoc(id: string, data: Record<string, unknown>): Invoice {
  const lineItems = normalizeLineItems(data.lineItems);
  const lineItemTotal = lineItems.reduce(
    (sum, item) => sum + item.amount * item.quantity,
    0,
  );
  const totalAmount = toNumber(data.totalAmount ?? data.total, lineItemTotal);
  const metadata = (data.metadata ?? {}) as Record<string, unknown>;
  const subtotalExVat = toNumber(data.subtotalExVat, lineItemTotal);
  // Older rows only carry the total, so read the charged VAT back from it.
  const chargedVat = Math.max(0, Math.round((totalAmount - subtotalExVat) * 100) / 100);
  const storedRate = data.vatRate ?? metadata.vatRate;
  const vatRate =
    storedRate !== undefined && storedRate !== null
      ? toNumber(storedRate, SA_VAT_RATE)
      : subtotalExVat > 0
        ? Math.round((chargedVat / subtotalExVat) * 100) / 100
        : 0;

  return {
    id,
    ...(data as Omit<Invoice, 'id'>),
    lineItems,
    totalAmount,
    vatRate,
    subtotalExVat,
    vatAmount: toNumber(data.vatAmount, chargedVat),
    vatNumber: (data.vatNumber ?? metadata.vatNumber) as string | undefined,
    bhfPracticeNumber: (data.bhfPracticeNumber ?? metadata.bhfPracticeNumber) as string | undefined,
    hpcsaNumber: (data.hpcsaNumber ?? metadata.hpcsaNumber) as string | undefined,
    status: mapInvoiceStatus(data.status),
    issuedAt: toDate(data.issuedAt) || new Date(),
    dueDate: toDate(data.dueDate) ?? undefined,
    paidAt: toDate(data.paidAt) ?? undefined,
    lastResentAt: toDate(data.lastResentAt) ?? undefined,
    createdAt: toDate(data.createdAt) || new Date(),
    updatedAt: toDate(data.updatedAt) || new Date(),
  };
}

function toDate(value: unknown): Date | null {
  if (value instanceof Date) return value;
  if (typeof value === 'string') return new Date(value);
  if (value && typeof value === 'object' && 'seconds' in value) {
    return new Date((value as { seconds: number }).seconds * 1000);
  }
  return null;
}

export const generateInvoiceNumber = (appointmentId: string): string => {
  return `INV-${appointmentId.slice(0, 8).toUpperCase()}-${new Date().getFullYear()}`;
};

export const createInvoiceRecord = async (
  doctorId: string,
  patientId: string,
  appointmentId: string,
  lineItems: InvoiceLineItem[],
  notes?: string,
  currency: string = 'ZAR',
  opts?: CreateInvoiceOptions,
): Promise<Invoice> => {
  if (!doctorId || !patientId || !appointmentId || !lineItems.length) {
    throw new Error('Missing required invoice fields');
  }

  const subtotalExVat = lineItems.reduce(
    (sum, item) => sum + item.amount * item.quantity,
    0,
  );
  const vatRate = opts?.vatRate ?? SA_VAT_RATE;
  const { subtotal, vatAmount, total } = computeVatBreakdown(subtotalExVat, vatRate);
  const invoiceNumber = generateInvoiceNumber(appointmentId);
  const now = new Date();

  if (isDjangoApiEnabled()) {
    const dueDate = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    const row = await djangoCreateInvoice({
      doctorId,
      patientId,
      appointmentId,
      practiceId: opts?.practiceId,
      currency,
      lineItems,
      totalAmount: total,
      status: 'issued',
      invoiceNumber,
      notes: notes || undefined,
      vatRate,
      vatNumber: opts?.vatNumber,
      bhfPracticeNumber: opts?.bhfPracticeNumber,
      hpcsaNumber: opts?.hpcsaNumber,
      metadata: {
        paymentReference: opts?.paymentReference,
        bankDetailsNote: opts?.bankDetailsNote,
        diagnosisCodes: opts?.diagnosisCodes,
        dueDate: dueDate.toISOString(),
        issuedAt: now.toISOString(),
      },
    });
    return mapDjangoInvoice(row, doctorId);
  }

  const invoice: Invoice = {
    id: `inv-${Date.now()}`,
    doctorId,
    patientId,
    appointmentId,
    invoiceNumber,
    status: 'issued',
    lineItems,
    subtotalExVat: subtotal,
    vatRate,
    vatAmount,
    totalAmount: total,
    currency,
    vatNumber: opts?.vatNumber,
    bhfPracticeNumber: opts?.bhfPracticeNumber,
    hpcsaNumber: opts?.hpcsaNumber,
    paymentReference: opts?.paymentReference,
    bankDetailsNote: opts?.bankDetailsNote,
    diagnosisCodes: opts?.diagnosisCodes,
    issuedAt: now,
    dueDate: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
    paidAt: undefined,
    notes: notes || undefined,
    createdAt: now,
    updatedAt: now,
  };

  return invoice;
};

export const getInvoicesByDoctor = async (
  doctorId: string,
  options?: { patientId?: string; status?: InvoiceStatus; appointmentId?: string },
): Promise<Invoice[]> => {
  if (!doctorId) throw new Error('Doctor ID is required');

  if (isDjangoApiEnabled()) {
    try {
      const rows = await djangoListInvoices();
      let invoices = rows.map((row) => mapDjangoInvoice(row, doctorId));
      if (options?.patientId) {
        invoices = invoices.filter((inv) => inv.patientId === options.patientId);
      }
      if (options?.status) {
        invoices = invoices.filter((inv) => inv.status === options.status);
      }
      if (options?.appointmentId) {
        invoices = invoices.filter((inv) => inv.appointmentId === options.appointmentId);
      }
      return invoices.sort(
        (a, b) => new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime(),
      );
    } catch (error) {
      console.warn('getInvoicesByDoctor failed:', error);
      return [];
    }
  }

  return [];
};

export const getInvoicesForPractice = async (
  practiceId: string,
  _doctorIds: string[] = [],
): Promise<Invoice[]> => {
  if (!practiceId) throw new Error('Practice ID is required');

  if (isDjangoApiEnabled()) {
    const rows = await djangoListInvoices(practiceId);
    return rows
      .map((row) => mapDjangoInvoice(row, String(row.doctorId ?? _doctorIds[0] ?? '')))
      .sort((a, b) => new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime());
  }

  return [];
};

/** Invoices for dashboard widgets. Throws when billing is not visible to this user. */
export const listInvoicesForDashboard = async (
  doctorId: string,
  practiceId?: string,
): Promise<Invoice[]> => {
  const rows = await djangoListInvoicesStrict(practiceId);
  return rows
    .map((row) => mapDjangoInvoice(row, String(row.doctorId ?? doctorId)))
    .sort((a, b) => new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime());
};

function normalizeManualInvoiceDescription(raw: string): string {
  const trimmed = raw.trim() || 'Consultation';
  return trimmed.toLowerCase() === 'consultation' ? 'Consultation/visit' : trimmed;
}

export type ManualInvoiceFields = {
  patientId: string;
  doctorId: string;
  description: string;
  amount: number;
  quantity?: number;
  currency?: string;
  icd10Code?: string;
  notes?: string;
  bankDetailsNote?: string;
  dueInDays?: number;
  practiceId?: string;
  bhfPracticeNumber?: string;
  doctor?: Doctor | null;
  practice?: Practice | null;
};

async function postManualInvoice(input: ManualInvoiceFields): Promise<Invoice> {
  if (!input.patientId || !input.doctorId) {
    throw new Error('Patient and doctor are required');
  }
  const unitAmount = Number(input.amount);
  if (!Number.isFinite(unitAmount) || unitAmount <= 0) {
    throw new Error('Enter an amount greater than zero');
  }
  const quantity = Math.max(1, Math.floor(input.quantity ?? 1));
  const description = normalizeManualInvoiceDescription(input.description);
  const opts = invoiceOptionsFromPracticeContext(
    input.doctor,
    input.practice,
    undefined,
    input.practiceId,
  );
  const vatRate = opts.vatRate ?? SA_VAT_RATE;
  const subtotalExVat = unitAmount * quantity;
  const { total } = computeVatBreakdown(subtotalExVat, vatRate);
  const invoiceNumber = `INV-${Date.now().toString().slice(-8)}`;
  const now = new Date();
  const dueInDays = input.dueInDays ?? 30;
  const dueDate = new Date(now.getTime() + dueInDays * 24 * 60 * 60 * 1000);
  const paymentReference = `ANIXI-${invoiceNumber.replace(/\D/g, '').slice(-8) || Date.now().toString().slice(-8)}`;
  const icd10 = input.icd10Code?.trim();
  const icdEntry = icd10 ? COMMON_ICD10_CODES.find((c) => c.code === icd10) : undefined;

  const row = await djangoCreateInvoice({
    ...(input.practiceId ? { practiceId: input.practiceId } : {}),
    patientId: input.patientId,
    doctorId: input.doctorId,
    amountCents: Math.round(total * 100),
    currency: input.currency || 'ZAR',
    lineItems: [
      {
        description,
        quantity,
        amount: unitAmount,
        procedureCode: '0190',
        ...(icd10
          ? { icd10Code: icd10, icd10Description: icdEntry?.description }
          : {}),
      },
    ],
    status: 'sent',
    invoiceNumber,
    notes: input.notes,
    vatRate: opts.vatRate,
    vatNumber: opts.vatNumber,
    bhfPracticeNumber: input.bhfPracticeNumber ?? opts.bhfPracticeNumber,
    hpcsaNumber: opts.hpcsaNumber,
    metadata: {
      invoiceNumber,
      notes: input.notes,
      vatRate: opts.vatRate,
      vatNumber: opts.vatNumber,
      bhfPracticeNumber: input.bhfPracticeNumber ?? opts.bhfPracticeNumber,
      hpcsaNumber: opts.hpcsaNumber,
      bankDetailsNote: input.bankDetailsNote ?? opts.bankDetailsNote,
      diagnosisCodes: icd10 ? [icd10] : undefined,
      paymentReference,
      dueDate: dueDate.toISOString(),
      issuedAt: now.toISOString(),
    },
  });
  return mapDjangoInvoice(row, input.doctorId);
}

/** Clinic roster invoice (no appointment). */
export const createPracticeInvoice = async (
  input: ManualInvoiceFields & { practiceId: string },
): Promise<Invoice> => {
  if (!input.practiceId) {
    throw new Error('Practice is required');
  }
  return postManualInvoice(input);
};

/** Private practice invoice for an assigned patient (no appointment). */
export const createManualInvoice = async (input: ManualInvoiceFields): Promise<Invoice> =>
  postManualInvoice(input);

export const getInvoiceById = async (invoiceId: string): Promise<Invoice | null> => {
  if (!invoiceId) throw new Error('Invoice ID is required');
  if (isDjangoApiEnabled()) {
    const row = await djangoGetInvoice(invoiceId);
    if (!row) return null;
    return mapDjangoInvoice(row, String(row.doctorId ?? ''));
  }
  return null;
};

export const updateInvoiceStatus = async (
  invoiceId: string,
  status: InvoiceStatus,
): Promise<void> => {
  if (!invoiceId || !status) throw new Error('Invoice ID and status are required');
  if (isDjangoApiEnabled()) {
    await djangoPatchInvoice(invoiceId, { status });
    return;
  }
};

export const updateInvoiceRecord = async (
  invoiceId: string,
  patch: Partial<{
    lineItems: InvoiceLineItem[];
    notes: string;
    currency: string;
    dueDate: Date;
    status: InvoiceStatus;
  }>,
): Promise<Invoice> => {
  if (!invoiceId) throw new Error('Invoice ID is required');
  if (isDjangoApiEnabled()) {
    const row = await djangoPatchInvoice(invoiceId, {
      status: patch.status,
      lineItems: patch.lineItems,
      currency: patch.currency,
      metadata: patch.dueDate ? { dueDate: patch.dueDate.toISOString() } : undefined,
    });
    return mapDjangoInvoice(row, String(row.doctorId ?? ''));
  }
  const now = new Date();
  return {
    id: invoiceId,
    doctorId: '',
    patientId: '',
    appointmentId: '',
    invoiceNumber: '',
    status: patch.status || 'issued',
    currency: patch.currency || 'ZAR',
    lineItems: patch.lineItems || [],
    subtotalExVat: 0,
    vatAmount: 0,
    totalAmount: 0,
    issuedAt: now,
    createdAt: now,
    updatedAt: now,
  };
};

export const generateStatement = async (
  doctorId: string,
  patientId: string,
): Promise<{ invoices: Invoice[]; summary: { issued: number; outstanding: number; paid: number; total: number } }> => {
  if (!doctorId || !patientId) throw new Error('Doctor ID and Patient ID are required');

  const invoices = await getInvoicesByDoctor(doctorId, { patientId });

  const summary = {
    issued: invoices.filter((i) => i.status === 'issued').reduce((sum, i) => sum + i.totalAmount, 0),
    outstanding: invoices
      .filter((i) => i.status === 'outstanding')
      .reduce((sum, i) => sum + i.totalAmount, 0),
    paid: invoices.filter((i) => i.status === 'paid').reduce((sum, i) => sum + i.totalAmount, 0),
    total: invoices.reduce((sum, i) => sum + i.totalAmount, 0),
  };

  return { invoices, summary };
};

export const resendInvoice = async (invoiceId: string): Promise<void> => {
  if (!invoiceId) throw new Error('Invoice ID is required');
  const invoice = await getInvoiceById(invoiceId);
  if (!invoice) throw new Error('Invoice not found');

  const totalFormatted = invoice.totalAmount.toLocaleString('en-ZA', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  await sendPatientNotification(invoice.patientId, {
    type: 'invoice_resent',
    title: 'Invoice resent',
    body: `Invoice ${invoice.invoiceNumber} for R ${totalFormatted} has been resent.`,
    appointmentId: invoice.appointmentId,
    doctorId: invoice.doctorId,
  });

  await createDoctorNotification(invoice.doctorId, {
    type: 'system',
    title: 'Invoice resent',
    body: `Invoice ${invoice.invoiceNumber} was resent to the patient.`,
    appointmentId: invoice.appointmentId,
    invoiceId,
  }).catch((error) => {
    console.warn('[invoiceService] createDoctorNotification failed:', error);
  });
};

interface LocalInvoiceLineItem {
  description: string;
  amount: number;
  currency: string;
}

interface LocalInvoice {
  id: string;
  invoiceNumber: string;
  appointmentId?: string;
  patientName?: string;
  createdAt: string;
  status: 'pending' | 'paid' | 'issued' | 'outstanding';
  lineItems: LocalInvoiceLineItem[];
  total: number;
}

const STORAGE_KEY = 'anixi_invoices_v1';

const readAll = (): LocalInvoice[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as LocalInvoice[];
  } catch {
    return [];
  }
};

const writeAll = (items: LocalInvoice[]) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
};

export const createInvoiceLocal = (payload: {
  appointmentId?: string;
  patientName?: string;
  status?: 'pending' | 'paid' | 'issued' | 'outstanding';
  lineItems: LocalInvoiceLineItem[];
}): LocalInvoice => {
  const all = readAll();
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const invoiceNumber = `INV-${new Date().getFullYear().toString().slice(-2)}-${Math.floor(1000 + Math.random() * 9000)}`;
  const total = payload.lineItems.reduce((s, li) => s + (li.amount || 0), 0);
  const inv: LocalInvoice = {
    id,
    invoiceNumber,
    appointmentId: payload.appointmentId,
    patientName: payload.patientName,
    createdAt: new Date().toISOString(),
    status: payload.status || 'pending',
    lineItems: payload.lineItems,
    total,
  };
  all.unshift(inv);
  writeAll(all);
  return inv;
};

export const getLocalInvoice = (id: string): LocalInvoice | null => {
  const all = readAll();
  return all.find((i) => i.id === id) || null;
};

export const updateLocalInvoice = (id: string, patch: Partial<LocalInvoice>): LocalInvoice | null => {
  const all = readAll();
  const idx = all.findIndex((i) => i.id === id);
  if (idx === -1) return null;
  const updated: LocalInvoice = { ...all[idx], ...patch };
  if (patch.lineItems) {
    updated.total = patch.lineItems.reduce((s, li) => s + (li.amount || 0), 0);
  }
  all[idx] = updated;
  writeAll(all);
  return updated;
};

export const listLocalInvoices = (): LocalInvoice[] => readAll();

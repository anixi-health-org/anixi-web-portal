import type { jsPDF } from 'jspdf';
import type { Invoice, InvoiceLineItem } from '../types';
import type { DoctorLetterheadData } from './invoiceLetterhead';
import {
  PDF_BRAND,
  PDF_BRAND_SOFT,
  PDF_INK,
  PDF_MUTED,
  PDF_RULE,
  drawFooters,
  drawInfoBox,
  drawLetterhead,
  ensureSpace,
  type PdfLayout,
  type PdfLogo,
} from './pdfDocumentKit';
import type { PracticeBillingProfile } from './practiceBillingProfile';
import { SA_VAT_RATE, computeVatBreakdown } from './southAfrica';

export type SaClinicInvoicePdfContext = {
  medicalAidName?: string;
  medicalAidNumber?: string;
  medicalAidPlan?: string;
  patientIdNumber?: string;
  fileNumber?: string;
  billingProfile?: PracticeBillingProfile;
};

export const A4_LAYOUT: PdfLayout = { margin: 16, pageWidth: 210, pageHeight: 297 };

function fmtZAR(n: number): string {
  return `R ${n.toLocaleString('en-ZA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function fmtDate(d?: Date | string | null): string {
  if (!d) return '';
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-ZA', { day: '2-digit', month: 'short', year: 'numeric' });
}

/** Details column: tariff/NAPPI text as on clinic invoice samples (e.g. `0190 Consultation/visit`). */
export function formatSaClinicLineDetails(item: InvoiceLineItem): string {
  const { code, description } = splitLineCode(item);
  if (code && !code.startsWith('NAPPI')) return `${code} ${description}`;
  if (code) return `${description} Nappi ${code.replace(/^NAPPI\s*/, '')}`;
  return description;
}

/** Code column (tariff code, else NAPPI) and the description without it. */
export function splitLineCode(item: InvoiceLineItem): { code: string; description: string } {
  const desc = (item.description || 'Service').trim();
  const procedure = item.procedureCode?.trim() || (/^consultation(\/visit)?$/i.test(desc) ? '0190' : '');
  if (procedure) {
    return { code: procedure, description: /^consultation$/i.test(desc) ? 'Consultation/visit' : desc };
  }
  const nappi = item.nappiCode?.trim();
  if (nappi) return { code: `NAPPI ${nappi}`, description: desc };
  return { code: '', description: desc };
}

export function resolveSaClinicIcd10Cell(item: InvoiceLineItem, invoice: Invoice): string {
  const fromLine = item.icd10Code?.trim();
  if (fromLine) return fromLine;
  const fromInvoice = invoice.diagnosisCodes?.[0]?.trim();
  return fromInvoice || '';
}

/** Totals with VAT; amounts in the invoice win over recomputed ones. */
export function invoiceTotals(invoice: Invoice) {
  const vatRate = invoice.vatRate ?? SA_VAT_RATE;
  const subtotal =
    invoice.subtotalExVat ??
    invoice.lineItems.reduce((sum, item) => sum + item.amount * (item.quantity || 1), 0);
  const breakdown = computeVatBreakdown(subtotal, vatRate);
  const vat = invoice.vatAmount ?? breakdown.vatAmount;
  const total = invoice.totalAmount ?? breakdown.total;
  const paid = invoice.status === 'paid' || Boolean(invoice.paidAt) ? total : 0;
  return { vatRate, subtotal, vat, total, paid, balance: Math.max(0, total - paid) };
}

function statusLabel(invoice: Invoice): string {
  if (invoice.status === 'paid' || invoice.paidAt) return 'PAID';
  return 'PAYMENT DUE';
}

function drawTitleRow(doc: jsPDF, y: number, title: string, meta: [string, string][], layout: PdfLayout): number {
  const right = layout.pageWidth - layout.margin;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(...PDF_BRAND);
  doc.text(title, layout.margin, y + 6);
  let my = y;
  doc.setFontSize(9);
  for (const [label, value] of meta.filter(([, v]) => v)) {
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...PDF_MUTED);
    doc.text(label, right - 42, my, { align: 'right' });
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...PDF_INK);
    doc.text(value, right, my, { align: 'right' });
    my += 5;
  }
  return Math.max(y + 12, my + 2);
}

/** Professional SA practice invoice: letterhead, parties, tariff table, totals, payment details. */
export function renderInvoiceDocument(
  doc: jsPDF,
  invoice: Invoice,
  letterhead: DoctorLetterheadData,
  ctx: SaClinicInvoicePdfContext,
  logo: PdfLogo | null,
  layout: PdfLayout = A4_LAYOUT,
): void {
  const { margin, pageWidth } = layout;
  const right = pageWidth - margin;
  const width = right - margin;
  const totals = invoiceTotals(invoice);
  const vatNumber = ctx.billingProfile?.vatNumber?.trim() || invoice.vatNumber?.trim() || letterhead.vatNumber?.trim() || '';
  const lh: DoctorLetterheadData = { ...letterhead, vatNumber: vatNumber || undefined };

  let y = drawLetterhead(doc, lh, logo, layout);
  y = drawTitleRow(
    doc,
    y,
    vatNumber && totals.vatRate > 0 ? 'TAX INVOICE' : 'INVOICE',
    [
      ['Invoice no.', invoice.invoiceNumber],
      ['Date', fmtDate(invoice.issuedAt)],
      ['Due date', fmtDate(invoice.dueDate)],
      ['Status', statusLabel(invoice)],
    ],
    layout,
  );

  // Parties: patient, medical aid, treating practitioner.
  const colW = (width - 12) / 3;
  const patientName = invoice.patientName?.trim() || 'Patient';
  const hasAid = Boolean(ctx.medicalAidName?.trim() || ctx.medicalAidNumber?.trim());
  const bottoms = [
    drawInfoBox(doc, margin, y, colW, 'Bill to', [
      ['', patientName],
      ['ID no.', ctx.patientIdNumber],
      ['File no.', ctx.fileNumber],
    ]),
    drawInfoBox(
      doc,
      margin + colW + 6,
      y,
      colW,
      'Medical aid',
      hasAid
        ? [
            ['Scheme', ctx.medicalAidName],
            ['Plan', ctx.medicalAidPlan],
            ['Member no.', ctx.medicalAidNumber],
          ]
        : [['', 'Private patient']],
    ),
    drawInfoBox(doc, margin + (colW + 6) * 2, y, colW, 'Treating practitioner', [
      ['', invoice.doctorName?.trim() || letterhead.displayName],
      ['HPCSA', invoice.hpcsaNumber?.trim() || letterhead.licenseNumber],
      ['Practice no.', invoice.bhfPracticeNumber?.trim() || letterhead.practiceNumberBhf],
    ]),
  ];
  y = Math.max(...bottoms) + 6;

  // Line items.
  const cols = { date: margin + 2, code: margin + 25, desc: margin + 50, icd: margin + 122, qty: margin + 146, amount: right - 2 };
  const drawHeader = () => {
    doc.setFillColor(...PDF_BRAND);
    doc.rect(margin, y, width, 8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(255, 255, 255);
    doc.text('DATE', cols.date, y + 5.3);
    doc.text('CODE', cols.code, y + 5.3);
    doc.text('DESCRIPTION', cols.desc, y + 5.3);
    doc.text('ICD-10', cols.icd, y + 5.3);
    doc.text('QTY', cols.qty, y + 5.3, { align: 'center' });
    doc.text('AMOUNT', cols.amount, y + 5.3, { align: 'right' });
    y += 8;
  };
  drawHeader();
  const lineDate = fmtDate(invoice.issuedAt);
  invoice.lineItems.forEach((item, index) => {
    const { code, description } = splitLineCode(item);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    const descLines = doc.splitTextToSize(description, cols.icd - cols.desc - 4) as string[];
    const codeLines = doc.splitTextToSize(code, cols.desc - cols.code - 3) as string[];
    const rowH = Math.max(8, Math.max(descLines.length, codeLines.length) * 4 + 4);
    const nextY = ensureSpace(doc, y, rowH + 2, layout);
    if (nextY !== y) {
      y = nextY;
      drawHeader();
    }
    if (index % 2 === 0) {
      doc.setFillColor(248, 250, 249);
      doc.rect(margin, y, width, rowH, 'F');
    }
    doc.setTextColor(...PDF_INK);
    doc.text(lineDate, cols.date, y + 5.2);
    doc.text(codeLines, cols.code, y + 5.2);
    doc.text(descLines, cols.desc, y + 5.2);
    doc.text(resolveSaClinicIcd10Cell(item, invoice), cols.icd, y + 5.2);
    doc.text(String(item.quantity || 1), cols.qty, y + 5.2, { align: 'center' });
    doc.text(fmtZAR(item.amount * (item.quantity || 1)), cols.amount, y + 5.2, { align: 'right' });
    doc.setDrawColor(...PDF_RULE);
    doc.setLineWidth(0.2);
    doc.line(margin, y + rowH, right, y + rowH);
    y += rowH;
  });

  // Totals.
  y = ensureSpace(doc, y + 6, 40, layout);
  const totalsX = right - 78;
  const totalRow = (label: string, value: string, strong = false) => {
    doc.setFont('helvetica', strong ? 'bold' : 'normal');
    doc.setFontSize(strong ? 10 : 9);
    doc.setTextColor(...(strong ? PDF_INK : PDF_MUTED));
    doc.text(label, totalsX, y);
    doc.setTextColor(...PDF_INK);
    doc.text(value, right - 2, y, { align: 'right' });
    y += 5.6;
  };
  totalRow('Subtotal (excl. VAT)', fmtZAR(totals.subtotal));
  totalRow(totals.vatRate > 0 ? `VAT ${Math.round(totals.vatRate * 100)}%` : 'VAT', totals.vatRate > 0 ? fmtZAR(totals.vat) : 'Not charged');
  totalRow('Total', fmtZAR(totals.total), true);
  if (totals.paid > 0) totalRow(`Paid${invoice.paidAt ? ` ${fmtDate(invoice.paidAt)}` : ''}`, fmtZAR(totals.paid));
  y += 1;
  doc.setFillColor(...PDF_BRAND_SOFT);
  doc.rect(totalsX - 3, y - 4.5, right - totalsX + 3, 9, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...PDF_BRAND);
  doc.text('Balance due', totalsX, y + 1.5);
  doc.text(fmtZAR(totals.balance), right - 2, y + 1.5, { align: 'right' });
  y += 12;

  // Payment details.
  const bp = ctx.billingProfile ?? {};
  const bankRows: [string, string | undefined][] = [
    ['Bank', bp.bankName],
    ['Account holder', bp.accountHolder],
    ['Account no.', bp.accountNumber],
    ['Account type', bp.accountType],
    ['Branch', [bp.branchName, bp.branchCode].filter(Boolean).join(', ') || undefined],
    ['SWIFT / BIC', bp.swiftCode],
    ['Reference', invoice.paymentReference?.trim() || invoice.invoiceNumber],
  ];
  const hasBank = bankRows.slice(0, 6).some(([, v]) => v);
  if (hasBank || invoice.bankDetailsNote?.trim()) {
    y = ensureSpace(doc, y, 44, layout);
    doc.setDrawColor(...PDF_RULE);
    doc.setLineWidth(0.3);
    doc.line(margin, y - 4, right, y - 4);
    y = hasBank
      ? drawInfoBox(doc, margin, y + 2, width / 2, 'Payment details', bankRows)
      : drawInfoBox(doc, margin, y + 2, width, 'Payment details', [['', invoice.bankDetailsNote?.trim()]]);
    y += 4;
  }

  if (invoice.notes?.trim()) {
    y = ensureSpace(doc, y, 16, layout);
    drawInfoBox(doc, margin, y + 2, width, 'Notes', [['', invoice.notes.trim()]]);
  }

  drawFooters(
    doc,
    layout,
    [lh.practiceName || lh.displayName, vatNumber ? `VAT no. ${vatNumber}` : ''].filter(Boolean).join('  |  '),
    ctx.billingProfile?.documentFooter || letterhead.documentFooter,
  );
}

export type PrescriptionItemLine = { name: string; detail?: string };

export type PrescriptionPdfInput = {
  letterhead: DoctorLetterheadData;
  logo?: PdfLogo | null;
  patientName: string;
  patientIdNumber?: string;
  dateLabel: string;
  reference?: string;
  prescriberName: string;
  /** Structured medicines (standalone prescriptions). */
  items?: PrescriptionItemLine[];
  /** Free text (post-consult prescription) when there are no structured items. */
  content?: string;
  notes?: string;
  icd10Code?: string;
  nappiCode?: string;
  medicalAidName?: string;
  medicalAidNumber?: string;
  documentFooter?: string;
};

/** Professional SA prescription: letterhead, patient and prescriber, Rx list, signature. */
export function renderSaClinicPrescriptionPdf(doc: jsPDF, input: PrescriptionPdfInput, layout: PdfLayout = A4_LAYOUT): void {
  const { margin, pageWidth, pageHeight } = layout;
  const right = pageWidth - margin;
  const width = right - margin;

  let y = drawLetterhead(doc, input.letterhead, input.logo ?? null, layout);
  y = drawTitleRow(doc, y, 'PRESCRIPTION', [['Date', input.dateLabel], ['Reference', input.reference ?? '']], layout);

  const colW = (width - 6) / 2;
  const left = drawInfoBox(doc, margin, y, colW, 'Patient', [
    ['', input.patientName || 'Patient'],
    ['ID no.', input.patientIdNumber],
    ['Medical aid', input.medicalAidName],
    ['Member no.', input.medicalAidNumber],
  ]);
  const rightBottom = drawInfoBox(doc, margin + colW + 6, y, colW, 'Prescriber', [
    ['', input.prescriberName],
    ['HPCSA', input.letterhead.licenseNumber],
    ['Practice no.', input.letterhead.practiceNumberBhf],
  ]);
  y = Math.max(left, rightBottom) + 4;
  if (input.icd10Code?.trim() || input.nappiCode?.trim()) {
    y = drawInfoBox(doc, margin, y, width, 'Codes', [
      ['ICD-10', input.icd10Code?.trim()],
      ['NAPPI', input.nappiCode?.trim()],
    ]) + 2;
  }

  // Rx block.
  y += 2;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(...PDF_BRAND);
  doc.text('Rx', margin, y + 6);
  doc.setDrawColor(...PDF_RULE);
  doc.setLineWidth(0.3);
  doc.line(margin + 14, y + 3, right, y + 3);
  y += 14;

  const items = (input.items ?? []).filter((item) => item.name.trim());
  doc.setTextColor(...PDF_INK);
  if (items.length) {
    items.forEach((item, index) => {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      const nameLines = doc.splitTextToSize(`${index + 1}.  ${item.name.trim()}`, width - 4) as string[];
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      const detailLines = item.detail?.trim() ? (doc.splitTextToSize(item.detail.trim(), width - 12) as string[]) : [];
      y = ensureSpace(doc, y, nameLines.length * 5 + detailLines.length * 4.6 + 6, layout);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.text(nameLines, margin + 2, y);
      y += nameLines.length * 5;
      if (detailLines.length) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9.5);
        doc.setTextColor(...PDF_MUTED);
        doc.text(detailLines, margin + 8, y);
        doc.setTextColor(...PDF_INK);
        y += detailLines.length * 4.6;
      }
      y += 4;
    });
  } else {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    const body = (input.content ?? '').trim() || 'No medicines listed.';
    for (const paragraph of body.split(/\n+/)) {
      const lines = doc.splitTextToSize(paragraph, width - 4) as string[];
      y = ensureSpace(doc, y, lines.length * 5 + 3, layout);
      doc.text(lines, margin + 2, y);
      y += lines.length * 5 + 2;
    }
  }

  if (input.notes?.trim()) {
    y = ensureSpace(doc, y + 2, 16, layout);
    y = drawInfoBox(doc, margin, y, width, 'Instructions', [['', input.notes.trim()]]) + 2;
  }

  // Signature block, kept clear of the footer.
  let sigY = Math.max(y + 18, pageHeight - 52);
  if (sigY > pageHeight - 34) {
    doc.addPage();
    sigY = pageHeight - 52;
  }
  doc.setDrawColor(...PDF_MUTED);
  doc.setLineWidth(0.3);
  doc.line(margin, sigY, margin + 72, sigY);
  doc.line(right - 50, sigY, right, sigY);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...PDF_MUTED);
  doc.text('Signature', margin, sigY + 4);
  doc.text('Date', right - 50, sigY + 4);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...PDF_INK);
  doc.text(
    [input.prescriberName, input.letterhead.licenseNumber ? `HPCSA ${input.letterhead.licenseNumber}` : '']
      .filter(Boolean)
      .join(', '),
    margin,
    sigY + 8.5,
  );

  drawFooters(
    doc,
    layout,
    input.letterhead.practiceName || input.letterhead.displayName,
    input.documentFooter || input.letterhead.documentFooter,
  );
}

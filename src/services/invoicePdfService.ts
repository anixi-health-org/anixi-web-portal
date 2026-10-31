import jsPDF from 'jspdf';
import { Invoice } from '../types';
import { SA_VAT_RATE, computeVatBreakdown } from '../lib/southAfrica';
import { resolvePracticeLogoUrl } from '../lib/doctorAvatar';
import type { DoctorLetterheadData } from '../lib/invoiceLetterhead';
import {
  renderSaClinicInvoicePdf,
  type SaClinicInvoicePdfContext,
} from '../lib/saClinicDocumentPdf';
import { normalizeBillingProfile } from '../lib/practiceBillingProfile';
import type { Practice } from '../types';
import {
  djangoFetchDocumentUrl,
  djangoGetMe,
  djangoGetPatientChart,
  djangoResolveMediaUrl,
} from './djangoApiService';

export type { DoctorLetterheadData } from '../lib/invoiceLetterhead';
export {
  buildDoctorLetterheadFromUser,
  buildInvoiceLetterhead,
  buildPracticeLetterhead,
} from '../lib/invoiceLetterhead';

const BRAND_RGB: [number, number, number] = [66, 89, 80];
const BRAND_LIGHT_RGB: [number, number, number] = [238, 242, 240];
const MUTED_RGB: [number, number, number] = [100, 116, 139];
const INK_RGB: [number, number, number] = [30, 41, 59];

type LogoImage = { data: string; format: 'PNG' | 'JPEG'; width: number; height: number };

function fmtZAR(n: number): string {
  return `R ${n.toLocaleString('en-ZA', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtDate(d?: Date): string {
  if (!d) return '-';
  return new Date(d).toLocaleDateString('en-ZA', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function resolveLogoUrl(doctor: DoctorLetterheadData): string | undefined {
  return resolvePracticeLogoUrl(doctor.logoUrl, doctor.profileImageUrl);
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`${label} timed out after ${ms}ms`)),
      ms
    );
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  const chunks: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    let binary = '';
    for (let j = 0; j < chunk.length; j += 1) {
      binary += String.fromCharCode(chunk[j]!);
    }
    chunks.push(binary);
  }
  return btoa(chunks.join(''));
}

function detectImageFormat(bytes: Uint8Array): 'PNG' | 'JPEG' {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e) {
    return 'PNG';
  }
  return 'JPEG';
}

async function logoFromArrayBuffer(buffer: ArrayBuffer): Promise<LogoImage | null> {
  const bytes = new Uint8Array(buffer);
  if (!bytes.length) return null;
  const format = detectImageFormat(bytes);
  const mime = format === 'PNG' ? 'image/png' : 'image/jpeg';
  const dataUrl = `data:${mime};base64,${arrayBufferToBase64(buffer)}`;

  // Decode dimensions from a local blob, no CORS (bytes already in memory).
  try {
    const bitmap = await createImageBitmap(new Blob([new Uint8Array(buffer)], { type: mime }));
    const width = bitmap.width || 1;
    const height = bitmap.height || 1;
    bitmap.close();
    return { data: dataUrl, format, width, height };
  } catch {
    // jsPDF can still render without perfect dimensions
    return { data: dataUrl, format, width: 400, height: 400 };
  }
}

async function logoFromDataUrl(dataUrl: string): Promise<LogoImage | null> {
  if (!dataUrl.startsWith('data:image/')) return null;
  const format: 'PNG' | 'JPEG' = dataUrl.includes('image/png') ? 'PNG' : 'JPEG';
  try {
    const res = await fetch(dataUrl);
    const buffer = await res.arrayBuffer();
    const bitmap = await createImageBitmap(new Blob([buffer]));
    const width = bitmap.width || 1;
    const height = bitmap.height || 1;
    bitmap.close();
    return { data: dataUrl, format, width, height };
  } catch {
    return { data: dataUrl, format, width: 400, height: 400 };
  }
}

async function logoFromUrl(url: string): Promise<LogoImage | null> {
  const res = await withTimeout(fetch(url), 8000, `fetch logo ${url}`);
  if (!res.ok) return null;
  const buffer = await res.arrayBuffer();
  return logoFromArrayBuffer(buffer);
}

/**
 * Load practice logo for PDF via authenticated Storage getBytes (no CORS).
 * Never blocks PDF generation longer than ~10s.
 */
async function loadPracticeLogoForPdf(
  doctorId: string | undefined,
  logoUrl?: string,
  logoDataUrl?: string,
  options?: { skipDoctorLogoStore?: boolean }
): Promise<LogoImage | null> {
  const load = async () => {
    if (logoDataUrl) {
      const fromData = await logoFromDataUrl(logoDataUrl);
      if (fromData) return fromData;
    }

    const urls: string[] = [];
    if (logoUrl) {
      const resolved = await djangoResolveMediaUrl(logoUrl);
      if (resolved) urls.push(resolved);
      if (resolved !== logoUrl) urls.push(logoUrl);
    }
    if (doctorId && !options?.skipDoctorLogoStore) {
      const djangoLogo = await djangoFetchDocumentUrl(`doctor-logos/${doctorId}/logo.jpg`);
      if (djangoLogo) urls.push(djangoLogo);
    }

    const tried = new Set<string>();
    for (const url of urls) {
      if (!url || tried.has(url)) continue;
      tried.add(url);
      try {
        const logo = await logoFromUrl(url);
        if (logo) return logo;
      } catch (error) {
        console.warn('[invoicePdf] logo fetch miss:', url, error);
      }
    }

    return null;
  };

  try {
    return await withTimeout(load(), 10000, 'logo load');
  } catch (error) {
    console.warn('[invoicePdf] logo load skipped:', error);
    return null;
  }
}

/** Fit logo into a box while preserving aspect ratio. */
function fitLogoBox(
  naturalW: number,
  naturalH: number,
  maxW: number,
  maxH: number
): { w: number; h: number } {
  if (!naturalW || !naturalH) return { w: maxW, h: maxH };
  const ratio = naturalW / naturalH;
  let w = maxW;
  let h = w / ratio;
  if (h > maxH) {
    h = maxH;
    w = h * ratio;
  }
  return { w, h };
}

/** Public helper so the invoice page can pre-load the logo before PDF generation. */
export async function fetchPracticeLogoDataUrl(
  doctorId: string | undefined,
  logoUrl?: string | null,
  options?: { skipDoctorLogoStore?: boolean }
): Promise<string | undefined> {
  const logo = await loadPracticeLogoForPdf(
    doctorId,
    logoUrl?.trim() || undefined,
    undefined,
    options
  );
  return logo?.data;
}

/** Refresh letterhead from Django profile so PDF generation has current branding. */
async function enrichLetterhead(
  doctor: DoctorLetterheadData
): Promise<DoctorLetterheadData> {
  const doctorId = doctor.doctorId?.trim();
  if (!doctorId || doctor.resolved) return doctor;

  const lockPracticeBranding = doctor.brandingSource === 'practice';
  let logoUrl = doctor.logoUrl;
  let practiceName = doctor.practiceName;
  let specialty = doctor.specialty;
  let licenseNumber = doctor.licenseNumber;
  let practiceNumberBhf = doctor.practiceNumberBhf;
  let vatNumber = doctor.vatNumber;
  let phoneNumber = doctor.phoneNumber;
  let email = doctor.email;
  let officeAddress = doctor.officeAddress;
  let displayName = doctor.displayName;
  let profileImageUrl = doctor.profileImageUrl;

  try {
    const me = await withTimeout(djangoGetMe(), 5000, 'letterhead enrich');
    const profile = (me?.doctorProfile as Record<string, unknown> | undefined) ?? {};
    if (!lockPracticeBranding) {
      logoUrl = resolvePracticeLogoUrl(
        (profile.logoUrl as string | undefined) || logoUrl,
        (profile.profileImageUrl as string | undefined) || profileImageUrl,
      );
      practiceName = (profile.practiceName as string | undefined) || practiceName;
      practiceNumberBhf =
        (profile.practiceNumberBhf as string | undefined) ||
        (profile.practiceNumber as string | undefined) ||
        practiceNumberBhf;
      vatNumber = (profile.vatNumber as string | undefined) || vatNumber;
      officeAddress =
        (profile.officeAddress as string | undefined) ||
        (profile.practiceAddress as string | undefined) ||
        officeAddress;
      profileImageUrl = (profile.profileImageUrl as string | undefined) || profileImageUrl;
    }
    specialty =
      (profile.specialty as string | undefined) ||
      (profile.medicalSpecialty as string | undefined) ||
      specialty;
    licenseNumber =
      (profile.licenseNumber as string | undefined) ||
      (profile.hpcsaRegistrationNumber as string | undefined) ||
      licenseNumber;
    if (!lockPracticeBranding) {
      phoneNumber = (me?.phoneNumber as string | undefined) || phoneNumber;
      email = (me?.email as string | undefined) || email;
    }
    displayName = (me?.displayName as string | undefined) || displayName;
  } catch (error) {
    console.warn('[invoicePdf] enrich letterhead failed', error);
  }

  return {
    ...doctor,
    doctorId,
    displayName,
    specialty,
    licenseNumber,
    practiceNumberBhf,
    vatNumber,
    phoneNumber,
    email,
    officeAddress,
    logoUrl,
    profileImageUrl,
    practiceName,
    logoDataUrl: doctor.logoDataUrl,
    brandingSource: doctor.brandingSource,
  };
}

function pickMedicalAidFromChart(chart: Record<string, unknown> | null | undefined): {
  medicalAidName?: string;
  medicalAidNumber?: string;
} {
  if (!chart) return {};
  const profile =
    (chart.medicalProfile as Record<string, unknown> | undefined) ??
    (chart.profile as Record<string, unknown> | undefined);
  const medicalAid =
    (profile?.medicalAid as Record<string, unknown> | undefined) ??
    (chart.medicalAid as Record<string, unknown> | undefined);
  if (!medicalAid || typeof medicalAid !== 'object') return {};
  const provider = String(medicalAid.provider ?? medicalAid.schemeName ?? '').trim();
  const memberNumber = String(
    medicalAid.memberNumber ?? medicalAid.memberNo ?? medicalAid.number ?? '',
  ).trim();
  return {
    medicalAidName: provider || undefined,
    medicalAidNumber: memberNumber || undefined,
  };
}

/** VAT, banking, and patient medical aid for clinic invoice PDFs. */
export async function buildClinicInvoicePdfContext(
  practice: Practice | null | undefined,
  patientId?: string,
): Promise<SaClinicInvoicePdfContext> {
  const billingProfile = normalizeBillingProfile(practice?.billingProfile);
  const ctx: SaClinicInvoicePdfContext = { billingProfile };
  if (!patientId?.trim()) return ctx;
  try {
    const chart = await withTimeout(
      djangoGetPatientChart(patientId.trim()),
      5000,
      'patient chart for invoice',
    );
    return { ...ctx, ...pickMedicalAidFromChart(chart ?? undefined) };
  } catch (error) {
    console.warn('[invoicePdf] medical aid lookup skipped', error);
    return ctx;
  }
}

export async function generateInvoicePDF(
  invoice: Invoice,
  doctorInput: DoctorLetterheadData,
  pdfContext: SaClinicInvoicePdfContext = {},
): Promise<void> {
  const doctorEnriched = await enrichLetterhead(doctorInput);
  const billingProfile = pdfContext.billingProfile;
  const doctor: DoctorLetterheadData = {
    ...doctorEnriched,
    vatNumber:
      billingProfile?.vatNumber?.trim() ||
      doctorEnriched.vatNumber?.trim() ||
      undefined,
  };
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const PAGE_W = 210;
  const MARGIN = 18;
  const CONTENT_W = PAGE_W - MARGIN * 2;
  const RIGHT = PAGE_W - MARGIN;

  const practiceName = (doctor.practiceName || doctor.displayName).trim();
  const logoUrl = resolveLogoUrl(doctor);
  const logoImg = await loadPracticeLogoForPdf(
    doctor.brandingSource === 'practice' ? undefined : doctor.doctorId,
    logoUrl,
    doctor.logoDataUrl || doctorInput.logoDataUrl,
    { skipDoctorLogoStore: doctor.brandingSource === 'practice' }
  );

  // ── Letterhead ────────────────────────────────────────────────────────────
  const LOGO_MAX_W = 48;
  const LOGO_MAX_H = 32;
  let headerBottom = MARGIN;
  let textLeft = MARGIN;

  if (logoImg) {
    const box = fitLogoBox(logoImg.width, logoImg.height, LOGO_MAX_W, LOGO_MAX_H);
    doc.addImage(logoImg.data, logoImg.format, MARGIN, MARGIN, box.w, box.h);
    headerBottom = Math.max(headerBottom, MARGIN + box.h);
    textLeft = MARGIN + box.w + 6;
  }

  // Practice name sits with the logo as a true letterhead (left), details right.
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(logoImg ? 13 : 16);
  doc.setTextColor(...BRAND_RGB);
  if (logoImg) {
    doc.text(practiceName, textLeft, MARGIN + 8);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...MUTED_RGB);
    if (doctor.specialty) {
      doc.text(doctor.specialty, textLeft, MARGIN + 13);
    }
  } else {
    doc.text(practiceName, MARGIN, MARGIN + 7);
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED_RGB);

  const isPracticeBranding = doctor.brandingSource === 'practice';
  const infoLines = isPracticeBranding
    ? [
        doctor.practiceNumberBhf ? `BHF: ${doctor.practiceNumberBhf}` : '',
        doctor.officeAddress ?? '',
      ].filter(Boolean)
    : [
        !logoImg && doctor.displayName && doctor.displayName !== practiceName
          ? doctor.displayName
          : '',
        !logoImg ? doctor.specialty ?? '' : '',
        doctor.licenseNumber ? `HPCSA: ${doctor.licenseNumber}` : '',
        doctor.practiceNumberBhf ? `BHF: ${doctor.practiceNumberBhf}` : '',
        doctor.vatNumber ? `VAT: ${doctor.vatNumber}` : '',
        doctor.phoneNumber ? `Tel: ${doctor.phoneNumber}` : '',
        doctor.email ?? '',
        doctor.officeAddress ?? '',
      ].filter(Boolean);

  let ry = MARGIN + 5;
  for (const line of infoLines) {
    const wrapped = doc.splitTextToSize(line, 78) as string[];
    for (const w of wrapped) {
      doc.text(w, RIGHT, ry, { align: 'right' });
      ry += 4.2;
    }
  }
  headerBottom = Math.max(headerBottom, ry, MARGIN + (logoImg ? LOGO_MAX_H : 14)) + 4;

  doc.setDrawColor(...BRAND_RGB);
  doc.setLineWidth(0.7);
  doc.line(MARGIN, headerBottom, RIGHT, headerBottom);

  let y = headerBottom + 10;

  const useClinicTemplate =
    doctor.brandingSource === 'practice' || Boolean(invoice.practiceId);

  if (useClinicTemplate) {
    renderSaClinicInvoicePdf(doc, y, invoice, doctor, pdfContext, {
      margin: MARGIN,
      pageWidth: PAGE_W,
      contentWidth: CONTENT_W,
      right: RIGHT,
    });
    const FOOTER_Y = 285;
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(MARGIN, FOOTER_Y, RIGHT, FOOTER_Y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(148, 163, 184);
    doc.text(practiceName, MARGIN, FOOTER_Y + 4);
    doc.text(
      `Generated ${new Date().toLocaleDateString('en-ZA')}`,
      RIGHT,
      FOOTER_Y + 4,
      { align: 'right' },
    );
    doc.save(`${invoice.invoiceNumber}.pdf`);
    return;
  }

  // ── Title + status ────────────────────────────────────────────────────────
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(...BRAND_RGB);
  doc.text('INVOICE', MARGIN, y);

  const badgeLabel = (invoice.status || 'issued').toUpperCase();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  const badgeW = Math.max(doc.getTextWidth(badgeLabel) + 10, 22);
  doc.setFillColor(...BRAND_LIGHT_RGB);
  doc.roundedRect(RIGHT - badgeW, y - 6.5, badgeW, 8, 1.5, 1.5, 'F');
  doc.setTextColor(...BRAND_RGB);
  doc.text(badgeLabel, RIGHT - badgeW / 2, y - 1, { align: 'center' });

  y += 8;

  // ── Meta + bill-to ────────────────────────────────────────────────────────
  const metaLeft = MARGIN;
  const billLeft = MARGIN + CONTENT_W * 0.55;
  const metaTop = y;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...MUTED_RGB);
  doc.text('Invoice #', metaLeft, y);
  doc.setTextColor(...INK_RGB);
  doc.setFont('helvetica', 'bold');
  doc.text(invoice.invoiceNumber, metaLeft + 28, y);
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...MUTED_RGB);
  doc.text('Issued', metaLeft, y);
  doc.setTextColor(...INK_RGB);
  doc.text(fmtDate(invoice.issuedAt), metaLeft + 28, y);
  if (invoice.dueDate) {
    y += 5;
    doc.setTextColor(...MUTED_RGB);
    doc.text('Due', metaLeft, y);
    doc.setTextColor(...INK_RGB);
    doc.text(fmtDate(invoice.dueDate), metaLeft + 28, y);
  }
  if (invoice.paymentReference) {
    y += 5;
    doc.setTextColor(...MUTED_RGB);
    doc.text('Reference', metaLeft, y);
    doc.setTextColor(...INK_RGB);
    doc.setFont('helvetica', 'bold');
    doc.text(invoice.paymentReference, metaLeft + 28, y);
    doc.setFont('helvetica', 'normal');
  }

  const patientName =
    (invoice as Invoice & { patientName?: string }).patientName || 'Patient';
  let by = metaTop;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...MUTED_RGB);
  doc.text('BILL TO', billLeft, by);
  by += 5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...INK_RGB);
  doc.text(patientName, billLeft, by);

  y = Math.max(y, by) + 12;

  // ── Line items ────────────────────────────────────────────────────────────
  const COL_DESC = MARGIN;
  const COL_QTY = MARGIN + CONTENT_W * 0.68;
  const COL_AMT = RIGHT;
  const HEADER_H = 8;

  doc.setFillColor(...BRAND_RGB);
  doc.rect(MARGIN, y, CONTENT_W, HEADER_H, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(255, 255, 255);
  doc.text('Description', COL_DESC + 2.5, y + 5.5);
  doc.text('Qty', COL_QTY, y + 5.5, { align: 'center' });
  doc.text('Amount', COL_AMT - 2.5, y + 5.5, { align: 'right' });
  y += HEADER_H;

  invoice.lineItems.forEach((item, i) => {
    const descMaxW = COL_QTY - COL_DESC - 10;
    const primary = item.description || 'Service';
    const icd = item.icd10Code
      ? item.icd10Description
        ? `ICD-10: ${item.icd10Code}, ${item.icd10Description}`
        : `ICD-10: ${item.icd10Code}`
      : '';

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    const primaryLines = doc.splitTextToSize(primary, descMaxW) as string[];
    doc.setFontSize(8);
    const icdLines = icd
      ? (doc.splitTextToSize(icd, descMaxW) as string[])
      : [];
    const lineCount = primaryLines.length + icdLines.length;
    const rowH = Math.max(9, lineCount * 4.2 + 4);

    const fill: [number, number, number] =
      i % 2 === 0 ? [247, 250, 248] : [255, 255, 255];
    doc.setFillColor(...fill);
    doc.rect(MARGIN, y, CONTENT_W, rowH, 'F');

    let ty = y + 4.5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...INK_RGB);
    for (const line of primaryLines) {
      doc.text(line, COL_DESC + 2.5, ty);
      ty += 4.2;
    }
    if (icdLines.length) {
      doc.setFontSize(8);
      doc.setTextColor(...MUTED_RGB);
      for (const line of icdLines) {
        doc.text(line, COL_DESC + 2.5, ty);
        ty += 4;
      }
    }

    doc.setFontSize(9);
    doc.setTextColor(...INK_RGB);
    doc.text(String(item.quantity), COL_QTY, y + 5.5, { align: 'center' });
    doc.text(fmtZAR(item.amount * item.quantity), COL_AMT - 2.5, y + 5.5, {
      align: 'right',
    });

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.line(MARGIN, y + rowH, RIGHT, y + rowH);
    y += rowH;
  });

  y += 8;

  // ── Totals (two clear columns, no overlap) ───────────────────────────────
  const vatRate = invoice.vatRate ?? SA_VAT_RATE;
  const subtotalExVat =
    invoice.subtotalExVat ??
    invoice.lineItems.reduce((sum, item) => sum + item.amount * item.quantity, 0);
  const vatBreakdown = computeVatBreakdown(subtotalExVat, vatRate);
  const vatAmount = invoice.vatAmount ?? vatBreakdown.vatAmount;
  const totalIncl = invoice.totalAmount ?? vatBreakdown.total;
  const vatPctLabel = `${Math.round(vatRate * 100)}%`;

  const TOTALS_W = 78;
  const totalsLeft = RIGHT - TOTALS_W;
  const labelX = totalsLeft;
  const valueX = RIGHT;

  const drawTotalRow = (
    label: string,
    value: string,
    opts?: { bold?: boolean; size?: number; color?: [number, number, number] }
  ) => {
    doc.setFont('helvetica', opts?.bold ? 'bold' : 'normal');
    doc.setFontSize(opts?.size ?? 9);
    doc.setTextColor(...(opts?.color ?? MUTED_RGB));
    doc.text(label, labelX, y);
    doc.setTextColor(...(opts?.color ?? INK_RGB));
    doc.text(value, valueX, y, { align: 'right' });
    y += 6;
  };

  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.line(totalsLeft, y, RIGHT, y);
  y += 7;

  drawTotalRow('Subtotal (ex VAT)', fmtZAR(subtotalExVat));
  if (vatRate > 0) drawTotalRow(`VAT (${vatPctLabel})`, fmtZAR(vatAmount));

  // Separator sits between VAT and Total, keep clear of text baselines.
  y += 1;
  doc.setDrawColor(...BRAND_RGB);
  doc.setLineWidth(0.55);
  doc.line(totalsLeft, y, RIGHT, y);
  y += 6;

  drawTotalRow(vatRate > 0 ? 'Total (incl VAT)' : 'Total (no VAT charged)', fmtZAR(totalIncl), {
    bold: true,
    size: 11,
    color: BRAND_RGB,
  });

  if (invoice.paidAt) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(22, 163, 74);
    doc.text(`Paid on ${fmtDate(invoice.paidAt)}`, valueX, y, { align: 'right' });
    y += 6;
  }

  // ── Notes ─────────────────────────────────────────────────────────────────
  const noteSections: string[] = [];
  if (invoice.notes?.trim()) noteSections.push(invoice.notes.trim());
  if (invoice.paymentReference) {
    noteSections.push(`Payment reference: ${invoice.paymentReference}`);
  }
  if (invoice.bankDetailsNote?.trim()) {
    noteSections.push(invoice.bankDetailsNote.trim());
  }

  if (noteSections.length > 0) {
    y += 10;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...INK_RGB);
    doc.text('Notes', MARGIN, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...MUTED_RGB);
    for (const section of noteSections) {
      const noteLines = doc.splitTextToSize(section, CONTENT_W) as string[];
      doc.text(noteLines, MARGIN, y);
      y += noteLines.length * 4.2 + 3;
    }
  }

  // ── Footer ────────────────────────────────────────────────────────────────
  const FOOTER_Y = 285;
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.line(MARGIN, FOOTER_Y, RIGHT, FOOTER_Y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(148, 163, 184);
  doc.text(practiceName, MARGIN, FOOTER_Y + 4);
  doc.text(
    `Generated ${new Date().toLocaleDateString('en-ZA')}`,
    RIGHT,
    FOOTER_Y + 4,
    { align: 'right' }
  );

  doc.save(`${invoice.invoiceNumber}.pdf`);
}

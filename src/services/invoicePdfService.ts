import jsPDF from 'jspdf';
import { Invoice } from '../types';
import { resolvePracticeLogoUrl } from '../lib/doctorAvatar';
import type { DoctorLetterheadData } from '../lib/invoiceLetterhead';
import {
  A4_LAYOUT,
  renderInvoiceDocument,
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

type LogoImage = { data: string; format: 'PNG' | 'JPEG'; width: number; height: number };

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

/** Patient details for the invoice from the chart: medical aid, ID and file number. */
export function pickInvoicePatientFromChart(
  chart: Record<string, unknown> | null | undefined,
): Pick<SaClinicInvoicePdfContext, 'medicalAidName' | 'medicalAidNumber' | 'medicalAidPlan' | 'patientIdNumber' | 'fileNumber'> {
  if (!chart) return {};
  const profile =
    (chart.medicalProfile as Record<string, unknown> | undefined) ??
    (chart.profile as Record<string, unknown> | undefined) ??
    {};
  const nested =
    (profile.medicalAid as Record<string, unknown> | undefined) ??
    (chart.medicalAid as Record<string, unknown> | undefined) ??
    {};
  const text = (...values: unknown[]) => {
    for (const value of values) {
      if (typeof value === 'string' && value.trim()) return value.trim();
    }
    return undefined;
  };
  return {
    medicalAidName: text(profile.medicalSchemeName, nested.provider, nested.schemeName),
    medicalAidNumber: text(profile.memberNumber, nested.memberNumber, nested.memberNo, nested.number),
    medicalAidPlan: text(profile.planOption, nested.plan, nested.planOption),
    patientIdNumber: text(profile.idNumber),
    fileNumber: text(profile.fileNumber, profile.unichartChartId, profile.mrn),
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
    return { ...ctx, ...pickInvoicePatientFromChart(chart ?? undefined) };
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
  const enriched = await enrichLetterhead(doctorInput);
  const letterhead: DoctorLetterheadData = {
    ...enriched,
    vatNumber: pdfContext.billingProfile?.vatNumber?.trim() || enriched.vatNumber?.trim() || undefined,
  };
  const practiceBranded = letterhead.brandingSource === 'practice';
  const logo = await loadPracticeLogoForPdf(
    practiceBranded ? undefined : letterhead.doctorId,
    resolveLogoUrl(letterhead),
    letterhead.logoDataUrl || doctorInput.logoDataUrl,
    { skipDoctorLogoStore: practiceBranded || letterhead.resolved },
  );
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  renderInvoiceDocument(doc, invoice, letterhead, pdfContext, logo, A4_LAYOUT);
  doc.save(`${invoice.invoiceNumber}.pdf`);
}

/** Logo for a PDF from a data URL (the letterhead API sends one), with its natural size. */
export async function loadPdfLogo(dataUrl?: string | null): Promise<LogoImage | null> {
  return dataUrl ? logoFromDataUrl(dataUrl) : null;
}

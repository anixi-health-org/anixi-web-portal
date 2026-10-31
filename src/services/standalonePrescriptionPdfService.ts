import jsPDF from 'jspdf';
import { buildInvoiceLetterhead } from '../lib/invoiceLetterhead';
import { formatPrescriptionBody } from '../lib/prescriptionItems';
import { renderSaClinicPrescriptionPdf } from '../lib/saClinicDocumentPdf';
import type { Doctor, Practice } from '../types';
import type { StandalonePrescription } from './prescriptionService';
import { resolveDocumentLetterhead } from './letterheadService';

/**
 * PDF for a standalone (issued) prescription. Same SA clinic layout as the post-consult
 * script (renderSaClinicPrescriptionPdf) but driven by the prescription record, so the
 * prescriber printed is the one stored on the script, not whoever is signed in.
 */
export type StandalonePrescriptionPdfParams = {
  prescription: StandalonePrescription;
  /** Signed-in user; only used for letterhead details when they are the prescriber. */
  currentDoctor: Doctor | null;
  practice?: Practice | null;
  patientName: string;
  medicalAidName?: string;
  medicalAidNumber?: string;
};

function fileSafe(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

function dateLabel(iso: string | null): string {
  const date = iso ? new Date(iso) : null;
  if (!date || Number.isNaN(date.getTime())) return 'Not issued';
  return date.toLocaleDateString('en-ZA', { day: '2-digit', month: 'short', year: 'numeric' });
}

export async function buildStandalonePrescriptionPdf(
  params: StandalonePrescriptionPdfParams,
): Promise<{ doc: jsPDF; fileName: string }> {
  const { prescription } = params;
  const isOwnScript = !!params.currentDoctor && params.currentDoctor.id === prescription.prescriberId;
  const letterheadDoctor = isOwnScript ? params.currentDoctor : null;
  const prescriberName = prescription.prescriberName || letterheadDoctor?.displayName || 'Prescriber';

  // The prescriber's own letterhead if they uploaded one, else their clinic's.
  const { letterhead, logoDataUrl } = await resolveDocumentLetterhead({
    doctorId: prescription.prescriberId,
    practiceId: params.practice?.id,
    treatingClinicianName: prescriberName,
    fallback: buildInvoiceLetterhead({
      doctor: letterheadDoctor ?? undefined,
      practice: params.practice ?? undefined,
      treatingClinicianName: prescriberName,
    }),
  });

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 18;

  if (logoDataUrl) {
    try {
      const format = logoDataUrl.includes('image/png') ? 'PNG' : 'JPEG';
      doc.addImage(logoDataUrl, format, margin, margin, 40, 22);
    } catch {
      // letterhead text still renders
    }
  }

  renderSaClinicPrescriptionPdf(
    doc,
    {
      letterhead: { ...letterhead, logoDataUrl },
      patientName: params.patientName,
      appointmentDateLabel: dateLabel(prescription.issuedAt),
      prescriberName,
      content: formatPrescriptionBody(prescription.items, prescription.notes),
      icd10Code: prescription.icd10Codes.join(', ') || undefined,
      nappiCode: prescription.nappiCodes.join(', ') || undefined,
      medicalAidName: params.medicalAidName,
      medicalAidNumber: params.medicalAidNumber,
    },
    {
      margin: logoDataUrl ? margin + 26 : margin,
      pageWidth,
      pageHeight,
      contentWidth: pageWidth - margin * 2,
    },
  );

  const day = (prescription.issuedAt || new Date().toISOString()).split('T')[0];
  const fileName = `prescription-${fileSafe(params.patientName || 'patient')}-${day}.pdf`;
  return { doc, fileName };
}

export async function downloadStandalonePrescriptionPdf(params: StandalonePrescriptionPdfParams): Promise<void> {
  const { doc, fileName } = await buildStandalonePrescriptionPdf(params);
  doc.save(fileName);
}

export async function printStandalonePrescriptionPdf(params: StandalonePrescriptionPdfParams): Promise<void> {
  const { doc } = await buildStandalonePrescriptionPdf(params);
  doc.autoPrint();
  const url = doc.output('bloburl');
  window.open(String(url), '_blank', 'noopener');
}

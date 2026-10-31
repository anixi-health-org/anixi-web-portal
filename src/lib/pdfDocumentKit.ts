import type { jsPDF } from 'jspdf';
import type { DoctorLetterheadData } from './invoiceLetterhead';

/** Shared look for practice documents (invoices, prescriptions): one letterhead, one footer. */
export const PDF_INK: [number, number, number] = [15, 23, 42];
export const PDF_MUTED: [number, number, number] = [100, 116, 139];
export const PDF_BRAND: [number, number, number] = [26, 77, 77];
export const PDF_BRAND_SOFT: [number, number, number] = [236, 244, 241];
export const PDF_RULE: [number, number, number] = [226, 232, 240];

export type PdfLogo = { data: string; format: 'PNG' | 'JPEG'; width: number; height: number };

export type PdfLayout = { margin: number; pageWidth: number; pageHeight: number };

export type LetterheadLines = {
  title: string;
  subtitle?: string;
  registration?: string;
  addressLines: string[];
  contactLines: string[];
};

const LOGO_MAX_W = 42;
const LOGO_MAX_H = 24;

/** What prints in the letterhead, from the resolved letterhead data. Empty values are left out. */
export function letterheadLines(letterhead: DoctorLetterheadData): LetterheadLines {
  const title = (letterhead.practiceName || letterhead.displayName || 'Practice').trim();
  const doctorBranded = letterhead.brandingSource !== 'practice';
  const subtitleParts = [
    doctorBranded && letterhead.displayName && letterhead.displayName.trim() !== title ? letterhead.displayName.trim() : '',
    letterhead.specialty?.trim() ?? '',
  ].filter(Boolean);
  const registration = [
    letterhead.practiceNumberBhf?.trim() ? `Practice no. ${letterhead.practiceNumberBhf.trim()}` : '',
    doctorBranded && letterhead.licenseNumber?.trim() ? `HPCSA ${letterhead.licenseNumber.trim()}` : '',
  ]
    .filter(Boolean)
    .join('   ');
  const addressLines = (letterhead.officeAddress ?? '')
    .split(/\n|,(?=\s*[A-Za-z0-9])/)
    .map((part) => part.trim())
    .filter(Boolean)
    .slice(0, 4);
  const contactLines = [
    letterhead.phoneNumber?.trim() ? `Tel ${letterhead.phoneNumber.trim()}` : '',
    letterhead.email?.trim() ?? '',
    letterhead.website?.trim() ?? '',
    letterhead.vatNumber?.trim() ? `VAT no. ${letterhead.vatNumber.trim()}` : '',
  ].filter(Boolean);
  return { title, subtitle: subtitleParts.join(', ') || undefined, registration: registration || undefined, addressLines, contactLines };
}

export function fitLogo(logo: PdfLogo, maxW = LOGO_MAX_W, maxH = LOGO_MAX_H): { w: number; h: number } {
  if (!logo.width || !logo.height) return { w: maxW, h: maxH };
  const ratio = logo.width / logo.height;
  let w = maxW;
  let h = w / ratio;
  if (h > maxH) {
    h = maxH;
    w = h * ratio;
  }
  return { w, h };
}

/**
 * Letterhead: logo and practice name on the left, address and contact details on the right,
 * then a double rule. Returns the y position below it.
 */
export function drawLetterhead(
  doc: jsPDF,
  letterhead: DoctorLetterheadData,
  logo: PdfLogo | null,
  layout: PdfLayout,
): number {
  const { margin, pageWidth } = layout;
  const right = pageWidth - margin;
  const lines = letterheadLines(letterhead);
  let leftX = margin;
  let leftBottom = margin;

  if (logo) {
    const box = fitLogo(logo);
    try {
      doc.addImage(logo.data, logo.format, margin, margin, box.w, box.h);
      leftX = margin + box.w + 5;
      leftBottom = margin + box.h;
    } catch {
      // A broken image never blocks the document; the name still prints.
    }
  }

  const textWidth = right - leftX - 62;
  let ly = margin + 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(...PDF_BRAND);
  const titleLines = doc.splitTextToSize(lines.title, Math.max(textWidth, 60)) as string[];
  doc.text(titleLines, leftX, ly);
  ly += titleLines.length * 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...PDF_MUTED);
  if (lines.subtitle) {
    doc.text(lines.subtitle, leftX, ly);
    ly += 4.2;
  }
  if (lines.registration) {
    doc.setTextColor(...PDF_INK);
    doc.text(lines.registration, leftX, ly);
    ly += 4.2;
  }
  leftBottom = Math.max(leftBottom, ly - 2);

  let ry = margin + 3;
  doc.setFontSize(8);
  doc.setTextColor(...PDF_MUTED);
  for (const line of [...lines.addressLines, ...lines.contactLines]) {
    const wrapped = doc.splitTextToSize(line, 58) as string[];
    for (const part of wrapped) {
      doc.text(part, right, ry, { align: 'right' });
      ry += 3.8;
    }
  }

  const bottom = Math.max(leftBottom, ry - 2) + 4;
  doc.setDrawColor(...PDF_BRAND);
  doc.setLineWidth(0.8);
  doc.line(margin, bottom, right, bottom);
  doc.setLineWidth(0.2);
  doc.line(margin, bottom + 1.2, right, bottom + 1.2);
  return bottom + 9;
}

/** A labelled box of rows; rows without a value are skipped. Returns its bottom y. */
export function drawInfoBox(
  doc: jsPDF,
  x: number,
  y: number,
  width: number,
  heading: string,
  rows: [string, string | undefined | null][],
): number {
  const filled = rows.filter(([, value]) => value && String(value).trim());
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...PDF_BRAND);
  doc.text(heading.toUpperCase(), x, y);
  let cy = y + 5;
  doc.setFontSize(9);
  for (const [label, value] of filled) {
    const text = String(value).trim();
    if (label) {
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...PDF_MUTED);
      doc.text(label, x, cy);
      doc.setTextColor(...PDF_INK);
      const valueLines = doc.splitTextToSize(text, width - 30) as string[];
      doc.text(valueLines, x + 30, cy);
      cy += valueLines.length * 4.4;
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...PDF_INK);
      const valueLines = doc.splitTextToSize(text, width) as string[];
      doc.text(valueLines, x, cy);
      cy += valueLines.length * 4.6;
    }
  }
  return cy;
}

/** Footer on every page: practice line, optional footer text, and page numbers. */
export function drawFooters(doc: jsPDF, layout: PdfLayout, leftText: string, footerNote?: string): void {
  const { margin, pageWidth, pageHeight } = layout;
  const right = pageWidth - margin;
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    const y = pageHeight - 12;
    doc.setDrawColor(...PDF_RULE);
    doc.setLineWidth(0.3);
    doc.line(margin, y - 4, right, y - 4);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...PDF_MUTED);
    doc.text(leftText, margin, y);
    doc.text(`Page ${page} of ${pages}`, right, y, { align: 'right' });
    if (footerNote) {
      doc.text(doc.splitTextToSize(footerNote, right - margin - 30) as string[], margin, y + 3.6);
    }
  }
}

/** Start a new page when fewer than `needed` mm remain above the footer. */
export function ensureSpace(doc: jsPDF, y: number, needed: number, layout: PdfLayout): number {
  if (y + needed <= layout.pageHeight - 24) return y;
  doc.addPage();
  return layout.margin;
}

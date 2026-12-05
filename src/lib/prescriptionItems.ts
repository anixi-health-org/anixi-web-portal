/**
 * Pure helpers for standalone prescriptions (no React, no network).
 * Mirrors the server rules in anixi-backend apps/prescriptions/services/prescriptions.py.
 */

export const PRESCRIPTION_ITEM_FIELDS = [
  'name',
  'strength',
  'dose',
  'frequency',
  'duration',
  'quantity',
  'repeats',
  'instructions',
] as const;

export type PrescriptionItemField = (typeof PRESCRIPTION_ITEM_FIELDS)[number];
export type PrescriptionItem = Record<PrescriptionItemField, string>;

export const MAX_PRESCRIPTION_ITEMS = 30;
export const MAX_PRESCRIPTION_NAME_LENGTH = 255;

const ICD10_RE = /^[A-Z][0-9]{2}(\.[0-9A-Z]{1,4})?$/;
const NAPPI_RE = /^[0-9]{6,9}(-?[0-9]{1,3})?$/;

export function emptyPrescriptionItem(): PrescriptionItem {
  return {
    name: '',
    strength: '',
    dose: '',
    frequency: '',
    duration: '',
    quantity: '',
    repeats: '',
    instructions: '',
  };
}

export function updatePrescriptionItem(
  items: readonly PrescriptionItem[],
  index: number,
  field: PrescriptionItemField,
  value: string,
): PrescriptionItem[] {
  return items.map((item, i) => (i === index ? { ...item, [field]: value } : item));
}

export function removePrescriptionItem(items: readonly PrescriptionItem[], index: number): PrescriptionItem[] {
  return items.filter((_, i) => i !== index);
}

export function addPrescriptionItem(items: readonly PrescriptionItem[]): PrescriptionItem[] {
  if (items.length >= MAX_PRESCRIPTION_ITEMS) return [...items];
  return [...items, emptyPrescriptionItem()];
}

/** Lines that read as directions, not as a medicine. They attach to the medicine above them. */
const INSTRUCTION_LINE = /^(take|with|before|after|apply|use|avoid|do not|don't|then|if|until|sig\b|note\b|instructions?\b|repeat|return|continue|stop|follow|for\s+\d)/i;

/**
 * One medicine per non-empty line. The line becomes the medicine name (trimmed, capped).
 * A line that reads as a direction ("Take with food") is added to the instructions of the
 * medicine above it instead of becoming a medicine of its own. The full consult text is
 * stored separately as notes.
 */
export function itemsFromPrescriptionText(text: string): PrescriptionItem[] {
  const items: PrescriptionItem[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim().replace(/^[-*\u2022]\s*/, '');
    if (!line) continue;
    if (INSTRUCTION_LINE.test(line)) {
      const last = items[items.length - 1];
      if (last) {
        const instructions = last.instructions ? `${last.instructions} ${line}` : line;
        items[items.length - 1] = { ...last, instructions: instructions.slice(0, MAX_PRESCRIPTION_NAME_LENGTH) };
      }
      continue;
    }
    if (items.length >= MAX_PRESCRIPTION_ITEMS) break;
    items.push({
      ...emptyPrescriptionItem(),
      name: line.slice(0, MAX_PRESCRIPTION_NAME_LENGTH),
    });
  }
  return items;
}

function isBlankItem(item: PrescriptionItem): boolean {
  return PRESCRIPTION_ITEM_FIELDS.every((key) => !item[key].trim());
}

/** Trim every field and drop rows the doctor left completely empty. */
export function normalizePrescriptionItems(items: readonly PrescriptionItem[]): PrescriptionItem[] {
  return items
    .filter((item) => !isBlankItem(item))
    .map((item) => {
      const next = emptyPrescriptionItem();
      for (const key of PRESCRIPTION_ITEM_FIELDS) next[key] = (item[key] ?? '').trim();
      return next;
    });
}

/** Coerce an API row into a full item (missing keys become empty strings). */
export function toPrescriptionItem(raw: unknown): PrescriptionItem {
  const item = emptyPrescriptionItem();
  if (!raw || typeof raw !== 'object') return item;
  const source = raw as Record<string, unknown>;
  for (const key of PRESCRIPTION_ITEM_FIELDS) {
    const value = source[key];
    item[key] = typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '';
  }
  return item;
}

/** Split a free-typed code field ("I10, E11.9") into unique upper-case codes. */
export function parseCodeList(input: string): string[] {
  const out: string[] = [];
  for (const part of input.split(/[,;\s]+/)) {
    const code = part.trim().toUpperCase();
    if (code && !out.includes(code)) out.push(code);
  }
  return out;
}

export function invalidIcd10Codes(codes: readonly string[]): string[] {
  return codes.filter((code) => !ICD10_RE.test(code));
}

export function invalidNappiCodes(codes: readonly string[]): string[] {
  return codes.filter((code) => !NAPPI_RE.test(code));
}

export type PrescriptionValidation = { ok: true } | { ok: false; message: string };

/**
 * Client-side check before saving. `forIssue` also requires at least one medicine,
 * matching the server which refuses to issue an empty script.
 */
export function validatePrescriptionDraft(
  items: readonly PrescriptionItem[],
  icd10Input: string,
  nappiInput: string,
  forIssue: boolean,
): PrescriptionValidation {
  const rows = normalizePrescriptionItems(items);
  if (rows.length > MAX_PRESCRIPTION_ITEMS) {
    return { ok: false, message: `A prescription can hold at most ${MAX_PRESCRIPTION_ITEMS} medicines.` };
  }
  const missingName = rows.findIndex((row) => !row.name);
  if (missingName >= 0) {
    return { ok: false, message: `Medicine ${missingName + 1} needs a name.` };
  }
  if (forIssue && rows.length === 0) {
    return { ok: false, message: 'Add at least one medicine before issuing.' };
  }
  const badIcd = invalidIcd10Codes(parseCodeList(icd10Input));
  if (badIcd.length) return { ok: false, message: `Check ICD-10 code: ${badIcd.join(', ')}` };
  const badNappi = invalidNappiCodes(parseCodeList(nappiInput));
  if (badNappi.length) return { ok: false, message: `Check NAPPI code: ${badNappi.join(', ')}` };
  return { ok: true };
}

/** One printable line per medicine, e.g. "Amlodipine 5 mg: 1 tablet once daily for 30 days. Qty 30, 5 repeats." */
export function formatPrescriptionItemLine(item: PrescriptionItem): string {
  const head = [item.name, item.strength].map((s) => s.trim()).filter(Boolean).join(' ');
  const directions = [item.dose, item.frequency].map((s) => s.trim()).filter(Boolean).join(' ');
  const duration = item.duration.trim() ? `for ${item.duration.trim()}` : '';
  const sig = [directions, duration].filter(Boolean).join(' ');
  const supply = [
    item.quantity.trim() ? `Qty ${item.quantity.trim()}` : '',
    item.repeats.trim() ? `${item.repeats.trim()} ${item.repeats.trim() === '1' ? 'repeat' : 'repeats'}` : '',
  ]
    .filter(Boolean)
    .join(', ');
  let line = sig ? `${head}: ${sig}.` : `${head}.`;
  if (supply) line += ` ${supply}.`;
  if (item.instructions.trim()) line += ` ${item.instructions.trim()}`;
  return line.trim();
}

/** One medicine as the prescription PDF prints it: bold name and strength, then directions. */
export function prescriptionItemPdfLine(item: PrescriptionItem): { name: string; detail: string } {
  const name = [item.name, item.strength].map((s) => s.trim()).filter(Boolean).join(' ');
  const full = formatPrescriptionItemLine(item);
  const detail = full.startsWith(`${name}:`) ? full.slice(name.length + 1).trim() : full === `${name}.` ? '' : full;
  return { name, detail };
}

/** Body text for the PDF: numbered medicines, then optional clinician notes. */
export function formatPrescriptionBody(items: readonly PrescriptionItem[], notes?: string): string {
  const lines = normalizePrescriptionItems(items).map(
    (item, index) => `${index + 1}. ${formatPrescriptionItemLine(item)}`,
  );
  const trimmedNotes = (notes ?? '').trim();
  if (trimmedNotes) lines.push(`Notes: ${trimmedNotes}`);
  return lines.join('\n');
}

/** Short list summary, e.g. "Amlodipine 5 mg, Metformin +1 more". */
export function summarizePrescriptionItems(items: readonly PrescriptionItem[], maxNames = 2): string {
  const rows = normalizePrescriptionItems(items);
  if (rows.length === 0) return 'No medicines yet';
  const names = rows.slice(0, maxNames).map((row) => [row.name, row.strength].filter(Boolean).join(' '));
  const extra = rows.length - names.length;
  return extra > 0 ? `${names.join(', ')} +${extra} more` : names.join(', ');
}

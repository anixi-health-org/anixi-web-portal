/**
 * Prompts for the Ask Ayah buttons on clinic work screens. When a record is selected, the prompt
 * names it, so Ayah works on that record instead of the whole list. The ids also travel in
 * `pageContext.ids`.
 */

export const BILLING_CODES_PROMPT =
  'Suggest ICD-10 and billing codes from the visit record. Use suggest-billing-codes. Do not invent codes. Draft only.';

const LABS_RULES = 'Never invent values or say a result is safe or unsafe. Draft only; I confirm.';

export function labsAskPrompt(report: { id: string; patientName?: string | null } | null | undefined): string {
  if (!report) return `Review the open lab reports. ${LABS_RULES}`;
  const who = report.patientName ? ` for ${report.patientName}` : '';
  return `Review lab report ${report.id}${who}. ${LABS_RULES}`;
}

export function claimAskPrompt(claim: { invoiceId?: string | null; invoiceNumber?: string | null; claimId?: string | null }): string {
  const invoice = claim.invoiceNumber || claim.invoiceId;
  const target = claim.claimId
    ? `claim ${claim.claimId}${invoice ? ` (invoice ${invoice})` : ''}`
    : `invoice ${invoice}`;
  return `Suggest ICD-10 and billing codes for ${target} from the visit record. Use suggest-billing-codes. Do not invent codes. Draft only.`;
}

export const NURSING_PROMPT =
  'Summarise open nursing shifts and coverage gaps from the record. Do not invent hours. Draft only.';

export function shiftAskPrompt(shiftId: string): string {
  return `Check nursing shift ${shiftId}: who is booked, the hours, and any coverage gap around it. Do not invent hours. Draft only.`;
}

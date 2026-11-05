/** Human labels for scribe template specialty keys (API may also send specialtyLabels). */
export const SCRIBE_SPECIALTY_LABELS: Record<string, string> = {
  general_practice: 'General practice',
  psychiatry: 'Psychiatry',
  paediatrics: 'Paediatrics',
  obstetrics: 'Obstetrics',
  emergency_medicine: 'Emergency medicine',
  physiotherapy: 'Physiotherapy',
  dermatology: 'Dermatology',
  cardiology: 'Cardiology',
  dentistry: 'Dentistry',
  nursing: 'Nursing',
  surgery: 'Surgery',
};

export function scribeSpecialtyLabel(code: string, labels?: Record<string, string>): string {
  if (!code) return '';
  return labels?.[code] ?? SCRIBE_SPECIALTY_LABELS[code] ?? code.replace(/_/g, ' ');
}

/** Chronic care programmes the API tags appointments with (apps/appointments/services/care_programmes.py). */
export const CARE_PROGRAMME_LABELS: Record<string, string> = {
  hypertension: 'Hypertension',
  diabetes: 'Diabetes',
  hiv: 'HIV',
  tb: 'Tuberculosis',
  respiratory: 'Asthma and COPD',
  cardiac: 'Heart disease',
  kidney: 'Chronic kidney disease',
  lipids: 'High cholesterol',
  mental_health: 'Mental health',
  epilepsy: 'Epilepsy',
  thyroid: 'Thyroid',
};

export function careProgrammeLabel(id: string): string {
  return CARE_PROGRAMME_LABELS[id] ?? id.replace(/_/g, ' ');
}

export function normalizeCareProgrammes(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
}

/** Programmes present in a list, in catalogue order, with how many appointments each has. */
export function programmeCounts(
  appointments: readonly { careProgrammes?: string[] }[],
): { id: string; label: string; count: number }[] {
  const counts = new Map<string, number>();
  appointments.forEach((appt) => {
    (appt.careProgrammes ?? []).forEach((id) => counts.set(id, (counts.get(id) ?? 0) + 1));
  });
  const known = Object.keys(CARE_PROGRAMME_LABELS);
  return Array.from(counts.keys())
    .sort((a, b) => {
      const ai = known.indexOf(a);
      const bi = known.indexOf(b);
      return (ai < 0 ? known.length : ai) - (bi < 0 ? known.length : bi);
    })
    .map((id) => ({ id, label: careProgrammeLabel(id), count: counts.get(id) ?? 0 }));
}

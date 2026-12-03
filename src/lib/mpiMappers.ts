export type PatientIdentifier = {
  id: string;
  system: string;
  value: string;
  practiceId: string | null;
  issuer: string;
  active: boolean;
  createdAt: string | null;
};

export type DuplicatePair = {
  patientIds: string[];
  names: string[];
  reasons: string[];
};

export type MergePreview = {
  dryRun: boolean;
  wouldMove: Record<string, number>;
};

export type PatientMerge = {
  id: string;
  survivorId: string;
  duplicateId: string;
  reason: string;
  undone: boolean;
  mergedAt: string | null;
  undoneAt: string | null;
};

export function mapIdentifier(raw: Record<string, unknown>): PatientIdentifier {
  return {
    id: String(raw.id || ''),
    system: String(raw.system || ''),
    value: String(raw.value || ''),
    practiceId: raw.practiceId ? String(raw.practiceId) : null,
    issuer: String(raw.issuer || ''),
    active: raw.active !== false,
    createdAt: raw.createdAt ? String(raw.createdAt) : null,
  };
}

export function mapDuplicatePair(raw: Record<string, unknown>): DuplicatePair {
  const ids = Array.isArray(raw.patientIds) ? raw.patientIds.map(String) : [];
  const names = Array.isArray(raw.names) ? raw.names.map(String) : [];
  const reasons = Array.isArray(raw.reasons)
    ? raw.reasons.map(String)
    : raw.reason
      ? [String(raw.reason)]
      : [];
  return {
    patientIds: ids,
    names,
    reasons,
  };
}

export function mapMerge(raw: Record<string, unknown>): PatientMerge {
  return {
    id: String(raw.id || ''),
    survivorId: String(raw.survivorId || ''),
    duplicateId: String(raw.duplicateId || ''),
    reason: String(raw.reason || ''),
    undone: Boolean(raw.undoneAt),
    mergedAt: raw.mergedAt ? String(raw.mergedAt) : null,
    undoneAt: raw.undoneAt ? String(raw.undoneAt) : null,
  };
}

export function identifierLabel(system: string): string {
  switch (system) {
    case 'practice_mrn':
      return 'Clinic file number (MRN)';
    case 'national_id':
      return 'National ID';
    case 'passport':
      return 'Passport';
    case 'medical_aid':
      return 'Medical aid number';
    case 'legacy_chart':
      return 'Older chart number';
    default:
      return system;
  }
}

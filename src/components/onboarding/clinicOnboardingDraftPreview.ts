import type { DoctorAgentDraft } from '../../services/askAnixiService';

export type ClinicDetailsPreview = {
  name: string;
  location: string;
  timezone: string;
  pendingApproval: boolean;
};

export type ClinicDetailsFormSlice = {
  name?: string;
  tradingName?: string;
  timezone?: string;
  locationName?: string;
  locationAddress?: string;
  bhfPracticeNumber?: string;
};

export function clinicDetailsFromDraft(draft: DoctorAgentDraft | undefined): ClinicDetailsFormSlice | null {
  const payload = draft?.payload;
  if (!payload || payload.step !== 'clinic_details') return null;
  const slice: ClinicDetailsFormSlice = {};
  if (typeof payload.name === 'string' && payload.name.trim()) slice.name = payload.name.trim();
  if (typeof payload.tradingName === 'string' && payload.tradingName.trim()) {
    slice.tradingName = payload.tradingName.trim();
  }
  if (typeof payload.timezone === 'string' && payload.timezone.trim()) {
    slice.timezone = payload.timezone.trim();
  }
  if (typeof payload.locationName === 'string' && payload.locationName.trim()) {
    slice.locationName = payload.locationName.trim();
  }
  if (typeof payload.locationAddress === 'string' && payload.locationAddress.trim()) {
    slice.locationAddress = payload.locationAddress.trim();
  }
  if (typeof payload.bhfPracticeNumber === 'string' && payload.bhfPracticeNumber.trim()) {
    slice.bhfPracticeNumber = payload.bhfPracticeNumber.trim();
  }
  return Object.keys(slice).length > 0 ? slice : null;
}

export function clinicDetailsPreviewFromDraft(
  draft: DoctorAgentDraft | undefined,
  fallback: { name: string; location: string; timezone: string },
): ClinicDetailsPreview {
  const payload = draft?.payload;
  if (!payload || payload.step !== 'clinic_details') {
    return { ...fallback, pendingApproval: false };
  }
  const name = String(payload.name || fallback.name || '').trim();
  const timezone = String(payload.timezone || fallback.timezone || '').trim();
  const location =
    String(payload.locationAddress || payload.locationName || fallback.location || '').trim() ||
    fallback.location;
  return {
    name: name || '-',
    location: location || '-',
    timezone: timezone || '-',
    pendingApproval: true,
  };
}

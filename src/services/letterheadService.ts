import {
  letterheadFromApi,
  type ApiLetterhead,
  type DoctorLetterheadData,
} from '../lib/invoiceLetterhead';
import { djangoRequest, isDjangoApiEnabled } from './djangoApiService';
import { fetchPracticeLogoDataUrl } from './invoicePdfService';

/**
 * Letterhead for a document written by `doctorId`: the doctor's own when they uploaded a
 * logo, otherwise their clinic's. Falls back to the locally built letterhead when the API
 * cannot be reached, so a PDF is never blocked.
 */
export async function resolveDocumentLetterhead(params: {
  doctorId?: string | null;
  practiceId?: string | null;
  treatingClinicianName?: string;
  fallback: DoctorLetterheadData;
}): Promise<{ letterhead: DoctorLetterheadData; logoDataUrl?: string }> {
  const doctorId = params.doctorId?.trim();
  if (doctorId && isDjangoApiEnabled()) {
    try {
      const query = new URLSearchParams({ doctorId });
      if (params.practiceId) query.set('practiceId', params.practiceId);
      const row = await djangoRequest<ApiLetterhead>(`/api/v1/practices/letterhead/?${query.toString()}`);
      const letterhead = letterheadFromApi(row, params.treatingClinicianName);
      // The API embeds the logo; fetching it from S3 in the browser fails without CORS.
      const logoDataUrl =
        letterhead.logoDataUrl ||
        (await fetchPracticeLogoDataUrl(undefined, letterhead.logoUrl, { skipDoctorLogoStore: true }));
      return { letterhead, logoDataUrl };
    } catch (error) {
      console.warn('[letterhead] using local letterhead', error);
    }
  }
  const { fallback } = params;
  const practiceBranded = fallback.brandingSource === 'practice';
  const logoDataUrl = await fetchPracticeLogoDataUrl(
    practiceBranded ? undefined : fallback.doctorId,
    fallback.logoUrl,
    { skipDoctorLogoStore: practiceBranded },
  );
  return { letterhead: fallback, logoDataUrl };
}

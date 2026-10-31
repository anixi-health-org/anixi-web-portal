import { djangoRequest, djangoUploadDocument, djangoResolveMediaUrl } from './djangoApiService';
import type { CommunityContent, CommunityContentInput, CommunityOption } from '../lib/communityContent';

const base = (practiceId: string) => `/api/v1/community/practices/${encodeURIComponent(practiceId)}/content/`;

export async function listPracticeContent(
  practiceId: string,
): Promise<{ items: CommunityContent[]; communities: CommunityOption[] }> {
  return djangoRequest(base(practiceId));
}

export async function createPracticeContent(practiceId: string, input: CommunityContentInput): Promise<CommunityContent> {
  return djangoRequest(base(practiceId), { method: 'POST', body: input });
}

export async function updatePracticeContent(
  practiceId: string,
  contentId: string,
  input: Partial<CommunityContentInput>,
): Promise<CommunityContent> {
  return djangoRequest(`${base(practiceId)}${encodeURIComponent(contentId)}/`, { method: 'PATCH', body: input });
}

export async function deletePracticeContent(practiceId: string, contentId: string): Promise<void> {
  await djangoRequest(`${base(practiceId)}${encodeURIComponent(contentId)}/`, { method: 'DELETE' });
}

/** Upload a post image; returns the URL the app shows (community media is readable in the feed). */
export async function uploadContentImage(file: File): Promise<string> {
  const uploaded = await djangoUploadDocument(file, 'community-post', file.name || 'image.jpg');
  return (await djangoResolveMediaUrl(uploaded.url)) ?? uploaded.url;
}

/** Clinic content for the app's patient communities (pure helpers, mirrors the server rules). */

export type CommunityContentType = 'article' | 'image';
export type CommunityContentStatus = 'Draft' | 'Published';

export type CommunityOption = { id: string; label: string };

export type CommunityContent = {
  id: string;
  title: string;
  body: string;
  contentType: CommunityContentType;
  mediaUrl: string;
  communities: string[];
  status: CommunityContentStatus;
  publishedAt: string | null;
  likes: number;
  comments: number;
  createdAt: string;
  updatedAt: string;
};

export type CommunityContentInput = {
  title: string;
  body: string;
  contentType: CommunityContentType;
  mediaUrl: string;
  communities: string[];
  status: CommunityContentStatus;
};

export const TITLE_MAX = 160;
export const BODY_MAX = 6000;

export function emptyContentInput(): CommunityContentInput {
  return { title: '', body: '', contentType: 'article', mediaUrl: '', communities: [], status: 'Draft' };
}

export function inputFromContent(item: CommunityContent): CommunityContentInput {
  return {
    title: item.title,
    body: item.body,
    contentType: item.contentType,
    mediaUrl: item.mediaUrl,
    communities: [...item.communities],
    status: item.status,
  };
}

/** Problems that stop saving (draft) or publishing; empty when the draft is fine. */
export function contentProblems(input: CommunityContentInput, publishing: boolean): string[] {
  const problems: string[] = [];
  const title = input.title.trim();
  if (!title) problems.push('Add a title.');
  if (title.length > TITLE_MAX) problems.push(`Keep the title under ${TITLE_MAX} characters.`);
  if (input.body.trim().length > BODY_MAX) problems.push(`Keep the text under ${BODY_MAX} characters.`);
  if (publishing) {
    if (!input.communities.length) problems.push('Choose at least one community to publish to.');
    if (input.contentType === 'article' && !input.body.trim()) problems.push('Write the article before publishing.');
    if (input.contentType === 'image' && !input.mediaUrl) problems.push('Add the image before publishing.');
  }
  return problems;
}

export function extractHashtags(text: string): string[] {
  const tags = text.match(/#[\p{L}\p{N}][\p{L}\p{N}_]*/gu) ?? [];
  return Array.from(new Set(tags.map((tag) => tag.slice(1).toLowerCase())));
}

export function isDirty(a: CommunityContentInput, b: CommunityContentInput): boolean {
  return (
    a.title !== b.title ||
    a.body !== b.body ||
    a.contentType !== b.contentType ||
    a.mediaUrl !== b.mediaUrl ||
    a.communities.join('|') !== b.communities.join('|')
  );
}

export function communityLabels(ids: readonly string[], options: readonly CommunityOption[]): string[] {
  return ids.map((id) => options.find((option) => option.id === id)?.label ?? id);
}

export function filterContent(
  items: readonly CommunityContent[],
  filter: 'all' | 'draft' | 'published',
): CommunityContent[] {
  if (filter === 'all') return [...items];
  return items.filter((item) => (filter === 'published' ? item.status === 'Published' : item.status === 'Draft'));
}

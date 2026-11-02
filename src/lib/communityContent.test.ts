import {
  communityLabels,
  contentProblems,
  emptyContentInput,
  extractHashtags,
  filterContent,
  isDirty,
  type CommunityContent,
} from './communityContent';

describe('contentProblems', () => {
  it('only needs a title to save a draft', () => {
    expect(contentProblems({ ...emptyContentInput(), title: 'Eating well' }, false)).toEqual([]);
    expect(contentProblems(emptyContentInput(), false)).toEqual(['Add a title.']);
  });

  it('needs text and a community to publish an article', () => {
    expect(contentProblems({ ...emptyContentInput(), title: 'Eating well' }, true)).toEqual([
      'Choose at least one community to publish to.',
      'Write the article before publishing.',
    ]);
  });

  it('needs the image to publish an image post', () => {
    expect(
      contentProblems({ ...emptyContentInput(), title: 'Walk group', contentType: 'image', communities: ['Diabetes'] }, true),
    ).toEqual(['Add the image before publishing.']);
  });
});

describe('content helpers', () => {
  it('finds hashtags once, lowercased', () => {
    expect(extractHashtags('Walk daily #Diabetes #walk #diabetes')).toEqual(['diabetes', 'walk']);
  });

  it('notices unsaved changes', () => {
    const base = { ...emptyContentInput(), title: 'A' };
    expect(isDirty(base, { ...base })).toBe(false);
    expect(isDirty(base, { ...base, communities: ['HIV'] })).toBe(true);
  });

  it('labels communities and filters by status', () => {
    expect(communityLabels(['HIV', 'X'], [{ id: 'HIV', label: 'HIV / AIDS' }])).toEqual(['HIV / AIDS', 'X']);
    const items = [{ status: 'Draft' }, { status: 'Published' }] as CommunityContent[];
    expect(filterContent(items, 'published')).toHaveLength(1);
    expect(filterContent(items, 'draft')).toHaveLength(1);
    expect(filterContent(items, 'all')).toHaveLength(2);
  });
});

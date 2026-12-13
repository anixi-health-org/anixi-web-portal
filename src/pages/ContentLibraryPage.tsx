import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  BookOpenIcon,
  ChatBubbleLeftIcon,
  DocumentTextIcon,
  HeartIcon,
  MegaphoneIcon,
  PhotoIcon,
  PlusIcon,
} from '@heroicons/react/24/outline';
import { useAuth } from '../hooks/useAuth';
import { PageHeader, PageShell } from '../components/page-layout';
import { Card, CardContent } from '../components/ui/Card';
import { Toast } from '../components/ui/Toast';
import { ContentDraftEditor } from '../components/content/ContentDraftEditor';
import {
  communityLabels,
  filterContent,
  type CommunityContent,
  type CommunityContentInput,
  type CommunityOption,
} from '../lib/communityContent';
import {
  createPracticeContent,
  deletePracticeContent,
  listPracticeContent,
  updatePracticeContent,
} from '../services/practiceContentService';

type Filter = 'all' | 'published' | 'draft';

function updatedLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' });
}

/**
 * Content library: the practice's posts for the Anixi app's patient communities.
 * Gated by manageContent (ContentPermissionRoute); the API enforces the same rule.
 */
type Props = { embedded?: boolean };

export const ContentLibraryPage: React.FC<Props> = ({ embedded = false }) => {
  const location = useLocation();
  const { practiceSession } = useAuth();
  const practiceId = practiceSession?.practice?.id;
  const practiceName = (practiceSession?.practice?.tradingName || practiceSession?.practice?.name || 'Your practice').trim();
  const shareHref = location.pathname.startsWith('/clinic') ? '/clinic/share' : '/share-anixi';

  const [items, setItems] = useState<CommunityContent[]>([]);
  const [communities, setCommunities] = useState<CommunityOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<CommunityContent | null>(null);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const load = useCallback(async () => {
    if (!practiceId) return;
    setLoading(true);
    setLoadError(null);
    try {
      const data = await listPracticeContent(practiceId);
      setItems(data.items);
      setCommunities(data.communities);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Content did not load.');
    } finally {
      setLoading(false);
    }
  }, [practiceId]);

  useEffect(() => {
    void load();
  }, [load]);

  const visible = useMemo(() => filterContent(items, filter), [items, filter]);
  const publishedCount = items.filter((item) => item.status === 'Published').length;

  const openNew = () => {
    setEditing(null);
    setEditorError(null);
    setEditorOpen(true);
  };

  const openEdit = (item: CommunityContent, reason: string | null = null) => {
    setToast(null);
    setEditing(item);
    setEditorError(reason);
    setEditorOpen(true);
  };

  const closeEditor = () => {
    setEditorOpen(false);
    setEditing(null);
    setEditorError(null);
  };

  const saveFromModal = async (input: CommunityContentInput) => {
    if (!practiceId) throw new Error('Your practice did not load. Refresh the page.');
    const saved = editing
      ? await updatePracticeContent(practiceId, editing.id, input)
      : await createPracticeContent(practiceId, input);
    setItems((current) => [saved, ...current.filter((item) => item.id !== saved.id)]);
    closeEditor();
    setToast({
      type: 'success',
      message:
        saved.status === 'Published'
          ? `Published to ${communityLabels(saved.communities, communities).join(', ')}.`
          : 'Draft saved.',
    });
  };

  const setStatus = async (item: CommunityContent, status: 'Draft' | 'Published') => {
    if (!practiceId) return;
    if (status === 'Published' && !window.confirm(`Publish "${item.title}" to patients in the app?`)) return;
    setBusyId(item.id);
    try {
      const saved = await updatePracticeContent(practiceId, item.id, { status });
      setItems((current) => current.map((row) => (row.id === saved.id ? saved : row)));
      setToast({ type: 'success', message: status === 'Published' ? 'Published.' : 'Moved back to drafts.' });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'That did not work. Try again.';
      // Publishing an incomplete draft fails on the server; open it, with the reason, to finish it.
      if (status === 'Published') openEdit(item, message);
      else setToast({ type: 'error', message });
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (item: CommunityContent) => {
    if (!practiceId || !window.confirm(`Delete the draft "${item.title}"? This cannot be undone.`)) return;
    setBusyId(item.id);
    try {
      await deletePracticeContent(practiceId, item.id);
      setItems((current) => current.filter((row) => row.id !== item.id));
      setToast({ type: 'success', message: 'Draft deleted.' });
    } catch (err) {
      setToast({ type: 'error', message: err instanceof Error ? err.message : 'The draft was not deleted.' });
    } finally {
      setBusyId(null);
    }
  };

  const newContentButton = (
    <button
      type="button"
      onClick={openNew}
      disabled={!practiceId || loading}
      className="inline-flex items-center gap-2 rounded-full bg-anixi-green px-5 py-2.5 text-sm font-semibold text-white hover:bg-anixi-green/90 disabled:opacity-50"
    >
      <PlusIcon className="h-4 w-4" />
      New content
    </button>
  );

  if (editorOpen) {
    const editor = (
      <>
        {toast ? <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} /> : null}
        <ContentDraftEditor
          practiceName={practiceName}
          communities={communities}
          editing={editing}
          initialError={editorError}
          onCancel={closeEditor}
          onSave={saveFromModal}
        />
      </>
    );
    if (embedded) return editor;
    return (
      <PageShell maxWidth="full" className="flex min-h-0 flex-1 flex-col py-6 sm:py-8">
        {editor}
      </PageShell>
    );
  }

  const listBody = (
    <>
      {toast ? <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} /> : null}
      {embedded ? (
        <div className="mb-5 flex justify-end">{newContentButton}</div>
      ) : (
        <PageHeader
          title="Content library"
          description="Write articles and image posts for the patient communities in the Anixi app. Posts appear as your practice."
          actions={newContentButton}
        />
      )}

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Card className="!rounded-2xl !border-[var(--glass-edge)] !shadow-[var(--glass-shadow-soft)]">
          <CardContent className="flex items-center gap-3 !px-4 !py-4">
            <BookOpenIcon className="h-8 w-8 text-anixi-green" />
            <div>
              <p className="text-2xl font-semibold text-[#0E2340]">{loading ? '-' : items.length}</p>
              <p className="text-sm text-[#72829B]">Total items</p>
            </div>
          </CardContent>
        </Card>
        <Card className="!rounded-2xl !border-[var(--glass-edge)] !shadow-[var(--glass-shadow-soft)]">
          <CardContent className="flex items-center gap-3 !px-4 !py-4">
            <DocumentTextIcon className="h-8 w-8 text-anixi-green" />
            <div>
              <p className="text-2xl font-semibold text-[#0E2340]">{loading ? '-' : publishedCount}</p>
              <p className="text-sm text-[#72829B]">Published</p>
            </div>
          </CardContent>
        </Card>
        <Card className="!rounded-2xl !border-[var(--glass-edge)] !shadow-[var(--glass-shadow-soft)]">
          <CardContent className="flex items-center gap-3 !px-4 !py-4">
            <MegaphoneIcon className="h-8 w-8 text-anixi-green" />
            <div>
              <p className="text-sm font-medium text-[#0E2340]">Share Anixi</p>
              <Link to={shareHref} className="text-sm text-anixi-green underline">
                Open referral tools
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="mb-4 flex gap-2">
        {(['all', 'published', 'draft'] as const).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold capitalize ${
              filter === key ? 'bg-anixi-green text-white' : 'border border-gray-200 bg-white text-gray-600'
            }`}
          >
            {key === 'draft' ? 'Drafts' : key}
          </button>
        ))}
      </div>

      {loadError ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {loadError}{' '}
          <button type="button" onClick={() => void load()} className="font-semibold underline">
            Try again
          </button>
        </div>
      ) : loading ? (
        <p className="rounded-2xl border border-[#E4EAF2] bg-white p-6 text-sm text-[#72829B]">Loading content…</p>
      ) : (
        <ul className="space-y-3">
          {visible.map((item) => (
            <li
              key={item.id}
              className="clinic-panel-pad flex flex-col gap-3 !p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <button type="button" onClick={() => openEdit(item)} className="flex min-w-0 flex-1 gap-3 text-left">
                {item.contentType === 'image' && item.mediaUrl ? (
                  <img
                    src={item.mediaUrl}
                    alt=""
                    width={56}
                    height={56}
                    loading="lazy"
                    decoding="async"
                    className="h-14 w-14 shrink-0 rounded-lg object-cover"
                  />
                ) : (
                  <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-[#f4faf7]">
                    {item.contentType === 'image' ? (
                      <PhotoIcon className="h-6 w-6 text-anixi-green" />
                    ) : (
                      <DocumentTextIcon className="h-6 w-6 text-anixi-green" />
                    )}
                  </span>
                )}
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[#0E2340]">{item.title}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        item.status === 'Published' ? 'bg-green-50 text-green-800' : 'bg-amber-50 text-amber-800'
                      }`}
                    >
                      {item.status === 'Published' ? 'Published' : 'Draft'}
                    </span>
                  </span>
                  <span className="mt-1 block truncate text-sm text-[#72829B]">
                    {item.communities.length
                      ? communityLabels(item.communities, communities).join(', ')
                      : 'No community chosen yet'}
                  </span>
                  <span className="mt-1 flex items-center gap-3 text-xs text-[#94a3b8]">
                    <span>Updated {updatedLabel(item.updatedAt)}</span>
                    {item.status === 'Published' ? (
                      <>
                        <span className="inline-flex items-center gap-1">
                          <HeartIcon className="h-3.5 w-3.5" />
                          {item.likes}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <ChatBubbleLeftIcon className="h-3.5 w-3.5" />
                          {item.comments}
                        </span>
                      </>
                    ) : null}
                  </span>
                </span>
              </button>
              <div className="flex shrink-0 flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => openEdit(item)}
                  disabled={busyId === item.id}
                  className="rounded-full border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => void setStatus(item, item.status === 'Published' ? 'Draft' : 'Published')}
                  disabled={busyId === item.id}
                  className="rounded-full border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                >
                  {item.status === 'Published' ? 'Unpublish' : 'Publish'}
                </button>
                {item.status === 'Draft' ? (
                  <button
                    type="button"
                    onClick={() => void remove(item)}
                    disabled={busyId === item.id}
                    className="rounded-full px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                  >
                    Delete
                  </button>
                ) : null}
              </div>
            </li>
          ))}
          {visible.length === 0 && (
            <li className="clinic-panel-pad border border-dashed border-[var(--glass-edge)] !p-8 text-center text-sm text-gray-500">
              {items.length === 0 ? (
                <>
                  Nothing here yet.{' '}
                  <button type="button" onClick={openNew} className="font-semibold text-anixi-green underline">
                    Write your first post
                  </button>{' '}
                  for the patient communities.
                </>
              ) : (
                'No content in this filter.'
              )}
            </li>
          )}
        </ul>
      )}

    </>
  );

  if (embedded) return listBody;
  return (
    <PageShell maxWidth="full" className="py-6 sm:py-8">
      {listBody}
    </PageShell>
  );
};

export default ContentLibraryPage;

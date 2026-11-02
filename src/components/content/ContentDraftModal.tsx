import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DocumentTextIcon, PhotoIcon, XMarkIcon } from '@heroicons/react/24/outline';
import clsx from 'clsx';
import {
  BODY_MAX,
  TITLE_MAX,
  communityLabels,
  contentProblems,
  emptyContentInput,
  extractHashtags,
  inputFromContent,
  isDirty,
  type CommunityContent,
  type CommunityContentInput,
  type CommunityOption,
} from '../../lib/communityContent';
import { uploadContentImage } from '../../services/practiceContentService';

type Props = {
  open: boolean;
  practiceName: string;
  communities: CommunityOption[];
  /** Existing content to edit; omit to start a new draft. */
  editing?: CommunityContent | null;
  /** Why the last action on this content failed, shown when the editor opens. */
  initialError?: string | null;
  onClose: () => void;
  onSave: (input: CommunityContentInput) => Promise<void>;
};

const fieldClass =
  'w-full rounded-xl border border-[#e1e7ef] bg-white px-3 py-2.5 text-sm text-[#344256] outline-none transition focus:border-anixi-green focus:ring-2 focus:ring-anixi-green/20';

/**
 * Draft, edit and publish content for the app's patient communities. Drafts need only a
 * title; publishing needs the text (or image) and at least one community.
 */
export const ContentDraftModal: React.FC<Props> = ({
  open,
  practiceName,
  communities,
  editing,
  initialError,
  onClose,
  onSave,
}) => {
  const initial = useMemo(() => (editing ? inputFromContent(editing) : emptyContentInput()), [editing]);
  const [draft, setDraft] = useState<CommunityContentInput>(initial);
  const [saving, setSaving] = useState<'Draft' | 'Published' | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmPublish, setConfirmPublish] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setDraft(initial);
    setError(initialError ?? null);
    setConfirmPublish(false);
    setTimeout(() => titleRef.current?.focus(), 50);
  }, [open, initial, initialError]);

  const dirty = isDirty(initial, draft);
  const requestClose = () => {
    if (saving || uploading) return;
    if (dirty && !window.confirm('Discard the changes to this draft?')) return;
    onClose();
  };

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') requestClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!open) return null;

  const set = <K extends keyof CommunityContentInput>(key: K, value: CommunityContentInput[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setError(null);
  };

  const toggleCommunity = (id: string) =>
    set(
      'communities',
      draft.communities.includes(id) ? draft.communities.filter((c) => c !== id) : [...draft.communities, id],
    );

  const pickImage = async (file: File | undefined) => {
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
      setError('Choose a JPEG, PNG or WebP image.');
      return;
    }
    setUploading(true);
    setError(null);
    try {
      set('mediaUrl', await uploadContentImage(file));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The image did not upload. Try again.');
    } finally {
      setUploading(false);
    }
  };

  const save = async (status: 'Draft' | 'Published') => {
    const problems = contentProblems(draft, status === 'Published');
    if (problems.length) {
      setError(problems.join(' '));
      setConfirmPublish(false);
      return;
    }
    if (status === 'Published' && !confirmPublish) {
      setConfirmPublish(true);
      return;
    }
    setSaving(status);
    setError(null);
    try {
      await onSave({ ...draft, title: draft.title.trim(), body: draft.body.trim(), status });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Saving failed. Your text is still here; try again.');
      setConfirmPublish(false);
    } finally {
      setSaving(null);
    }
  };

  const hashtags = extractHashtags(`${draft.title}\n${draft.body}`);
  const publishedAlready = editing?.status === 'Published';
  const chosenLabels = communityLabels(draft.communities, communities);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#0E2340]/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) requestClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="content-modal-title"
        className="flex max-h-[96vh] w-full max-w-5xl flex-col overflow-hidden rounded-t-3xl border border-[#e1e7ef] bg-white shadow-2xl sm:max-h-[92vh] sm:rounded-3xl"
      >
        <header className="flex items-start justify-between gap-4 border-b border-[#e1e7ef] px-5 py-4 sm:px-6">
          <div>
            <h2 id="content-modal-title" className="text-lg font-bold text-[#0E2340]">
              {editing ? 'Edit community content' : 'New community content'}
            </h2>
            <p className="mt-0.5 text-sm text-[#65758b]">
              Posts appear in the Anixi app's patient communities as {practiceName}.
            </p>
          </div>
          <button
            type="button"
            onClick={requestClose}
            className="rounded-lg p-1.5 text-[#65758b] hover:bg-[#f1f5f9]"
            aria-label="Close"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </header>

        <div className="grid min-h-0 flex-1 overflow-y-auto lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="space-y-5 px-5 py-5 sm:px-6">
            <fieldset>
              <legend className="mb-2 text-sm font-semibold text-[#344256]">Type</legend>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ['article', 'Article', 'Title and text, like a short guide', DocumentTextIcon],
                    ['image', 'Image post', 'A picture with a caption', PhotoIcon],
                  ] as const
                ).map(([id, label, hint, Icon]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => set('contentType', id)}
                    aria-pressed={draft.contentType === id}
                    className={clsx(
                      'flex items-start gap-3 rounded-xl border px-3 py-3 text-left transition',
                      draft.contentType === id
                        ? 'border-anixi-green bg-[#f4faf7] ring-1 ring-anixi-green/30'
                        : 'border-[#e1e7ef] hover:border-anixi-green/40',
                    )}
                  >
                    <Icon className="mt-0.5 h-5 w-5 shrink-0 text-anixi-green" />
                    <span>
                      <span className="block text-sm font-semibold text-[#0E2340]">{label}</span>
                      <span className="block text-xs text-[#65758b]">{hint}</span>
                    </span>
                  </button>
                ))}
              </div>
            </fieldset>

            <div>
              <div className="mb-1.5 flex items-baseline justify-between">
                <label htmlFor="content-title" className="text-sm font-semibold text-[#344256]">
                  Title
                </label>
                <span className="text-xs text-[#94a3b8]">
                  {draft.title.length}/{TITLE_MAX}
                </span>
              </div>
              <input
                id="content-title"
                ref={titleRef}
                value={draft.title}
                maxLength={TITLE_MAX}
                onChange={(event) => set('title', event.target.value)}
                placeholder="e.g. Five small swaps for steadier blood sugar"
                className={fieldClass}
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-baseline justify-between">
                <label htmlFor="content-body" className="text-sm font-semibold text-[#344256]">
                  {draft.contentType === 'image' ? 'Caption' : 'Text'}
                </label>
                <span className="text-xs text-[#94a3b8]">
                  {draft.body.length}/{BODY_MAX}
                </span>
              </div>
              <textarea
                id="content-body"
                value={draft.body}
                maxLength={BODY_MAX}
                rows={draft.contentType === 'image' ? 4 : 10}
                onChange={(event) => set('body', event.target.value)}
                placeholder={
                  draft.contentType === 'image'
                    ? 'Say what the picture shows and why it matters.'
                    : 'Write in plain language for patients. Add #hashtags to help people find it.'
                }
                className={`${fieldClass} leading-relaxed`}
              />
              {hashtags.length ? (
                <p className="mt-1.5 text-xs text-[#65758b]">Hashtags: {hashtags.map((t) => `#${t}`).join(' ')}</p>
              ) : null}
            </div>

            {draft.contentType === 'image' ? (
              <div>
                <p className="mb-1.5 text-sm font-semibold text-[#344256]">Image</p>
                {draft.mediaUrl ? (
                  <div className="flex items-center gap-3">
                    <img src={draft.mediaUrl} alt="" className="h-20 w-28 rounded-lg border border-[#e1e7ef] object-cover" />
                    <button
                      type="button"
                      onClick={() => set('mediaUrl', '')}
                      className="text-sm font-semibold text-[#b91c1c]"
                    >
                      Remove image
                    </button>
                  </div>
                ) : (
                  <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-[#c5ced9] bg-[#f8fafc] px-3 py-6 text-center hover:border-anixi-green">
                    <PhotoIcon className="h-6 w-6 text-[#94a3b8]" />
                    <span className="mt-1 text-sm font-medium text-[#344256]">
                      {uploading ? 'Uploading…' : 'Choose an image'}
                    </span>
                    <span className="text-xs text-[#94a3b8]">JPEG, PNG or WebP</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      disabled={uploading}
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        event.target.value = '';
                        void pickImage(file);
                      }}
                    />
                  </label>
                )}
              </div>
            ) : null}

            <fieldset>
              <legend className="mb-1 text-sm font-semibold text-[#344256]">Communities</legend>
              <p className="mb-2 text-xs text-[#65758b]">Patients see the post in each community you choose.</p>
              <div className="flex flex-wrap gap-2">
                {communities.map((community) => {
                  const on = draft.communities.includes(community.id);
                  return (
                    <button
                      key={community.id}
                      type="button"
                      onClick={() => toggleCommunity(community.id)}
                      aria-pressed={on}
                      className={clsx(
                        'rounded-full border px-3 py-1.5 text-xs font-semibold transition',
                        on
                          ? 'border-anixi-green bg-anixi-green text-white'
                          : 'border-[#e1e7ef] bg-white text-[#344256] hover:border-anixi-green/50',
                      )}
                    >
                      {community.label}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          </div>

          <aside className="border-t border-[#e1e7ef] bg-[#f8fafc] px-5 py-5 lg:border-l lg:border-t-0">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-[#8FA0B6]">Preview in the app</p>
            <div className="rounded-[22px] border border-[#e1e7ef] bg-white p-4 shadow-sm">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-anixi-green text-xs font-bold text-white">
                  {practiceName.charAt(0).toUpperCase()}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#0E2340]">{practiceName}</p>
                  <p className="truncate text-[11px] text-[#94a3b8]">
                    {chosenLabels.length ? chosenLabels.join(', ') : 'No community chosen yet'}
                  </p>
                </div>
              </div>
              {draft.contentType === 'image' && draft.mediaUrl ? (
                <img src={draft.mediaUrl} alt="" className="mt-3 aspect-[4/3] w-full rounded-xl object-cover" />
              ) : null}
              <p className="mt-3 text-[15px] font-semibold leading-snug text-[#0E2340]">
                {draft.title.trim() || 'Your title appears here'}
              </p>
              {draft.body.trim() ? (
                <p className="mt-1.5 line-clamp-[12] whitespace-pre-line text-sm leading-relaxed text-[#475569]">
                  {draft.body.trim()}
                </p>
              ) : null}
            </div>
          </aside>
        </div>

        <footer className="border-t border-[#e1e7ef] bg-white px-5 py-4 sm:px-6">
          {error ? (
            <p className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
              {error}
            </p>
          ) : null}
          {confirmPublish ? (
            <p className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900" role="status">
              Patients in {chosenLabels.join(', ')} will see this as {practiceName}. Press Publish again to confirm.
            </p>
          ) : null}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
            <button
              type="button"
              onClick={requestClose}
              disabled={Boolean(saving)}
              className="rounded-xl px-4 py-2.5 text-sm font-semibold text-[#65758b] hover:bg-[#f1f5f9]"
            >
              Cancel
            </button>
            {!publishedAlready ? (
              <button
                type="button"
                onClick={() => void save('Draft')}
                disabled={Boolean(saving) || uploading}
                className="rounded-xl border border-[#e1e7ef] px-4 py-2.5 text-sm font-semibold text-[#344256] hover:border-anixi-green disabled:opacity-60"
              >
                {saving === 'Draft' ? 'Saving…' : 'Save draft'}
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => void save('Published')}
              disabled={Boolean(saving) || uploading}
              className="rounded-xl bg-anixi-green px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#365c4f] disabled:opacity-60"
            >
              {saving === 'Published' ? 'Publishing…' : publishedAlready ? 'Save and keep published' : 'Publish'}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
};

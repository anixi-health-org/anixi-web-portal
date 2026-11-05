import { ArrowDownIcon, ArrowUpIcon, PlusIcon, TrashIcon } from '@heroicons/react/24/outline';
import clsx from 'clsx';
import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PageShell } from '../components/page-layout';
import { useAuth } from '../hooks/AuthContext';
import {
  scribeApi,
  type EhrConnector,
  type NoteStyle,
  type NoteTemplate,
  type TemplateSection,
} from '../services/scribeService';

type Draft = {
  key?: string;
  name: string;
  description: string;
  specialty: string;
  guidance: string;
  visibility: 'private' | 'practice';
  sections: TemplateSection[];
  basedOn?: string;
};

const EMPTY_SECTION: TemplateSection = { key: '', title: '', instruction: '', style: 'prose' };

function toDraft(template: NoteTemplate, copyOf = false): Draft {
  return {
    key: copyOf ? undefined : template.key,
    name: copyOf ? `My ${template.name}` : template.name,
    description: template.description,
    specialty: template.specialty,
    guidance: template.guidance,
    visibility: template.visibility === 'practice' ? 'practice' : 'private',
    sections: template.sections.map((s) => ({ ...s })),
    basedOn: copyOf && template.builtIn ? template.key : undefined,
  };
}

/** Note templates (Anixi library, your own, your practice's) and how Ayah writes for you. */
export default function ScribeTemplatesPage() {
  const { user } = useAuth();
  const [templates, setTemplates] = useState<NoteTemplate[]>([]);
  const [specialty, setSpecialty] = useState('');
  const [specialties, setSpecialties] = useState<string[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [style, setStyle] = useState<NoteStyle | null>(null);

  const load = useCallback(async () => {
    const data = await scribeApi.templates();
    setTemplates(data.templates);
    setSpecialties(data.specialties);
  }, []);

  useEffect(() => {
    void load().catch(() => setError('Templates could not be loaded.'));
    void scribeApi.style().then(setStyle).catch(() => setStyle(null));
  }, [load]);

  const save = async () => {
    if (!draft) return;
    setError(null);
    try {
      const body = {
        name: draft.name,
        description: draft.description,
        specialty: draft.specialty,
        guidance: draft.guidance,
        visibility: draft.visibility,
        sections: draft.sections.filter((s) => s.title.trim()),
        basedOn: draft.basedOn,
      };
      if (draft.key) await scribeApi.updateTemplate(draft.key, body);
      else await scribeApi.createTemplate(body);
      setDraft(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The template could not be saved.');
    }
  };

  const moveSection = (index: number, delta: number) =>
    setDraft((d) => {
      if (!d) return d;
      const next = [...d.sections];
      const [row] = next.splice(index, 1);
      next.splice(Math.max(0, Math.min(next.length, index + delta)), 0, row);
      return { ...d, sections: next };
    });

  const shown = templates.filter((t) => !specialty || t.specialty === specialty);

  return (
    <PageShell maxWidth="wide">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <Link to="/scribe" className="text-xs font-semibold text-[#427160]">
            Back to Scribe
          </Link>
          <h1 className="text-lg font-semibold text-[#1d2939]">Note templates</h1>
        </div>
        <button
          type="button"
          onClick={() =>
            setDraft({ name: '', description: '', specialty: '', guidance: '', visibility: 'private', sections: [{ ...EMPTY_SECTION }] })
          }
          className="inline-flex items-center gap-1 rounded-xl bg-[#427160] px-3 py-2 text-sm font-semibold text-white"
        >
          <PlusIcon className="h-4 w-4" /> New template
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
        <section>
          <select
            value={specialty}
            onChange={(e) => setSpecialty(e.target.value)}
            className="mb-3 rounded-lg border border-[#d0d5dd] px-3 py-2 text-sm"
          >
            <option value="">All specialties</option>
            {specialties.map((s) => (
              <option key={s} value={s}>
                {s.replace(/_/g, ' ')}
              </option>
            ))}
          </select>
          {error && !draft ? <p className="mb-3 text-sm text-red-700">{error}</p> : null}
          <ul className="space-y-2">
            {shown.map((t) => {
              const mine = t.ownerId === user?.id;
              return (
                <li key={t.key} className="rounded-xl bg-white p-3 ring-1 ring-[#e1e7ef]">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-[#1d2939]">{t.name}</p>
                      <p className="text-xs text-[#65758b]">
                        {t.builtIn ? 'Anixi library' : t.visibility === 'practice' ? 'Shared with your practice' : 'Only you'}
                        {t.specialty ? ` · ${t.specialty.replace(/_/g, ' ')}` : ''} · {t.sections.length} sections
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-2 text-xs font-semibold">
                      {mine ? (
                        <button type="button" onClick={() => setDraft(toDraft(t))} className="text-[#427160]">
                          Edit
                        </button>
                      ) : null}
                      <button type="button" onClick={() => setDraft(toDraft(t, true))} className="text-[#427160]">
                        Duplicate
                      </button>
                      {mine ? (
                        <button
                          type="button"
                          onClick={() => {
                            if (!window.confirm(`Delete the template "${t.name}"? This cannot be undone.`)) return;
                            setError(null);
                            void scribeApi
                              .deleteTemplate(t.key)
                              .then(load)
                              .catch((err: unknown) =>
                                setError(err instanceof Error ? err.message : 'The template could not be deleted.'),
                              );
                          }}
                          className="text-[#b42318]"
                        >
                          Delete
                        </button>
                      ) : null}
                    </div>
                  </div>
                  <p className="mt-1 text-xs text-[#475467]">{t.sections.map((s) => s.title).join(' · ')}</p>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="space-y-4">
          {draft ? (
            <div className="rounded-2xl bg-white p-4 ring-1 ring-[#e1e7ef]">
              <h2 className="text-base font-semibold text-[#1d2939]">{draft.key ? 'Edit template' : 'New template'}</h2>
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                <input
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  placeholder="Template name"
                  className="rounded-lg border border-[#d0d5dd] px-3 py-2 text-sm"
                />
                <select
                  value={draft.visibility}
                  onChange={(e) => setDraft({ ...draft, visibility: e.target.value as Draft['visibility'] })}
                  className="rounded-lg border border-[#d0d5dd] px-3 py-2 text-sm"
                >
                  <option value="private">Only me</option>
                  <option value="practice">Share with my practice</option>
                </select>
                <input
                  value={draft.specialty}
                  onChange={(e) => setDraft({ ...draft, specialty: e.target.value })}
                  placeholder="Specialty (optional)"
                  className="rounded-lg border border-[#d0d5dd] px-3 py-2 text-sm"
                />
                <input
                  value={draft.description}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                  placeholder="When to use it (optional)"
                  className="rounded-lg border border-[#d0d5dd] px-3 py-2 text-sm"
                />
                <textarea
                  value={draft.guidance}
                  onChange={(e) => setDraft({ ...draft, guidance: e.target.value })}
                  placeholder="Guidance for the whole note, e.g. Write in third person. Use metric units."
                  rows={2}
                  className="rounded-lg border border-[#d0d5dd] px-3 py-2 text-sm md:col-span-2"
                />
              </div>
              <h3 className="mt-4 text-sm font-semibold text-[#1d2939]">Sections</h3>
              <ol className="mt-2 space-y-2">
                {draft.sections.map((section, index) => (
                  <li key={index} className="rounded-lg bg-[#f6f8f7] p-2">
                    <div className="flex gap-2">
                      <input
                        value={section.title}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            sections: draft.sections.map((s, i) => (i === index ? { ...s, title: e.target.value } : s)),
                          })
                        }
                        placeholder="Section title"
                        className="flex-1 rounded-md border border-[#d0d5dd] px-2 py-1 text-sm"
                      />
                      <select
                        value={section.style}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            sections: draft.sections.map((s, i) =>
                              i === index ? { ...s, style: e.target.value as TemplateSection['style'] } : s,
                            ),
                          })
                        }
                        className="rounded-md border border-[#d0d5dd] px-2 py-1 text-xs"
                      >
                        <option value="prose">Paragraph</option>
                        <option value="bullets">Bullets</option>
                      </select>
                      <button type="button" aria-label="Move up" onClick={() => moveSection(index, -1)}>
                        <ArrowUpIcon className="h-4 w-4 text-[#65758b]" />
                      </button>
                      <button type="button" aria-label="Move down" onClick={() => moveSection(index, 1)}>
                        <ArrowDownIcon className="h-4 w-4 text-[#65758b]" />
                      </button>
                      <button
                        type="button"
                        aria-label="Remove section"
                        onClick={() => setDraft({ ...draft, sections: draft.sections.filter((_, i) => i !== index) })}
                      >
                        <TrashIcon className="h-4 w-4 text-[#b42318]" />
                      </button>
                    </div>
                    <input
                      value={section.instruction}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          sections: draft.sections.map((s, i) => (i === index ? { ...s, instruction: e.target.value } : s)),
                        })
                      }
                      placeholder="What belongs here (Ayah follows this)"
                      className="mt-1 w-full rounded-md border border-[#d0d5dd] px-2 py-1 text-xs"
                    />
                  </li>
                ))}
              </ol>
              <button
                type="button"
                onClick={() => setDraft({ ...draft, sections: [...draft.sections, { ...EMPTY_SECTION }] })}
                className="mt-2 text-xs font-semibold text-[#427160]"
              >
                Add section
              </button>
              {error ? <p className="mt-2 text-sm text-red-700">{error}</p> : null}
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => void save()}
                  className="rounded-lg bg-[#427160] px-3 py-1.5 text-sm font-semibold text-white"
                >
                  Save template
                </button>
                <button type="button" onClick={() => setDraft(null)} className="text-sm text-[#65758b]">
                  Cancel
                </button>
              </div>
            </div>
          ) : null}

          <EhrConnectorCard />
          <ScribeUsageCard />
          {style ? (
            <div className="rounded-2xl bg-white p-4 ring-1 ring-[#e1e7ef]">
              <h2 className="text-base font-semibold text-[#1d2939]">How Ayah writes for you</h2>
              <p className="mt-1 text-xs text-[#65758b]">
                Tell Ayah your preferences, and let her learn from the changes you make to her drafts.
              </p>
              <textarea
                value={style.preferences}
                onChange={(e) => setStyle({ ...style, preferences: e.target.value })}
                onBlur={() => void scribeApi.updateStyle({ preferences: style.preferences }).then(setStyle)}
                rows={3}
                placeholder="e.g. Use 'pt' for patient. Plan as a numbered list. Leave out normal findings."
                className="mt-2 w-full rounded-lg border border-[#d0d5dd] px-3 py-2 text-sm"
              />
              <label className="mt-2 flex items-center gap-2 text-sm text-[#344054]">
                <input
                  type="checkbox"
                  checked={style.learningEnabled}
                  onChange={(e) => void scribeApi.updateStyle({ learningEnabled: e.target.checked }).then(setStyle)}
                />
                Learn from my edits
              </label>
              <div className={clsx('mt-2 rounded-lg bg-[#f6f8f7] p-3 text-sm', !style.learned && 'text-[#65758b]')}>
                {style.learned ||
                  `Ayah has seen ${style.editsSeen} of your edits. She starts learning your style after three.`}
              </div>
              {style.learned ? (
                <button
                  type="button"
                  onClick={() => void scribeApi.updateStyle({ clearLearned: true }).then(setStyle)}
                  className="mt-2 text-xs font-semibold text-[#b42318]"
                >
                  Forget what Ayah learned
                </button>
              ) : null}
            </div>
          ) : null}
        </section>
      </div>
    </PageShell>
  );
}

/** Practice owners and managers: send every signed note to the practice's own EHR. */
function EhrConnectorCard() {
  const [connector, setConnector] = useState<EhrConnector | null>(null);
  const [allowed, setAllowed] = useState(true);
  const [url, setUrl] = useState('');
  const [secret, setSecret] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    void scribeApi
      .ehrConnector()
      .then((row) => {
        setConnector(row);
        setUrl(row?.url ?? '');
      })
      .catch(() => setAllowed(false));
  }, []);

  if (!allowed) return null;

  const save = async (rotateSecret = false) => {
    setMessage(null);
    try {
      const row = await scribeApi.saveEhrConnector({ url, enabled: true, rotateSecret });
      setConnector(row);
      if (row.signingSecret) setSecret(row.signingSecret);
      setMessage('Saved. Signed notes are sent to this address.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not save.');
    }
  };

  return (
    <div className="rounded-2xl bg-white p-4 ring-1 ring-[#e1e7ef]">
      <h2 className="text-base font-semibold text-[#1d2939]">Send notes to your EHR</h2>
      <p className="mt-1 text-xs text-[#65758b]">
        Every note you save is sent as a FHIR R4 DocumentReference, signed with HMAC-SHA256 in the {connector?.signatureHeader ?? 'X-Anixi-Signature'} header.
      </p>
      <div className="mt-2 flex gap-2">
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://your-ehr.example/fhir/DocumentReference"
          className="flex-1 rounded-lg border border-[#d0d5dd] px-3 py-1.5 text-sm"
        />
        <button type="button" onClick={() => void save()} className="rounded-lg bg-[#427160] px-3 py-1.5 text-xs font-semibold text-white">
          Save
        </button>
      </div>
      {connector ? (
        <p className="mt-2 text-xs text-[#475467]">
          Last sent: {connector.lastSentAt ? new Date(connector.lastSentAt).toLocaleString() : 'not yet'}
          {connector.lastStatus ? ` (${connector.lastStatus})` : ''} ·{' '}
          <button type="button" className="font-semibold text-[#427160]" onClick={() => void save(true)}>
            New signing secret
          </button>
        </p>
      ) : null}
      {secret ? (
        <p className="mt-2 rounded-lg bg-[#fff8eb] p-2 text-xs text-amber-900">
          Signing secret (shown once, put it in your EHR’s receiver): <code className="break-all">{secret}</code>
        </p>
      ) : null}
      {message ? <p className="mt-1 text-xs text-[#475467]">{message}</p> : null}
    </div>
  );
}

/** Practice owners and managers: who uses the scribe, last 30 days. */
function ScribeUsageCard() {
  const [rows, setRows] = useState<
    { clinicianId: string; name: string; sessions: number; notes: number; minutesRecorded: number }[] | null
  >(null);
  useEffect(() => {
    void scribeApi
      .analytics()
      .then((data) => setRows(data.clinicians))
      .catch(() => setRows(null));
  }, []);
  if (!rows) return null;
  return (
    <div className="rounded-2xl bg-white p-4 ring-1 ring-[#e1e7ef]">
      <h2 className="text-base font-semibold text-[#1d2939]">Scribe use in your practice (30 days)</h2>
      {rows.length ? (
        <table className="mt-2 w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-[#65758b]">
              <th className="py-1">Clinician</th>
              <th>Sessions</th>
              <th>Notes saved</th>
              <th>Minutes recorded</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.clinicianId} className="border-t border-[#eef2f6]">
                <td className="py-1">{r.name}</td>
                <td>{r.sessions}</td>
                <td>{r.notes}</td>
                <td>{r.minutesRecorded}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="mt-2 text-sm text-[#65758b]">No scribe sessions yet.</p>
      )}
    </div>
  );
}

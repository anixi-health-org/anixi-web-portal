import { ArrowDownIcon, ArrowUpIcon, PlusIcon, TrashIcon } from '@heroicons/react/24/outline';
import clsx from 'clsx';
import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AyahWritingPreferences } from '../components/scribe/AyahWritingPreferences';
import { SpecialtyPacks } from '../components/scribe/SpecialtyPacks';
import { ClinicPanelHeader } from '../components/clinic/ClinicPanelHeader';
import { TemplateListCard } from '../components/scribe/TemplateListCard';
import { PageShell } from '../components/page-layout';
import { useAuth } from '../hooks/AuthContext';
import {
  scribeBtnDanger,
  scribeBtnGhost,
  scribeBtnPrimary,
  scribeBtnSecondary,
  scribeBtnSm,
  scribeFieldLabel,
  scribeInput,
  scribeTextarea,
} from '../lib/scribeUi';
import { SCRIBE_SPECIALTY_LABELS, scribeSpecialtyLabel } from '../lib/scribeSpecialties';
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
  const [specialtyLabels, setSpecialtyLabels] = useState<Record<string, string>>({});
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [style, setStyle] = useState<NoteStyle | null>(null);
  const [defaultKey, setDefaultKey] = useState('soap_consult');

  const load = useCallback(async () => {
    const data = await scribeApi.templates();
    setTemplates(data.templates);
    setSpecialties(data.specialties);
    setSpecialtyLabels(data.specialtyLabels ?? {});
    if (data.defaultKey) setDefaultKey(data.defaultKey);
  }, []);

  const makeDefault = async (key: string) => {
    setError(null);
    try {
      const next = await scribeApi.updateStyle({ defaultTemplateKey: key });
      setStyle(next);
      setDefaultKey(next.defaultTemplateKey || key);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The default could not be changed.');
    }
  };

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
  // Custom templates can use a specialty the library does not.
  const specialtyOptions = Array.from(
    new Set([...specialties, ...templates.map((t) => t.specialty).filter(Boolean)]),
  ).sort((a, b) => scribeSpecialtyLabel(a, specialtyLabels).localeCompare(scribeSpecialtyLabel(b, specialtyLabels)));
  const specialtyChoices = { ...SCRIBE_SPECIALTY_LABELS, ...specialtyLabels };

  return (
    <PageShell maxWidth="wide" className="flex min-h-0 flex-1 flex-col !pb-0 sm:!pb-0">
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="mb-4 flex shrink-0 items-center justify-between gap-3">
          <Link to="/scribe" className={clsx(scribeBtnSecondary, scribeBtnSm, 'inline-flex items-center gap-1')}>
            ← Back to Scribe
          </Link>
          <button
            type="button"
            onClick={() =>
              setDraft({
                name: '',
                description: '',
                specialty: '',
                guidance: '',
                visibility: 'private',
                sections: [{ ...EMPTY_SECTION }],
              })
            }
            className={clsx(scribeBtnSecondary, scribeBtnSm, 'inline-flex items-center gap-1')}
          >
            <PlusIcon className="h-3.5 w-3.5" aria-hidden /> New template
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pb-6">
          {draft ? (
            <div className="clinic-panel mx-auto max-w-6xl overflow-hidden">
              <ClinicPanelHeader
                eyebrow="Scribe"
                title={draft.key ? 'Edit template' : 'New template'}
              />
              <div className="clinic-panel-pad !pt-4">
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                <input
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  placeholder="Template name"
                  className={scribeInput}
                />
                <select
                  value={draft.visibility}
                  onChange={(e) => setDraft({ ...draft, visibility: e.target.value as Draft['visibility'] })}
                  className={scribeInput}
                >
                  <option value="private">Only me</option>
                  <option value="practice">Share with my practice</option>
                </select>
                <select
                  value={draft.specialty}
                  onChange={(e) => setDraft({ ...draft, specialty: e.target.value })}
                  aria-label="Specialty"
                  className={scribeInput}
                >
                  <option value="">No specialty</option>
                  {Object.entries(specialtyChoices)
                    .concat(
                      draft.specialty && !specialtyChoices[draft.specialty]
                        ? [[draft.specialty, scribeSpecialtyLabel(draft.specialty)]]
                        : [],
                    )
                    .map(([code, label]) => (
                      <option key={code} value={code}>
                        {label}
                      </option>
                    ))}
                </select>
                <input
                  value={draft.description}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                  placeholder="When to use it (optional)"
                  className={scribeInput}
                />
                <textarea
                  value={draft.guidance}
                  onChange={(e) => setDraft({ ...draft, guidance: e.target.value })}
                  placeholder="Guidance for the whole note, e.g. Write in third person. Use metric units."
                  rows={2}
                  className={clsx(scribeTextarea, 'md:col-span-2')}
                />
              </div>
              <h3 className={clsx(scribeFieldLabel, 'mt-5')}>Sections</h3>
              <ol className="mt-2 space-y-2">
                {draft.sections.map((section, index) => (
                  <li key={index} className="rounded-xl border border-[var(--glass-edge)] bg-[#f6f8f7]/80 p-3">
                    <div className="flex flex-wrap gap-2">
                      <input
                        value={section.title}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            sections: draft.sections.map((s, i) => (i === index ? { ...s, title: e.target.value } : s)),
                          })
                        }
                        placeholder="Section title"
                        className={clsx(scribeInput, 'min-w-[12rem] flex-1 !mt-0')}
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
                        className={clsx(scribeInput, 'w-auto !mt-0 !py-1.5 text-xs')}
                      >
                        <option value="prose">Paragraph</option>
                        <option value="bullets">Bullets</option>
                      </select>
                      <button type="button" aria-label="Move up" className="btn-secondary !p-2" onClick={() => moveSection(index, -1)}>
                        <ArrowUpIcon className="h-4 w-4 text-[#65758b]" />
                      </button>
                      <button type="button" aria-label="Move down" className="btn-secondary !p-2" onClick={() => moveSection(index, 1)}>
                        <ArrowDownIcon className="h-4 w-4 text-[#65758b]" />
                      </button>
                      <button
                        type="button"
                        aria-label="Remove section"
                        className={clsx(scribeBtnDanger, '!p-2')}
                        onClick={() => setDraft({ ...draft, sections: draft.sections.filter((_, i) => i !== index) })}
                      >
                        <TrashIcon className="h-4 w-4" />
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
                      className={clsx(scribeInput, '!mt-2 !py-1.5 text-xs')}
                    />
                  </li>
                ))}
              </ol>
              <button
                type="button"
                onClick={() => setDraft({ ...draft, sections: [...draft.sections, { ...EMPTY_SECTION }] })}
                className={clsx(scribeBtnGhost, 'mt-2 text-xs font-semibold')}
              >
                + Add section
              </button>
              {error ? <p className="mt-3 text-sm text-red-700">{error}</p> : null}
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" onClick={() => void save()} className={scribeBtnPrimary}>
                  Save template
                </button>
                <button type="button" onClick={() => setDraft(null)} className={scribeBtnSecondary}>
                  Cancel
                </button>
              </div>
              </div>
            </div>
          ) : null}

          <section className="clinic-panel mx-auto flex max-w-6xl flex-col overflow-hidden">
            <ClinicPanelHeader
              eyebrow="Scribe"
              title="Template library"
              description={
                <details className="group mt-0.5">
                  <summary className="cursor-pointer text-xs font-semibold text-anixi-green hover:underline">
                    How templates work
                  </summary>
                  <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm leading-relaxed text-[#475467]">
                    <li>
                      Pick a template when you start a session, or set your default so new sessions use it
                      automatically.
                    </li>
                    <li>
                      After recording, choose Write note. Ayah fills each section from the transcript and your context
                      only.
                    </li>
                    <li>Switch template on an active session to rewrite the same visit in a different layout.</li>
                    <li>Duplicate a library template or create your own; share with your practice if you need to.</li>
                  </ol>
                </details>
              }
              actions={
                <label className="block min-w-[10rem]">
                  <span className={scribeFieldLabel}>Specialty</span>
                  <select
                    value={specialty}
                    onChange={(e) => setSpecialty(e.target.value)}
                    className={clsx(scribeInput, '!mt-1')}
                  >
                    <option value="">All specialties</option>
                    {specialtyOptions.map((s) => (
                      <option key={s} value={s}>
                        {scribeSpecialtyLabel(s, specialtyLabels)}
                      </option>
                    ))}
                  </select>
                </label>
              }
            />
            {error && !draft ? (
              <p className="border-b border-red-100 bg-red-50 px-4 py-2 text-sm text-red-700 sm:px-5">{error}</p>
            ) : null}
            <ul className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 sm:gap-4 sm:p-5">
            {shown.map((t) => {
              const mine = t.ownerId === user?.id;
              return (
                <TemplateListCard
                  key={t.key}
                  template={t}
                  specialtyLabel={scribeSpecialtyLabel(t.specialty, specialtyLabels)}
                  mine={mine}
                  isDefault={t.key === defaultKey}
                  onMakeDefault={() => void makeDefault(t.key)}
                  onEdit={() => setDraft(toDraft(t))}
                  onDuplicate={() => setDraft(toDraft(t, true))}
                  onDelete={() => {
                    if (!window.confirm(`Delete the template "${t.name}"? This cannot be undone.`)) return;
                    setError(null);
                    void scribeApi
                      .deleteTemplate(t.key)
                      .then(load)
                      .catch((err: unknown) =>
                        setError(err instanceof Error ? err.message : 'The template could not be deleted.'),
                      );
                  }}
                />
              );
            })}
            </ul>
          </section>

          <div className="mx-auto grid max-w-6xl gap-4 lg:grid-cols-2">
            <EhrConnectorCard />
            <ScribeUsageCard />
          </div>
        </div>

        <SpecialtyPacks />

        {style ? (
          <AyahWritingPreferences
            variant="footer"
            style={style}
            onChange={setStyle}
            onSavePreferences={(preferences) => void scribeApi.updateStyle({ preferences }).then(setStyle)}
            onToggleLearning={(learningEnabled) => void scribeApi.updateStyle({ learningEnabled }).then(setStyle)}
            onClearLearned={() => void scribeApi.updateStyle({ clearLearned: true }).then(setStyle)}
          />
        ) : null}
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
    <div className="clinic-panel overflow-hidden">
      <ClinicPanelHeader title="Send notes to your EHR" />
      <div className="px-4 py-4 sm:px-5">
      <p className="text-xs leading-relaxed text-[#65758b]">
        Every note you save is sent as a FHIR R4 DocumentReference, signed with HMAC-SHA256 in the{' '}
        {connector?.signatureHeader ?? 'X-Anixi-Signature'} header.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://your-ehr.example/fhir/DocumentReference"
          className={clsx(scribeInput, 'min-w-[12rem] flex-1 !mt-0')}
        />
        <button type="button" onClick={() => void save()} className={clsx(scribeBtnPrimary, scribeBtnSm)}>
          Save
        </button>
      </div>
      {connector ? (
        <p className="mt-2 text-xs text-[#475467]">
          Last sent: {connector.lastSentAt ? new Date(connector.lastSentAt).toLocaleString() : 'not yet'}
          {connector.lastStatus ? ` (${connector.lastStatus})` : ''} ·{' '}
          <button type="button" className={clsx(scribeBtnGhost, '!inline !px-0 text-xs font-semibold')} onClick={() => void save(true)}>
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
    <div className="clinic-table-shell">
      <div className="clinic-table-head px-4 py-3 sm:px-5">
        <h2 className="font-heading text-sm font-bold text-[#1a4d4d]">Scribe use in your practice (30 days)</h2>
      </div>
      <div className="px-4 py-3 sm:px-5">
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
        <p className="text-sm text-[#65758b]">No scribe sessions yet.</p>
      )}
      </div>
    </div>
  );
}

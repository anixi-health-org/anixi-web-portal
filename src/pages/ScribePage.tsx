import {
  ArrowPathIcon,
  CheckCircleIcon,
  ClipboardDocumentIcon,
  ExclamationTriangleIcon,
  MicrophoneIcon,
  PauseIcon,
  PlayIcon,
  StopIcon,
  TrashIcon,
} from '@heroicons/react/24/outline';
import clsx from 'clsx';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { PracticePatientPicker } from '../components/clinic/PracticePatientPicker';
import { PageShell } from '../components/page-layout';
import { useAuth } from '../hooks/AuthContext';
import { useLiveScribe } from '../hooks/useLiveScribe';
import { djangoSendCareMessage } from '../services/djangoApiService';
import {
  SCRIBE_LANGUAGES,
  scribeApi,
  type NoteSection,
  type NoteTemplate,
  type ScribeMode,
  type ScribeSession,
  type TranscriptSegment,
} from '../services/scribeService';

const MODES: { value: ScribeMode; label: string; hint: string }[] = [
  { value: 'in_person', label: 'In person', hint: 'Ayah listens through this computer’s microphone.' },
  { value: 'phone', label: 'Phone or other app', hint: 'Put the call on speaker near this computer.' },
  { value: 'dictation', label: 'Dictation', hint: 'Just you, dictating a note or letter.' },
];

const STATUS_LABEL: Record<string, string> = {
  consent_needed: 'Needs consent',
  ready: 'Ready',
  recording: 'Recording',
  paused: 'Paused',
  generating: 'Writing note',
  draft: 'Note to review',
  finalised: 'Saved to chart',
};

function clock(totalSeconds: number) {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function speakerLabel(session: ScribeSession, speaker: string) {
  const role = session.speakerRoles?.[speaker];
  if (role === 'clinician') return 'You';
  if (role === 'patient') return 'Patient';
  return speaker ? `Speaker ${speaker}` : 'Speaker';
}

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    /* clipboard can be blocked; the text is still on screen */
  }
}

/** Heidi-style scribe workspace: consent, live transcript, notes in any template, saved to the chart. */
export default function ScribePage() {
  const { sessionId } = useParams<{ sessionId?: string }>();
  const navigate = useNavigate();
  const [sessions, setSessions] = useState<ScribeSession[]>([]);
  const [templates, setTemplates] = useState<NoteTemplate[]>([]);

  const loadSessions = useCallback(async () => {
    try {
      setSessions(await scribeApi.list());
    } catch {
      setSessions([]);
    }
  }, []);

  useEffect(() => {
    void loadSessions();
    void scribeApi
      .templates()
      .then((data) => setTemplates(data.templates))
      .catch(() => setTemplates([]));
  }, [loadSessions]);

  return (
    <PageShell maxWidth="wide">
      <div className="flex flex-col gap-4 lg:flex-row">
        <aside className="w-full shrink-0 lg:w-64">
          <div className="mb-3 flex items-center justify-between">
            <h1 className="text-lg font-semibold text-[#1d2939]">Scribe</h1>
            <Link to="/scribe/templates" className="text-xs font-semibold text-[#427160]">
              Templates
            </Link>
          </div>
          <button
            type="button"
            onClick={() => navigate('/scribe')}
            className="mb-3 w-full rounded-xl bg-[#427160] px-3 py-2 text-sm font-semibold text-white"
          >
            New session
          </button>
          <ul className="space-y-1">
            {sessions.map((row) => (
              <li key={row.id}>
                <Link
                  to={`/scribe/${row.id}`}
                  className={clsx(
                    'block rounded-lg px-3 py-2 text-sm',
                    row.id === sessionId ? 'bg-[#eef4f1] text-[#1d2939]' : 'text-[#475467] hover:bg-[#f6f8f7]',
                  )}
                >
                  <span className="block truncate font-medium">{row.patientName || 'Unnamed patient'}</span>
                  <span className="text-xs text-[#65758b]">
                    {new Date(row.createdAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })} ·{' '}
                    {STATUS_LABEL[row.status] ?? row.status}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </aside>
        <main className="min-w-0 flex-1">
          {sessionId ? (
            <SessionView
              key={sessionId}
              sessionId={sessionId}
              templates={templates}
              onChanged={loadSessions}
              onDiscarded={() => {
                void loadSessions();
                navigate('/scribe');
              }}
            />
          ) : (
            <NewSession
              templates={templates}
              onCreated={(id) => {
                void loadSessions();
                navigate(`/scribe/${id}`);
              }}
            />
          )}
        </main>
      </div>
    </PageShell>
  );
}

function NewSession({ templates, onCreated }: { templates: NoteTemplate[]; onCreated: (id: string) => void }) {
  const { practiceSession } = useAuth();
  const [params] = useSearchParams();
  const practiceId = practiceSession?.practice?.id ?? '';
  const [patientId, setPatientId] = useState(params.get('patientId') ?? '');
  const [patientLabel, setPatientLabel] = useState(params.get('patientName') ?? '');
  const [mode, setMode] = useState<ScribeMode>((params.get('mode') as ScribeMode) || 'in_person');
  const [language, setLanguage] = useState('en-ZA');
  const [templateKey, setTemplateKey] = useState('');
  const [contextNotes, setContextNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const session = await scribeApi.create({
        patientId: patientId || undefined,
        patientLabel: patientLabel || undefined,
        appointmentId: params.get('appointmentId') ?? undefined,
        practiceId: practiceId || undefined,
        mode,
        language,
        templateKey: templateKey || undefined,
        contextNotes,
      });
      onCreated(session.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start the session.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-2xl bg-white p-5 ring-1 ring-[#e1e7ef]">
      <h2 className="text-base font-semibold text-[#1d2939]">Start a session</h2>
      <p className="mt-1 text-sm text-[#65758b]">
        Ayah listens to the visit and writes your note in the template you choose. You review everything before it is
        saved. Audio is never stored.
      </p>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <label className="block text-sm">
          <span className="font-medium text-[#344054]">Patient</span>
          {practiceId ? (
            <PracticePatientPicker
              practiceId={practiceId}
              value={patientId}
              onChange={(id, patient) => {
                setPatientId(id);
                setPatientLabel(patient?.displayName ?? '');
              }}
              placeholder="Search your patients"
              className="mt-1"
            />
          ) : null}
          <input
            value={patientLabel}
            onChange={(e) => setPatientLabel(e.target.value)}
            placeholder={practiceId ? 'Or type a name (not on Anixi yet)' : 'Patient name'}
            className="mt-1 w-full rounded-lg border border-[#d0d5dd] px-3 py-2"
          />
        </label>
        <label className="block text-sm">
          <span className="font-medium text-[#344054]">Language spoken</span>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[#d0d5dd] px-3 py-2"
          >
            {SCRIBE_LANGUAGES.map((row) => (
              <option key={row.code} value={row.code}>
                {row.label}
              </option>
            ))}
          </select>
          <span className="mt-1 block text-xs text-[#65758b]">The note is always written in English.</span>
        </label>
        <fieldset className="text-sm">
          <legend className="font-medium text-[#344054]">Visit</legend>
          <div className="mt-1 space-y-1">
            {MODES.map((row) => (
              <label key={row.value} className="flex items-start gap-2">
                <input type="radio" checked={mode === row.value} onChange={() => setMode(row.value)} className="mt-1" />
                <span>
                  {row.label}
                  <span className="block text-xs text-[#65758b]">{row.hint}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <label className="block text-sm">
          <span className="font-medium text-[#344054]">Template</span>
          <TemplateSelect templates={templates} value={templateKey} onChange={setTemplateKey} />
        </label>
        <label className="block text-sm md:col-span-2">
          <span className="font-medium text-[#344054]">Context (optional)</span>
          <textarea
            value={contextNotes}
            onChange={(e) => setContextNotes(e.target.value)}
            rows={3}
            placeholder="Anything Ayah should know: reason for visit, results to review, what you already examined."
            className="mt-1 w-full rounded-lg border border-[#d0d5dd] px-3 py-2"
          />
        </label>
      </div>
      {error ? <p className="mt-3 text-sm text-red-700">{error}</p> : null}
      <button
        type="button"
        disabled={busy}
        onClick={() => void create()}
        className="mt-4 rounded-xl bg-[#427160] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
      >
        {busy ? 'Starting...' : 'Continue'}
      </button>
    </section>
  );
}

function TemplateSelect({
  templates,
  value,
  onChange,
}: {
  templates: NoteTemplate[];
  value: string;
  onChange: (key: string) => void;
}) {
  const builtIn = templates.filter((t) => t.builtIn);
  const mine = templates.filter((t) => !t.builtIn);
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="mt-1 w-full rounded-lg border border-[#d0d5dd] px-3 py-2 text-sm"
    >
      <option value="">Default (SOAP consult)</option>
      {mine.length ? (
        <optgroup label="Your and your practice’s templates">
          {mine.map((t) => (
            <option key={t.key} value={t.key}>
              {t.name}
            </option>
          ))}
        </optgroup>
      ) : null}
      <optgroup label="Anixi library">
        {builtIn.map((t) => (
          <option key={t.key} value={t.key}>
            {t.name}
          </option>
        ))}
      </optgroup>
    </select>
  );
}

function SessionView({
  sessionId,
  templates,
  onChanged,
  onDiscarded,
}: {
  sessionId: string;
  templates: NoteTemplate[];
  onChanged: () => void;
  onDiscarded: () => void;
}) {
  const [session, setSession] = useState<ScribeSession | null>(null);
  const [segments, setSegments] = useState<TranscriptSegment[]>([]);
  const [tab, setTab] = useState<'transcript' | 'context' | 'note'>('transcript');
  const [script, setScript] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sections, setSections] = useState<NoteSection[]>([]);
  const [context, setContext] = useState('');
  const [sent, setSent] = useState(false);

  const live = useLiveScribe(sessionId, (incoming) => setSegments((prev) => [...prev, ...incoming]));

  const apply = useCallback((next: ScribeSession) => {
    setSession(next);
    setSegments(next.segments ?? []);
    setSections(next.note?.sections ?? []);
    setContext(next.contextNotes);
  }, []);

  useEffect(() => {
    void scribeApi.get(sessionId).then(apply).catch(() => setError('This session could not be opened.'));
    void scribeApi
      .consentScript()
      .then((data) => setScript(data.script))
      .catch(() => setScript(''));
  }, [sessionId, apply]);

  const run = async (label: string, action: () => Promise<ScribeSession | void>) => {
    setBusy(label);
    setError(null);
    try {
      const next = await action();
      if (next) apply(next);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setBusy(null);
    }
  };

  const speakers = useMemo(
    () => Array.from(new Set(segments.map((s) => s.speaker).filter(Boolean))).sort(),
    [segments],
  );

  if (!session) {
    return <p className="text-sm text-[#65758b]">{error ?? 'Loading...'}</p>;
  }

  const recordingLocked = session.status === 'finalised';
  const needsConsent = session.status === 'consent_needed';
  const extras = session.note?.extras ?? {};

  const setRole = (speaker: string, role: 'clinician' | 'patient') => {
    const roles: Record<string, 'clinician' | 'patient'> = { [speaker]: role };
    // Two voices: the other one is the other role.
    for (const other of speakers) if (other !== speaker) roles[other] = role === 'clinician' ? 'patient' : 'clinician';
    void run('roles', () => scribeApi.update(session.id, { speakerRoles: roles }));
  };

  const generate = (templateKey?: string) =>
    run('generate', async () => {
      if (live.state === 'recording' || live.state === 'paused') await live.stop();
      const next = await scribeApi.generate(session.id, templateKey);
      setTab('note');
      return next;
    });

  const noteText = sections.map((s) => `${s.title}\n${s.text}`).join('\n\n');

  return (
    <section className="rounded-2xl bg-white p-5 ring-1 ring-[#e1e7ef]">
      <header className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base font-semibold text-[#1d2939]">{session.patientName || 'Unnamed patient'}</h2>
          <p className="text-xs text-[#65758b]">
            {MODES.find((m) => m.value === session.mode)?.label ?? 'Video visit'} ·{' '}
            {SCRIBE_LANGUAGES.find((l) => l.code === session.language)?.label ?? session.language} ·{' '}
            {STATUS_LABEL[session.status] ?? session.status}
          </p>
        </div>
        {!recordingLocked ? (
          <button
            type="button"
            onClick={() => {
              if (window.confirm('Discard this session? The transcript and draft are deleted.')) {
                void run('discard', async () => {
                  await live.stop();
                  await scribeApi.discard(session.id);
                  onDiscarded();
                });
              }
            }}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-[#65758b] ring-1 ring-[#e1e7ef]"
          >
            <TrashIcon className="h-4 w-4" /> Discard
          </button>
        ) : null}
      </header>

      {needsConsent ? (
        <div className="mt-4 rounded-xl bg-[#fff8eb] p-4 ring-1 ring-amber-100">
          <p className="text-sm font-semibold text-amber-900">Ask the patient before Ayah listens</p>
          <p className="mt-2 text-sm leading-relaxed text-[#5b4a2a]">“{script}”</p>
          {session.consent?.requestedAt && !session.consent.agreed ? (
            <p className="mt-2 text-xs text-amber-900">Waiting for the patient to answer in their app.</p>
          ) : null}
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void run('consent', () => scribeApi.consent(session.id, 'verbal'))}
              className="rounded-lg bg-[#427160] px-3 py-1.5 text-xs font-semibold text-white"
            >
              The patient agreed
            </button>
            {session.patientId ? (
              <button
                type="button"
                onClick={() => void run('consent', () => scribeApi.consent(session.id, 'patient_app'))}
                className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-[#427160] ring-1 ring-[#cfe0d8]"
              >
                Ask in their Anixi app
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => void scribeApi.get(session.id).then(apply)}
              className="rounded-lg px-3 py-1.5 text-xs font-semibold text-[#65758b]"
            >
              Check again
            </button>
          </div>
        </div>
      ) : null}

      {!needsConsent && !recordingLocked ? (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl bg-[#f6f8f7] p-3">
          {live.state === 'recording' ? (
            <button type="button" onClick={live.pause} className="rounded-full bg-white p-3 ring-1 ring-[#e1e7ef]" aria-label="Pause">
              <PauseIcon className="h-5 w-5 text-[#1d2939]" />
            </button>
          ) : live.state === 'paused' ? (
            <button type="button" onClick={live.resume} className="rounded-full bg-[#427160] p-3" aria-label="Resume">
              <PlayIcon className="h-5 w-5 text-white" />
            </button>
          ) : (
            <button
              type="button"
              disabled={live.state === 'connecting'}
              onClick={() => void live.start()}
              className="inline-flex items-center gap-2 rounded-full bg-[#427160] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
            >
              <MicrophoneIcon className="h-5 w-5" />
              {live.state === 'connecting' ? 'Connecting...' : segments.length ? 'Continue recording' : 'Start recording'}
            </button>
          )}
          {live.state === 'recording' || live.state === 'paused' ? (
            <button
              type="button"
              onClick={() =>
                void run('stop', async () => {
                  await live.stop();
                  // Mark who said what, so the transcript reads as a conversation.
                  return scribeApi.labelSpeakers(session.id);
                })
              }
              className="rounded-full bg-white p-3 ring-1 ring-[#e1e7ef]"
              aria-label="Stop"
            >
              <StopIcon className="h-5 w-5 text-[#b42318]" />
            </button>
          ) : null}
          <span className="font-mono text-sm text-[#344054]">{clock(session.recordedSeconds + live.seconds)}</span>
          <div className="h-2 w-24 overflow-hidden rounded-full bg-[#e1e7ef]" aria-hidden>
            <div className="h-full bg-[#427160] transition-all" style={{ width: `${Math.min(100, live.level * 160)}%` }} />
          </div>
          <div className="flex-1" />
          <button
            type="button"
            disabled={busy === 'generate' || (!segments.length && !context.trim())}
            onClick={() => void generate()}
            className="rounded-xl bg-[#1d2939] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {busy === 'generate' ? 'Ayah is writing...' : session.note?.sections?.length ? 'Rewrite note' : 'Write note'}
          </button>
        </div>
      ) : null}
      {live.error || error ? <p className="mt-2 text-sm text-red-700">{live.error ?? error}</p> : null}

      <nav className="mt-4 flex gap-4 border-b border-[#e1e7ef] text-sm">
        {(['transcript', 'context', 'note'] as const).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={clsx(
              '-mb-px border-b-2 pb-2 font-semibold capitalize',
              tab === key ? 'border-[#427160] text-[#1d2939]' : 'border-transparent text-[#65758b]',
            )}
          >
            {key}
          </button>
        ))}
      </nav>

      {tab === 'transcript' ? (
        <div className="mt-3">
          {speakers.length > 1 ? (
            <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-[#475467]">
              Which voice is yours?
              {speakers.map((speaker) => (
                <button
                  key={speaker}
                  type="button"
                  onClick={() => setRole(speaker, 'clinician')}
                  className={clsx(
                    'rounded-full px-2 py-1 ring-1',
                    session.speakerRoles?.[speaker] === 'clinician'
                      ? 'bg-[#427160] text-white ring-[#427160]'
                      : 'ring-[#e1e7ef]',
                  )}
                >
                  Speaker {speaker}
                </button>
              ))}
            </div>
          ) : null}
          {session.transcriptPurged ? (
            <p className="text-sm text-[#65758b]">The transcript was deleted after the retention period.</p>
          ) : null}
          <div className="max-h-[50vh] space-y-2 overflow-y-auto">
            {segments.map((segment) => (
              <p key={segment.id} className="text-sm leading-relaxed text-[#1d2939]">
                <span className="mr-2 text-xs font-semibold uppercase tracking-wide text-[#427160]">
                  {speakerLabel(session, segment.speaker)}
                </span>
                {segment.text}
              </p>
            ))}
            {live.partial ? <p className="text-sm italic text-[#98a2b3]">{live.partial}</p> : null}
            {!segments.length && !live.partial ? (
              <p className="text-sm text-[#65758b]">The transcript appears here as you talk.</p>
            ) : null}
          </div>
        </div>
      ) : null}

      {tab === 'context' ? (
        <div className="mt-3">
          <textarea
            value={context}
            onChange={(e) => setContext(e.target.value)}
            onBlur={() => void scribeApi.update(session.id, { contextNotes: context }).catch(() => undefined)}
            rows={8}
            placeholder="Your own notes: examination findings, results, things not said out loud. Ayah folds them into the note."
            className="w-full rounded-lg border border-[#d0d5dd] px-3 py-2 text-sm"
          />
        </div>
      ) : null}

      {tab === 'note' ? (
        <div className="mt-3 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-64">
              <TemplateSelect
                templates={templates}
                value={session.templateKey}
                onChange={(key) => void generate(key || 'soap_consult')}
              />
            </div>
            <button
              type="button"
              onClick={() => void copy(noteText)}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-[#427160] ring-1 ring-[#cfe0d8]"
            >
              <ClipboardDocumentIcon className="h-4 w-4" /> Copy note
            </button>
            {session.status !== 'finalised' && sections.length ? (
              <button
                type="button"
                disabled={busy === 'finalise' || !session.patientId}
                title={session.patientId ? undefined : 'Link the patient to save to a chart'}
                onClick={() => void run('finalise', () => scribeApi.finalise(session.id, sections))}
                className="inline-flex items-center gap-1 rounded-lg bg-[#427160] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                <CheckCircleIcon className="h-4 w-4" /> Save to chart
              </button>
            ) : null}
            {session.status === 'finalised' ? (
              <span className="text-xs font-semibold text-[#427160]">Saved to the chart</span>
            ) : null}
          </div>
          {extras.red_flags && !/^none/i.test(extras.red_flags.trim()) ? (
            <div className="flex gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-900 ring-1 ring-red-100">
              <ExclamationTriangleIcon className="h-5 w-5 shrink-0" />
              <span className="whitespace-pre-wrap">{extras.red_flags}</span>
            </div>
          ) : null}
          {!sections.length ? (
            <p className="text-sm text-[#65758b]">Record the visit, then choose Write note.</p>
          ) : null}
          {sections.map((section, index) => (
            <div key={section.key}>
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#1d2939]">{section.title}</h3>
                <button type="button" onClick={() => void copy(section.text)} className="text-xs text-[#65758b]">
                  Copy
                </button>
              </div>
              <textarea
                value={section.text}
                disabled={session.status === 'finalised'}
                onChange={(e) =>
                  setSections((prev) => prev.map((s, i) => (i === index ? { ...s, text: e.target.value } : s)))
                }
                onBlur={() => void scribeApi.update(session.id, { sections }).catch(() => undefined)}
                rows={Math.min(14, Math.max(3, section.text.split('\n').length + 1))}
                className="mt-1 w-full rounded-lg border border-[#d0d5dd] px-3 py-2 text-sm leading-relaxed"
              />
            </div>
          ))}
          {sections.length ? (
            <div className="grid gap-3 md:grid-cols-3">
              <Extra title="Follow-up tasks" text={extras.follow_up_tasks} />
              <Extra title="Suggested ICD-10 codes" text={extras.codes} hint="Check before billing." />
              <div className="rounded-xl bg-[#f6f8f7] p-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-[#65758b]">Patient summary</h4>
                  {session.patientId && extras.patient_summary ? (
                    <button
                      type="button"
                      disabled={sent}
                      onClick={() =>
                        void run('send', async () => {
                          await djangoSendCareMessage({
                            patientId: session.patientId as string,
                            subject: 'Summary of your visit',
                            body: extras.patient_summary ?? '',
                          });
                          setSent(true);
                        })
                      }
                      className="text-xs font-semibold text-[#427160] disabled:text-[#98a2b3]"
                    >
                      {sent ? 'Sent' : 'Send to patient'}
                    </button>
                  ) : null}
                </div>
                <p className="mt-1 whitespace-pre-wrap text-sm text-[#1d2939]">{extras.patient_summary || 'None.'}</p>
              </div>
            </div>
          ) : null}
          {busy === 'generate' ? (
            <p className="inline-flex items-center gap-2 text-sm text-[#65758b]">
              <ArrowPathIcon className="h-4 w-4 animate-spin" /> Ayah is writing the note...
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function Extra({ title, text, hint }: { title: string; text?: string; hint?: string }) {
  return (
    <div className="rounded-xl bg-[#f6f8f7] p-3">
      <h4 className="text-xs font-semibold uppercase tracking-wide text-[#65758b]">{title}</h4>
      <p className="mt-1 whitespace-pre-wrap text-sm text-[#1d2939]">{text || 'None.'}</p>
      {hint ? <p className="mt-1 text-xs text-[#98a2b3]">{hint}</p> : null}
    </div>
  );
}

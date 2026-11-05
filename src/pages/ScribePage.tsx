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
import { getDoctorAppointments } from '../services/appointmentService';
import type { Appointment } from '../types';
import { DictationControls } from '../components/clinical/DictationControls';
import { EvidenceAnswerView, EvidenceAsk } from '../components/evidence/EvidencePanel';
import { useLiveScribe } from '../hooks/useLiveScribe';
import { captureOtherAppWithMic } from '../lib/scribe/otherAppAudio';
import { djangoRequest, djangoSendCareMessage } from '../services/djangoApiService';
import {
  DOCUMENT_KINDS,
  SCRIBE_LANGUAGES,
  scribeApi,
  type ClinicianTask,
  type DocumentKind,
  type InboxItem,
  type NoteSection,
  type NoteTemplate,
  type ScribeMode,
  type ScribeSession,
  type TranscriptSegment,
} from '../services/scribeService';

const MODES: { value: ScribeMode; label: string; hint: string }[] = [
  { value: 'in_person', label: 'In person', hint: 'Ayah listens through this computer’s microphone.' },
  {
    value: 'phone',
    label: 'Phone or other app',
    hint: 'A WhatsApp, Zoom, Meet or Teams call in another browser tab, or a phone on speaker.',
  },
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
          <TodaySchedule />
          <InboxPanel />
          <TaskPanel refreshKey={sessions.length} />
          <h2 className="mb-1 mt-4 text-xs font-semibold uppercase tracking-wide text-[#65758b]">Recent sessions</h2>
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
  const otherAppRef = React.useRef<(() => void) | null>(null);
  const stopLive = async () => {
    await live.stop();
    otherAppRef.current?.();
    otherAppRef.current = null;
  };
  const stopOtherApp = useCallback(() => {
    otherAppRef.current?.();
    otherAppRef.current = null;
  }, []);
  const startFromOtherApp = async () => {
    try {
      const capture = await captureOtherAppWithMic();
      otherAppRef.current = capture.stop;
      const started = await live.start(capture.stream);
      // Never leave the screen share and microphone running when Ayah is not recording.
      if (!started) stopOtherApp();
    } catch (err) {
      stopOtherApp();
      setError(err instanceof Error ? err.message : 'Could not capture the other app.');
    }
  };
  // The server can end recording on its own (consent withdrawn, connection lost): end the share too.
  useEffect(() => {
    if (live.state === 'stopped') stopOtherApp();
  }, [live.state, stopOtherApp]);
  useEffect(() => stopOtherApp, [stopOtherApp]);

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
      if (live.state === 'recording' || live.state === 'paused') await stopLive();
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
                  await stopLive();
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

      {session.patientId && session.status !== 'finalised' ? <PreVisitBrief sessionId={session.id} /> : null}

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
            <>
              <button
                type="button"
                disabled={live.state === 'connecting'}
                onClick={() => void live.start()}
                className="inline-flex items-center gap-2 rounded-full bg-[#427160] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
              >
                <MicrophoneIcon className="h-5 w-5" />
                {live.state === 'connecting' ? 'Connecting...' : segments.length ? 'Continue recording' : 'Start recording'}
              </button>
              {session.mode === 'phone' && live.state !== 'connecting' ? (
                <button
                  type="button"
                  onClick={() => void startFromOtherApp()}
                  className="rounded-full bg-white px-4 py-2.5 text-sm font-semibold text-[#427160] ring-1 ring-[#cfe0d8]"
                >
                  Capture a call in another tab
                </button>
              ) : null}
            </>
          )}
          {live.state === 'recording' || live.state === 'paused' ? (
            <button
              type="button"
              onClick={() =>
                void run('stop', async () => {
                  await stopLive();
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
          {extras.red_flags && !/^-?\s*none/i.test(extras.red_flags.trim()) ? (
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
              <Extra
                title="Follow-up tasks"
                text={extras.follow_up_tasks}
                action={
                  extras.follow_up_tasks && !/^-?\s*none/i.test(extras.follow_up_tasks.trim())
                    ? {
                        label: 'Add to my tasks',
                        onClick: () =>
                          void run('tasks', async () => {
                            await scribeApi.tasksFromSession(
                              session.id,
                              (extras.follow_up_tasks ?? '').split('\n'),
                            );
                            onChanged();
                          }),
                      }
                    : undefined
                }
              />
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
          {sections.length ? <DocumentsPanel session={session} /> : null}
          {sections.length ? <SessionEvidence patientId={session.patientId ?? undefined} /> : null}
          {sections.length && session.patientId ? <InvoicePanel session={session} codes={extras.codes} /> : null}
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

function Extra({
  title,
  text,
  hint,
  action,
}: {
  title: string;
  text?: string;
  hint?: string;
  action?: { label: string; onClick: () => void };
}) {
  return (
    <div className="rounded-xl bg-[#f6f8f7] p-3">
      <div className="flex items-center justify-between">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-[#65758b]">{title}</h4>
        {action ? (
          <button type="button" onClick={action.onClick} className="text-xs font-semibold text-[#427160]">
            {action.label}
          </button>
        ) : null}
      </div>
      <p className="mt-1 whitespace-pre-wrap text-sm text-[#1d2939]">{text || 'None.'}</p>
      {hint ? <p className="mt-1 text-xs text-[#98a2b3]">{hint}</p> : null}
    </div>
  );
}

/** Open tasks from notes and Ayah, ticked off right here. */
function TaskPanel({ refreshKey }: { refreshKey: number }) {
  const [tasks, setTasks] = useState<ClinicianTask[]>([]);
  const [title, setTitle] = useState('');
  const [taskError, setTaskError] = useState<string | null>(null);
  const load = useCallback(() => {
    void scribeApi
      .tasks()
      .then(setTasks)
      .catch(() => setTasks([]));
  }, []);
  useEffect(load, [load, refreshKey]);

  const toggleTask = async (task: ClinicianTask) => {
    const status: ClinicianTask['status'] = task.status === 'done' ? 'open' : 'done';
    setTaskError(null);
    setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, status } : t)));
    try {
      await scribeApi.updateTask(task.id, { status });
      load();
    } catch (err) {
      setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, status: task.status } : t)));
      setTaskError(err instanceof Error ? err.message : 'The task could not be updated.');
    }
  };

  const addTask = async () => {
    if (!title.trim()) return;
    setTaskError(null);
    try {
      await scribeApi.addTask({ title });
      setTitle('');
      load();
    } catch (err) {
      setTaskError(err instanceof Error ? err.message : 'The task could not be added.');
    }
  };
  return (
    <div className="rounded-xl bg-white p-3 ring-1 ring-[#e1e7ef]">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-[#65758b]">My tasks</h2>
      <ul className="mt-2 space-y-1">
        {tasks.map((task) => (
          <li key={task.id} className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-1"
              aria-label={`Done: ${task.title}`}
              checked={task.status === 'done'}
              onChange={() => void toggleTask(task)}
            />
            <span>
              {task.title}
              {task.patientName ? <span className="block text-xs text-[#65758b]">{task.patientName}</span> : null}
            </span>
          </li>
        ))}
        {!tasks.length ? <li className="text-xs text-[#65758b]">Nothing open.</li> : null}
      </ul>
      <form
        className="mt-2"
        onSubmit={(e) => {
          e.preventDefault();
          void addTask();
        }}
      >
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Add a task"
          className="w-full rounded-lg border border-[#d0d5dd] px-2 py-1 text-xs"
        />
      </form>
      {taskError ? <p className="mt-2 text-xs text-red-700">{taskError}</p> : null}
    </div>
  );
}

/** One click to a referral letter, sick note, handout or motivation, drafted from the visit. */
function DocumentsPanel({ session }: { session: ScribeSession }) {
  const [draft, setDraft] = useState<{ kind: DocumentKind; title: string; text: string } | null>(null);
  const [instructions, setInstructions] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const make = async (kind: DocumentKind) => {
    setBusy(kind);
    setMessage(null);
    try {
      setDraft(await scribeApi.draftDocument(session.id, kind, instructions));
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Ayah could not draft that.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="rounded-xl bg-white p-3 ring-1 ring-[#e1e7ef]">
      <h4 className="text-xs font-semibold uppercase tracking-wide text-[#65758b]">Documents from this visit</h4>
      <input
        value={instructions}
        onChange={(e) => setInstructions(e.target.value)}
        placeholder="Anything to include (optional), e.g. To Dr Naidoo, cardiologist. Off work 3 to 5 November."
        className="mt-2 w-full rounded-lg border border-[#d0d5dd] px-3 py-1.5 text-sm"
      />
      <div className="mt-2 flex flex-wrap gap-2">
        {DOCUMENT_KINDS.map((row) => (
          <button
            key={row.kind}
            type="button"
            disabled={Boolean(busy)}
            onClick={() => void make(row.kind)}
            className="rounded-lg px-2.5 py-1 text-xs font-semibold text-[#427160] ring-1 ring-[#cfe0d8] disabled:opacity-50"
          >
            {busy === row.kind ? 'Writing...' : row.label}
          </button>
        ))}
      </div>
      {draft ? (
        <div className="mt-3">
          <input
            value={draft.title}
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            className="w-full rounded-lg border border-[#d0d5dd] px-3 py-1.5 text-sm font-semibold"
          />
          <textarea
            value={draft.text}
            onChange={(e) => setDraft({ ...draft, text: e.target.value })}
            rows={12}
            className="mt-2 w-full rounded-lg border border-[#d0d5dd] px-3 py-2 text-sm leading-relaxed"
          />
          <DictationControls
            value={draft.text}
            onChange={(text) => setDraft({ ...draft, text })}
            mode="note"
            patientId={session.patientId ?? undefined}
            appointmentId={session.appointmentId ?? undefined}
          />
          <div className="mt-2 flex flex-wrap gap-2">
            {session.patientId ? (
              <button
                type="button"
                onClick={() =>
                  void scribeApi
                    .saveDocument(session.id, draft.kind, draft.title, draft.text)
                    .then(() => setMessage('Saved to the chart.'))
                    .catch((err: Error) => setMessage(err.message))
                }
                className="rounded-lg bg-[#427160] px-3 py-1.5 text-xs font-semibold text-white"
              >
                Save to chart
              </button>
            ) : null}
            {draft.kind === 'patient_handout' && session.patientId ? (
              <button
                type="button"
                onClick={() =>
                  void djangoSendCareMessage({ patientId: session.patientId as string, subject: draft.title, body: draft.text })
                    .then(() => setMessage('Sent to the patient.'))
                    .catch((err: Error) => setMessage(err.message))
                }
                className="rounded-lg px-3 py-1.5 text-xs font-semibold text-[#427160] ring-1 ring-[#cfe0d8]"
              >
                Send to patient
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => void copy(draft.text)}
              className="rounded-lg px-3 py-1.5 text-xs font-semibold text-[#65758b] ring-1 ring-[#e1e7ef]"
            >
              Copy
            </button>
          </div>
        </div>
      ) : null}
      {message ? <p className="mt-2 text-xs text-[#475467]">{message}</p> : null}
    </div>
  );
}

/** Codes from the note, an amount from the clinician: a draft invoice for the visit. */
function InvoicePanel({ session, codes }: { session: ScribeSession; codes?: string }) {
  const parsed = useMemo(
    () =>
      (codes ?? '')
        .split('\n')
        .map((line) => line.replace(/^[-\s]+/, '').split('|')[0]?.trim())
        .filter((code): code is string => Boolean(code && /^[A-Z][0-9]{2}(\.[0-9A-Z]{1,4})?$/.test(code))),
    [codes],
  );
  const { user, practiceSession } = useAuth();
  const [description, setDescription] = useState('Consultation');
  const [amount, setAmount] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  const create = async () => {
    const rands = Number(amount);
    if (!rands || rands <= 0) {
      setMessage('Enter the amount for this visit.');
      return;
    }
    try {
      await djangoRequest('/api/v1/billing/invoices/', {
        method: 'POST',
        body: {
          practiceId: practiceSession?.practice?.id,
          patientId: session.patientId,
          doctorId: user?.id,
          appointmentId: session.appointmentId ?? undefined,
          status: 'draft',
          currency: 'ZAR',
          // The invoice total is in cents; line item amounts are in rands, as everywhere else.
          amountCents: Math.round(rands * 100),
          lineItems: [{ description, amount: rands, quantity: 1, procedureCode: '0190', icd10Codes: parsed }],
          metadata: { icd10Codes: parsed, scribeSessionId: session.id },
        },
      });
      setMessage('Draft invoice created. Review and send it from Billing.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'The invoice could not be created.');
    }
  };

  return (
    <div className="rounded-xl bg-white p-3 ring-1 ring-[#e1e7ef]">
      <h4 className="text-xs font-semibold uppercase tracking-wide text-[#65758b]">Invoice this visit</h4>
      <p className="mt-1 text-xs text-[#65758b]">ICD-10: {parsed.length ? parsed.join(', ') : 'none suggested'}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="min-w-[12rem] flex-1 rounded-lg border border-[#d0d5dd] px-3 py-1.5 text-sm"
        />
        <input
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          inputMode="decimal"
          placeholder="Amount (R)"
          className="w-32 rounded-lg border border-[#d0d5dd] px-3 py-1.5 text-sm"
        />
        <button
          type="button"
          onClick={() => void create()}
          className="rounded-lg bg-[#1d2939] px-3 py-1.5 text-xs font-semibold text-white"
        >
          Create draft invoice
        </button>
      </div>
      {message ? <p className="mt-2 text-xs text-[#475467]">{message}</p> : null}
    </div>
  );
}

/** Check a dose or guideline without leaving the note. */
function SessionEvidence({ patientId }: { patientId?: string }) {
  const [answers, setAnswers] = useState<import('../services/scribeService').EvidenceAnswer[]>([]);
  return (
    <div className="rounded-xl bg-white p-3 ring-1 ring-[#e1e7ef]">
      <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#65758b]">Ask Evidence</h4>
      <EvidenceAsk patientId={patientId} onAnswer={(answer) => setAnswers((prev) => [answer, ...prev])} />
      <div className="mt-3 space-y-3">
        {answers.map((answer) => (
          <EvidenceAnswerView
            key={answer.id}
            answer={answer}
            onSaved={(next) => setAnswers((prev) => prev.map((a) => (a.id === next.id ? next : a)))}
          />
        ))}
      </div>
    </div>
  );
}

/** Today's visits: one click starts a scribe session for that patient. */
function TodaySchedule() {
  const { user, practiceSession } = useAuth();
  const navigate = useNavigate();
  const [rows, setRows] = useState<Appointment[]>([]);
  useEffect(() => {
    if (!user?.id) return;
    void getDoctorAppointments(user.id, practiceSession?.practice?.id).then((all) => {
      const today = new Date().toDateString();
      setRows(
        all
          .filter((a) => new Date(a.date).toDateString() === today && !['cancelled', 'auto_cancelled', 'no_show'].includes(a.status))
          .sort((a, b) => a.time.localeCompare(b.time)),
      );
    });
  }, [practiceSession?.practice?.id, user?.id]);
  if (!rows.length) return null;
  return (
    <div className="mb-3 rounded-xl bg-white p-3 ring-1 ring-[#e1e7ef]">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-[#65758b]">Today</h2>
      <ul className="mt-2 space-y-1">
        {rows.map((a) => (
          <li key={a.id}>
            <button
              type="button"
              onClick={() =>
                navigate(
                  `/scribe?${new URLSearchParams({
                    mode: 'in_person',
                    appointmentId: a.id,
                    patientId: a.patientId,
                    patientName: a.patientName,
                  }).toString()}`,
                )
              }
              className="flex w-full items-center justify-between rounded-lg px-2 py-1 text-left text-sm hover:bg-[#f6f8f7]"
            >
              <span className="truncate">{a.patientName}</span>
              <span className="ml-2 shrink-0 text-xs text-[#65758b]">{a.time}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

const URGENCY_STYLE: Record<string, string> = {
  urgent: 'bg-red-50 text-red-800 ring-red-100',
  soon: 'bg-amber-50 text-amber-900 ring-amber-100',
  routine: 'bg-[#f6f8f7] text-[#475467] ring-[#e1e7ef]',
};

/** New results and letters for your patients, read and summarised by Ayah. */
function InboxPanel() {
  const [items, setItems] = useState<InboxItem[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const load = useCallback(() => {
    void scribeApi
      .inbox()
      .then(setItems)
      .catch(() => setItems([]));
  }, []);
  useEffect(load, [load]);
  if (!items.length) return null;
  return (
    <div className="mb-3 rounded-xl bg-white p-3 ring-1 ring-[#e1e7ef]">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-[#65758b]">Documents to review ({items.length})</h2>
      <ul className="mt-2 space-y-2">
        {items.map((item) => (
          <li key={item.id} className={clsx('rounded-lg p-2 text-sm ring-1', URGENCY_STYLE[item.review.urgency])}>
            <button type="button" className="w-full text-left" onClick={() => setOpen(open === item.id ? null : item.id)}>
              <span className="block font-medium">{item.review.title || item.fileTitle}</span>
              <span className="text-xs">
                {item.patientName} · {item.review.category.replace(/_/g, ' ')}
                {item.review.urgency !== 'routine' ? ` · ${item.review.urgency}` : ''}
              </span>
            </button>
            {open === item.id ? (
              <div className="mt-2 space-y-1 text-xs">
                <p>{item.review.summary}</p>
                {item.review.findings.length ? (
                  <ul className="list-disc pl-4">
                    {item.review.findings.map((f) => (
                      <li key={f}>{f}</li>
                    ))}
                  </ul>
                ) : null}
                {item.review.actions.length ? <p className="font-semibold">Next: {item.review.actions.join('; ')}</p> : null}
                <div className="flex gap-3 pt-1">
                  <Link to={`/patient-profile/${item.patientId}/medical-records`} className="font-semibold underline">
                    Open the document
                  </Link>
                  <button type="button" className="font-semibold" onClick={() => void scribeApi.markSeen(item.id).then(load)}>
                    Mark seen
                  </button>
                </div>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Before the visit: what Ayah found in the chart and recent notes. Loaded when opened. */
function PreVisitBrief({ sessionId }: { sessionId: string }) {
  const [brief, setBrief] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  return (
    <details
      className="mt-4 rounded-xl bg-[#f6f8f7] p-3 text-sm"
      onToggle={(e) => {
        if ((e.target as HTMLDetailsElement).open && brief === null && !loading) {
          setLoading(true);
          void scribeApi
            .brief(sessionId)
            .then((data) => setBrief(data.brief))
            .catch(() => setBrief('The brief could not be prepared.'))
            .finally(() => setLoading(false));
        }
      }}
    >
      <summary className="cursor-pointer font-semibold text-[#1d2939]">Before the visit</summary>
      <p className="mt-2 whitespace-pre-wrap text-[#344054]">{loading ? 'Ayah is reading the chart...' : brief}</p>
    </details>
  );
}

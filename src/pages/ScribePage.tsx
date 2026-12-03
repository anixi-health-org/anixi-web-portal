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
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ScribeNewSessionForm } from '../components/scribe/ScribeNewSessionForm';
import { ScribeSidebar } from '../components/scribe/ScribeSidebar';
import { PracticePatientPicker } from '../components/clinic/PracticePatientPicker';
import { TemplateSelect } from '../components/scribe/TemplateSelect';
import { PageShell } from '../components/page-layout';
import {
  scribeBtnPrimary,
  scribeBtnSecondary,
  scribeBtnSm,
  scribeFieldLabel,
  scribeInput,
  scribeChip,
  scribeTextarea,
} from '../lib/scribeUi';
import { ClinicPanelHeader } from '../components/clinic/ClinicPanelHeader';
import { AyahChartSources } from '../components/ayah/AyahChartSources';
import { useAuth } from '../hooks/AuthContext';
import { getDoctorAppointments } from '../services/appointmentService';
import type { Appointment } from '../types';
import { DictationControls } from '../components/clinical/DictationControls';
import { EvidenceAnswerView, EvidenceAsk } from '../components/evidence/EvidencePanel';
import { canDoctorStartVideoCall } from '../utils/teleconsult';
import { AfterVisitTray } from '../components/scribe/AfterVisitTray';
import { LiveDraftPanel } from '../components/scribe/LiveDraftPanel';
import { PatientRecordRail } from '../components/scribe/PatientRecordRail';
import { SourceButton, WhatWasSaid } from '../components/scribe/WhatWasSaid';
import { useLiveScribe } from '../hooks/useLiveScribe';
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

type SpeakerTone = 'clinician' | 'patient' | 'other' | 'unknown';

function speakerMeta(session: ScribeSession, speaker: string): { label: string; tone: SpeakerTone; key: string } {
  const id = (speaker || '').trim();
  const role = session.speakerRoles?.[id] ?? session.speakerRoles?.[speaker];
  if (role === 'clinician') return { label: 'You', tone: 'clinician', key: 'clinician' };
  if (role === 'patient') return { label: 'Patient', tone: 'patient', key: 'patient' };
  if (role === 'other') return { label: 'Other', tone: 'other', key: 'other' };
  if (id === '1') return { label: 'You', tone: 'clinician', key: 'clinician' };
  if (id === '2') return { label: 'Patient', tone: 'patient', key: 'patient' };
  if (id === '3') return { label: 'Other', tone: 'other', key: 'other' };
  if (id) return { label: `Speaker ${id}`, tone: 'other', key: id };
  return { label: 'Voice', tone: 'unknown', key: 'unknown' };
}

function speakerLabel(session: ScribeSession, speaker: string) {
  return speakerMeta(session, speaker).label;
}

const endSessionBtnClass =
  'inline-flex items-center gap-1.5 !border-red-200 !bg-red-50 !text-red-800 ring-1 ring-red-200/80 hover:!bg-red-100';

function speakerBadgeClass(tone: SpeakerTone) {
  const base = 'inline-block rounded-md border px-2 py-1 text-[11px] font-semibold leading-none';
  switch (tone) {
    case 'clinician':
      return `${base} border-[#427160]/50 bg-[#eef4f1] text-[#2d5545]`;
    case 'patient':
      return `${base} border-[#3d7a9e]/45 bg-[#eaf4fa] text-[#24566e]`;
    case 'other':
      return `${base} border-[#a08b6a]/45 bg-[#faf7f2] text-[#5c4d3a]`;
    default:
      return `${base} border-[var(--glass-edge)] bg-white/90 text-[#65758b]`;
  }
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
  const [defaultKey, setDefaultKey] = useState('soap_consult');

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
      .then((data) => {
        setTemplates(data.templates);
        if (data.defaultKey) setDefaultKey(data.defaultKey);
      })
      .catch(() => setTemplates([]));
  }, [loadSessions]);

  const recentSessions = sessions.map((row) => ({
    id: row.id,
    patientName: row.patientName || 'Unnamed patient',
    createdAt: new Date(row.createdAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }),
    statusLabel: STATUS_LABEL[row.status] ?? row.status,
  }));

  return (
    <PageShell maxWidth="wide" className="flex min-h-0 flex-1 flex-col !pb-0 sm:!pb-0">
      <div className="flex min-h-0 flex-1 flex-col gap-4 lg:min-h-full lg:flex-row lg:items-stretch">
        {!sessionId ? (
          <ScribeSidebar
            activeSessionId={sessionId}
            onNewSession={() => navigate('/scribe')}
            schedule={<TodaySchedule />}
            inbox={<InboxPanel />}
            tasks={<TaskPanel refreshKey={sessions.length} />}
            sessions={recentSessions}
          />
        ) : null}
        <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden lg:min-h-full">
          {sessionId ? (
            <SessionView
              key={sessionId}
              sessionId={sessionId}
              templates={templates}
              defaultKey={defaultKey}
              onChanged={loadSessions}
              onDiscarded={() => {
                void loadSessions();
                navigate('/scribe');
              }}
            />
          ) : (
            <ScribeNewSessionForm
              templates={templates}
              defaultKey={defaultKey}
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

function SessionView({
  sessionId,
  templates,
  defaultKey,
  onChanged,
  onDiscarded,
}: {
  sessionId: string;
  templates: NoteTemplate[];
  defaultKey: string;
  onChanged: () => void;
  onDiscarded: () => void;
}) {
  const navigate = useNavigate();
  const [session, setSession] = useState<ScribeSession | null>(null);
  const [segments, setSegments] = useState<TranscriptSegment[]>([]);
  const [tab, setTab] = useState<'transcript' | 'note'>('transcript');
  const [script, setScript] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sections, setSections] = useState<NoteSection[]>([]);
  const [context, setContext] = useState('');
  const [sent, setSent] = useState(false);
  const [sourceView, setSourceView] = useState<string[] | null>(null);

  const live = useLiveScribe(sessionId, (incoming) => setSegments((prev) => [...prev, ...incoming]));
  const stopLive = async () => {
    await live.stop();
  };

  const apply = useCallback((next: ScribeSession) => {
    setSession(next);
    setSegments(next.segments ?? []);
    setSections(next.note?.sections ?? []);
    setContext(next.contextNotes);
  }, []);

  useEffect(() => {
    void scribeApi
      .get(sessionId)
      .then((next) => {
        apply(next);
        // A session with a note opens on it.
        if (next.note?.sections?.length) setTab('note');
      })
      .catch(() => setError('This session could not be opened.'));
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

  // Video consultations: Ayah writes the note on the server after the call. Check until it is ready.
  const waitingForAyah =
    session?.mode === 'teleconsult' && !session.note?.sections?.length &&
    ['ready', 'recording', 'paused', 'generating'].includes(session.status);
  useEffect(() => {
    if (!waitingForAyah) return;
    const timer = window.setInterval(() => {
      void scribeApi.get(sessionId).then((next) => {
        apply(next);
        if (next.note?.sections?.length) setTab('note');
      }).catch(() => undefined);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [waitingForAyah, sessionId, apply]);

  const speakers = useMemo(
    // Video calls and settled recordings already say who is who; only unnamed voices need picking.
    () =>
      Array.from(
        new Set(segments.map((s) => s.speaker).filter((sp) => sp && sp !== 'clinician' && sp !== 'patient')),
      ).sort(),
    [segments],
  );

  const marked = useMemo(() => new Set(session?.markedSegments ?? []), [session?.markedSegments]);
  const markMoment = useCallback(() => {
    const last = segments[segments.length - 1];
    if (!session || !last || marked.has(last.id)) return;
    void scribeApi
      .update(session.id, { markedSegments: [...Array.from(marked), last.id] })
      .then(apply)
      .catch(() => undefined);
  }, [session, segments, marked, apply]);

  // Shortcuts while recording: P pauses or resumes, M marks the last line. Ignored while typing.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return;
      const key = event.key.toLowerCase();
      if (key === 'm' && (live.state === 'recording' || live.state === 'paused')) {
        event.preventDefault();
        markMoment();
      } else if (key === 'p' && live.state === 'recording') {
        event.preventDefault();
        live.pause();
      } else if (key === 'p' && live.state === 'paused') {
        event.preventDefault();
        live.resume();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [live, markMoment]);

  if (!session) {
    return <p className="text-sm text-[#65758b]">{error ?? 'Loading...'}</p>;
  }

  const recordingLocked = session.status === 'finalised';
  const needsConsent = session.status === 'consent_needed';
  const extras = session.note?.extras ?? {};
  const captureLive = live.state === 'recording' || live.state === 'paused';
  const endRecording = () =>
    run('stop', async () => {
      await stopLive();
      return scribeApi.labelSpeakers(session.id);
    });
  const leaveSession = () => {
    void (async () => {
      if (captureLive) {
        if (!window.confirm('End recording and return to Scribe?')) return;
        await stopLive();
        try {
          const next = await scribeApi.labelSpeakers(session.id);
          apply(next);
          onChanged();
        } catch {
          /* transcript is still saved */
        }
      }
      navigate('/scribe');
    })();
  };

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

  const templateName =
    templates.find((t) => t.key === session.templateKey)?.name ?? session.note?.templateName ?? 'SOAP consult';
  /** Before a note exists this only sets the layout; afterwards Ayah rewrites the note in the new one. */
  const chooseTemplate = (key: string) => {
    if (!key || key === session.templateKey) return;
    if (!sections.length) {
      void run('template', () => scribeApi.update(session.id, { templateKey: key }));
      return;
    }
    const name = templates.find((t) => t.key === key)?.name ?? 'this template';
    if (window.confirm(`Rewrite the note as ${name}? Ayah writes it again from the visit, and changes you made to this draft are replaced.`)) {
      void generate(key);
    }
  };

  const modeLabel = MODES.find((m) => m.value === session.mode)?.label ?? 'Visit';
  const languageLabel =
    SCRIBE_LANGUAGES.find((l) => l.code === session.language)?.label ?? session.language;
  const statusLabel = STATUS_LABEL[session.status] ?? session.status;

  return (
    <div className="clinic-panel flex min-h-0 flex-1 flex-col overflow-hidden">
      <ClinicPanelHeader
        eyebrow="Active session"
        title={session.patientName || 'Unnamed patient'}
        titleExtra={
          <span className={scribeChip}>{statusLabel}</span>
        }
        description={`${modeLabel} · ${languageLabel} · ${templateName}`}
        actions={
          !recordingLocked ? (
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
              className={clsx(scribeBtnSecondary, scribeBtnSm, 'inline-flex items-center gap-1.5')}
            >
              <TrashIcon className="h-4 w-4" /> Discard
            </button>
          ) : null
        }
      />

      {session.patientId && session.status !== 'finalised' ? (
        <div className="shrink-0 border-b border-[var(--glass-edge)] px-4 py-2 sm:px-5">
          <PreVisitBrief sessionId={session.id} />
        </div>
      ) : null}

      {needsConsent ? (
        <div className="shrink-0 border-b border-amber-200/80 bg-amber-50/70 px-4 py-3 sm:px-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-amber-950">Confirm consent before recording</p>
              <details className="mt-1 text-sm text-amber-900/90">
                <summary className="cursor-pointer select-none font-medium text-anixi-green hover:underline">
                  Read consent script to the patient
                </summary>
                {script ? (
                  <p className="mt-2 rounded-xl border border-amber-200/60 bg-white/70 px-3 py-2.5 text-sm leading-relaxed italic text-[#344256]">
                    {script}
                  </p>
                ) : null}
              </details>
            </div>
            <div className="flex shrink-0">
              <button
                type="button"
                onClick={() => void run('consent', () => scribeApi.consent(session.id, 'verbal'))}
                className={clsx(scribeBtnPrimary, scribeBtnSm)}
              >
                Patient agreed
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {waitingForAyah ? (
        <p className="shrink-0 border-b border-[var(--glass-edge)] bg-[#eef4f1] px-4 py-2.5 text-sm text-[#344256] sm:px-5">
          {session.status === 'generating'
            ? 'Ayah is writing the note, prescription draft and next steps. This takes about a minute.'
            : 'Ayah is taking notes in the video call. The note appears here when the call ends.'}
        </p>
      ) : null}

      {!needsConsent && !recordingLocked && session.mode !== 'teleconsult' ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-[var(--glass-edge)] bg-white/30 px-4 py-2.5 sm:gap-3 sm:px-5">
          {live.state === 'recording' ? (
            <button
              type="button"
              onClick={live.pause}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-white ring-1 ring-[var(--glass-edge)]"
              aria-label="Pause"
            >
              <PauseIcon className="h-5 w-5 text-[#344256]" />
            </button>
          ) : live.state === 'paused' ? (
            <button
              type="button"
              onClick={live.resume}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-anixi-green"
              aria-label="Resume"
            >
              <PlayIcon className="h-5 w-5 text-white" />
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={live.state === 'connecting'}
                onClick={() => void live.start()}
                className={clsx(
                  scribeBtnPrimary,
                  'inline-flex items-center gap-2 !rounded-full !px-4 !py-2 disabled:opacity-60',
                )}
              >
                <MicrophoneIcon className="h-5 w-5" />
                {live.state === 'connecting'
                  ? 'Connecting…'
                  : segments.length
                    ? 'Resume'
                    : 'Start recording'}
              </button>
            </>
          )}
          {captureLive ? (
            <button
              type="button"
              disabled={busy === 'stop'}
              onClick={() => void endRecording()}
              className={clsx(
                scribeBtnSecondary,
                endSessionBtnClass,
                'gap-2 !rounded-full !px-4 !py-2 text-sm font-semibold',
              )}
            >
              <StopIcon className="h-5 w-5 shrink-0" />
              {busy === 'stop' ? 'Ending…' : 'End recording'}
            </button>
          ) : session.status === 'paused' || segments.length ? (
            <button
              type="button"
              onClick={leaveSession}
              className={clsx(
                scribeBtnSecondary,
                endSessionBtnClass,
                'gap-2 !rounded-full !px-4 !py-2 text-sm font-semibold',
              )}
            >
              <StopIcon className="h-5 w-5 shrink-0" />
              End session
            </button>
          ) : null}
          {live.state === 'recording' || live.state === 'paused' ? (
            <button
              type="button"
              onClick={markMoment}
              disabled={!segments.length}
              title="Mark the last line as important (M). Pause or resume with P."
              className={clsx(scribeBtnSecondary, scribeBtnSm, 'disabled:opacity-50')}
            >
              Mark this moment
            </button>
          ) : null}
          <span className="font-mono text-sm tabular-nums text-[#344256]">
            {clock(session.recordedSeconds + live.seconds)}
          </span>
          <div
            className="h-2 w-20 overflow-hidden rounded-full bg-white/80 ring-1 ring-[var(--glass-edge)]"
            aria-hidden
          >
            <div
              className="h-full bg-anixi-green transition-all"
              style={{ width: `${Math.min(100, live.level * 160)}%` }}
            />
          </div>
          <div className="hidden flex-1 sm:block" />
          <div className="w-full sm:w-auto sm:min-w-[12.5rem]">
            <TemplateSelect
              variant="toolbar"
              templates={templates}
              value={session.templateKey}
              defaultKey={defaultKey}
              disabled={busy === 'generate'}
              onChange={chooseTemplate}
            />
          </div>
          <button
            type="button"
            title={!segments.length && !context.trim() ? 'Record the visit or add context first' : undefined}
            disabled={busy === 'generate' || (!segments.length && !context.trim())}
            onClick={() => {
              const edited = sections.some((s, i) => s.text !== session.note?.sections?.[i]?.text);
              if (edited && !window.confirm('Rewrite the note? Changes you made to this draft are replaced.')) return;
              void generate();
            }}
            className={clsx(scribeBtnPrimary, 'ml-auto disabled:opacity-50 sm:ml-0')}
          >
            {busy === 'generate'
              ? 'Writing note…'
              : session.note?.sections?.length
                ? 'Rewrite note'
                : 'Write note'}
          </button>
        </div>
      ) : null}

      {live.notice ? (
        <p className="shrink-0 border-b border-amber-100 bg-amber-50 px-4 py-2 text-sm text-amber-900 sm:px-5">{live.notice}</p>
      ) : null}
      {live.error || error ? (
        <p className="shrink-0 border-b border-red-100 bg-red-50 px-4 py-2 text-sm text-red-700 sm:px-5">
          {live.error ?? error}
        </p>
      ) : null}

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-4 py-3 sm:px-5 sm:py-4">
        <div
          role="tablist"
          aria-label="Visit capture"
          className="grid w-full max-w-md shrink-0 grid-cols-2 gap-1.5 rounded-xl border border-[var(--glass-edge)] bg-[#f6f8f7]/90 p-1.5 sm:max-w-lg"
        >
          {(
            [
              { key: 'transcript' as const, label: 'Transcript' },
              { key: 'note' as const, label: 'Note' },
            ] as const
          ).map(({ key, label }) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={clsx(
                'rounded-lg px-6 py-2.5 text-sm font-semibold transition-all duration-200',
                tab === key
                  ? 'bg-[#427160] text-white shadow-[0_2px_8px_rgba(66,113,96,0.28)] ring-1 ring-[#427160]/40'
                  : 'text-[#65758b] hover:bg-white/90 hover:text-[#344256]',
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="mt-3 min-h-0 flex-1 overflow-y-auto rounded-2xl border border-[var(--glass-edge)] bg-white/45 p-1 sm:p-2">
          {tab === 'transcript' ? (
            <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_280px]">
            <div className="flex min-h-[min(420px,50vh)] flex-col">
              {speakers.length > 1 ? (
                <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-[#65758b]">
                  <span className="font-medium">Your voice:</span>
                  {speakers.map((speaker) => (
                    <button
                      key={speaker}
                      type="button"
                      onClick={() => setRole(speaker, 'clinician')}
                      className={clsx(
                        'rounded-full px-2.5 py-1 text-xs font-semibold ring-1 transition',
                        session.speakerRoles?.[speaker] === 'clinician'
                          ? 'bg-anixi-green text-white ring-anixi-green'
                          : 'bg-white/60 ring-[var(--glass-edge)] text-[#344256] hover:bg-white',
                      )}
                    >
                      Speaker {speaker}
                    </button>
                  ))}
                </div>
              ) : null}
              {session.transcriptPurged ? (
                <p className="text-sm text-[#65758b]">Transcript removed after retention.</p>
              ) : null}
              <div className="glass-stat min-h-0 flex-1 rounded-2xl p-4 sm:p-5">
                <div className="space-y-1">
                  {segments.map((segment, index) => {
                    const meta = speakerMeta(session, segment.speaker);
                    const prev = index > 0 ? speakerMeta(session, segments[index - 1].speaker) : null;
                    const showBadge = !prev || prev.key !== meta.key;
                    return (
                      <div
                        key={segment.id}
                        className={clsx(
                          'grid grid-cols-[5.25rem_minmax(0,1fr)] items-start gap-3',
                          showBadge ? 'mt-3 first:mt-0' : 'mt-0.5',
                          marked.has(segment.id) && 'rounded-lg bg-[#eef4f1]/80 py-2 pl-2 ring-1 ring-[#427160]/15',
                        )}
                      >
                        <div className="pt-0.5">
                          {showBadge ? (
                            <span className={speakerBadgeClass(meta.tone)}>{meta.label}</span>
                          ) : (
                            <span className="sr-only">{meta.label}</span>
                          )}
                        </div>
                        <p className="text-sm leading-relaxed text-[#1a4d4d]">{segment.text}</p>
                      </div>
                    );
                  })}
                  {live.partial ? (
                    <p className="mt-3 border-t border-[var(--glass-edge)] pt-3 text-sm italic text-[#65758b]">
                      {live.partial}
                    </p>
                  ) : null}
                </div>
                {!segments.length && !live.partial ? (
                  <div className="flex h-full min-h-[200px] flex-col items-center justify-center text-center">
                    <MicrophoneIcon className="h-10 w-10 text-anixi-green/40" />
                    <p className="mt-3 text-sm font-medium text-[#344256]">Ready to capture the visit</p>
                    <p className="mt-1 max-w-sm text-xs text-[#65758b]">
                      {needsConsent
                        ? 'Confirm consent, then start recording.'
                        : 'Start recording. Lines appear here as you speak.'}
                    </p>
                  </div>
                ) : null}
              </div>
            </div>
            <div className="space-y-4">
              {session.mode !== 'dictation' && !recordingLocked ? (
                <aside aria-label="Ayah's draft so far" className="glass-stat rounded-2xl p-4">
                  <LiveDraftPanel sessionId={session.id} active={live.state === 'recording'} />
                </aside>
              ) : null}
              <aside aria-label="Patient record" className="glass-stat h-fit rounded-2xl p-4">
                <h2 className="mb-3 text-sm font-semibold text-[#344256]">From the record</h2>
                <PatientRecordRail patientId={session.patientId} />
              </aside>
            </div>
            </div>
          ) : null}

          {tab === 'note' ? (
        <div className={clsx(session.note?.structured && 'grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]')}>
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {sections.length ? (
              <span className="text-xs text-[#65758b]">
                {session.note?.templateName || templateName}
                {recordingLocked ? '' : ' · switch template above to rewrite it'}
              </span>
            ) : null}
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
                className={clsx(scribeBtnPrimary, scribeBtnSm, 'disabled:opacity-50')}
              >
                <CheckCircleIcon className="h-4 w-4" /> Save to chart
              </button>
            ) : null}
            {session.status === 'finalised' ? (
              <span className="text-xs font-semibold text-[#427160]">Saved to the chart</span>
            ) : null}
          </div>
          {!session.patientId && !recordingLocked && sections.length ? (
            <LinkPatient
              onLink={(patientId, name) =>
                void run('link', () => scribeApi.update(session.id, { patientId, patientLabel: name }))
              }
            />
          ) : null}
          {!session.note?.structured && extras.red_flags && !/^-?\s*none/i.test(extras.red_flags.trim()) ? (
            <div className="flex gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-900 ring-1 ring-red-100">
              <ExclamationTriangleIcon className="h-5 w-5 shrink-0" />
              <span className="whitespace-pre-wrap">{extras.red_flags}</span>
            </div>
          ) : null}
          {!sections.length ? (
            <p className="text-sm text-[#65758b]">
              Record the visit, then choose Write note. Ayah writes it as {templateName}, one heading per section.
            </p>
          ) : null}
          {session.note?.structured?.summary?.text ? (
            <p className="rounded-xl bg-[#eef4f1] px-4 py-3 text-sm leading-relaxed text-[#344256]">
              {session.note.structured.summary.text}{' '}
              <SourceButton sources={session.note.structured.summary.sources} onOpen={setSourceView} />
            </p>
          ) : null}
          {sections.map((section, index) => (
            <div key={section.key}>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#1d2939]">{section.title}</h3>
                <div className="flex items-center gap-2">
                  <SourceButton sources={section.sources} onOpen={setSourceView} />
                  <button type="button" onClick={() => void copy(section.text)} className="text-xs text-[#65758b]">
                    Copy
                  </button>
                </div>
              </div>
              <textarea
                value={section.text}
                disabled={session.status === 'finalised'}
                onChange={(e) =>
                  setSections((prev) => prev.map((s, i) => (i === index ? { ...s, text: e.target.value } : s)))
                }
                onBlur={() => void scribeApi.update(session.id, { sections }).catch(() => undefined)}
                rows={Math.min(14, Math.max(3, section.text.split('\n').length + 1))}
                className={clsx(scribeTextarea, 'mt-1')}
              />
            </div>
          ))}
          {sections.length && !session.note?.structured ? (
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
        {session.note?.structured ? (
          <aside className="glass-stat h-fit rounded-2xl p-4 xl:sticky xl:top-0">
            <AfterVisitTray
              session={session}
              structured={session.note.structured}
              onOpenSources={setSourceView}
              onChanged={() => void scribeApi.get(session.id).then(apply).then(onChanged)}
            />
          </aside>
        ) : null}
        </div>
          ) : null}
        </div>
      </div>

      <WhatWasSaid
        sources={sourceView}
        segments={segments}
        speakerLabel={(speaker) => speakerLabel(session, speaker)}
        onClose={() => setSourceView(null)}
      />

    </div>
  );
}

/** A visit started without a roster patient: link one so the note can go into their chart. */
function LinkPatient({ onLink }: { onLink: (patientId: string, name: string) => void }) {
  const { practiceSession } = useAuth();
  const practiceId = practiceSession?.practice?.id;
  return (
    <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950 ring-1 ring-amber-100">
      <p className="font-semibold">This visit is not linked to a patient</p>
      <p className="mt-0.5 text-xs">
        {practiceId
          ? 'Find them on the roster to save the note to their chart, or copy the note instead.'
          : 'Copy the note into your own records, or start the session from a patient on your roster.'}
      </p>
      {practiceId ? (
        <PracticePatientPicker
          className="mt-2"
          practiceId={practiceId}
          value=""
          source="panel"
          onChange={(id, patient) => onLink(id, patient?.displayName ?? '')}
        />
      ) : null}
    </div>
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
    <div className="border-t border-[var(--glass-edge)] pt-3">
      <h2 className={scribeFieldLabel}>My tasks</h2>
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
          className={clsx(scribeInput, '!mt-2 !py-1.5 !text-xs')}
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
    <div className="border-t border-[var(--glass-edge)] pt-3">
      <h2 className={scribeFieldLabel}>Today</h2>
      <ul className="mt-2 space-y-1">
        {rows.map((a) => {
          const video = canDoctorStartVideoCall(a);
          return (
            <li key={a.id} className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 hover:bg-[#f6f8f7]">
              <span className="min-w-0">
                <span className="block truncate text-sm text-[#344256]">{a.patientName}</span>
                <span className="text-xs text-[#65758b]">{a.time}{video ? ', video' : ''}</span>
              </span>
              <button
                type="button"
                onClick={() =>
                  video
                    ? navigate(`/teleconsult/${a.id}`)
                    : navigate(
                        `/scribe?${new URLSearchParams({
                          mode: 'in_person',
                          appointmentId: a.id,
                          patientId: a.patientId,
                          patientName: a.patientName,
                        }).toString()}`,
                      )
                }
                className="shrink-0 rounded-lg px-2.5 py-1 text-xs font-semibold text-[#427160] ring-1 ring-[#cfe0d8] hover:bg-white"
              >
                {video ? 'Join video' : 'Start'}
              </button>
            </li>
          );
        })}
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
    <div className="border-t border-[var(--glass-edge)] pt-3">
      <h2 className={scribeFieldLabel}>Documents to review ({items.length})</h2>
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
  const [sources, setSources] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  return (
    <details
      className="rounded-xl border border-[var(--glass-edge)] bg-white/40 px-3 py-2 text-sm"
      onToggle={(e) => {
        if ((e.target as HTMLDetailsElement).open && brief === null && !loading) {
          setLoading(true);
          void scribeApi
            .brief(sessionId)
            .then((data) => {
              setBrief(data.brief);
              setSources(Array.isArray(data.sources) ? data.sources.map(String) : []);
            })
            .catch(() => setBrief('The brief could not be prepared.'))
            .finally(() => setLoading(false));
        }
      }}
    >
      <summary className="cursor-pointer font-semibold text-anixi-green">Before the visit</summary>
      <p className="mt-2 whitespace-pre-wrap text-[#344256]">
        {loading ? 'Ayah is reading the chart…' : brief}
      </p>
      <AyahChartSources sources={sources} />
    </details>
  );
}

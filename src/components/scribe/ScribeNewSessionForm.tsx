import clsx from 'clsx';
import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { PracticePatientPicker } from '../clinic/PracticePatientPicker';
import { ClinicPanelHeader } from '../clinic/ClinicPanelHeader';
import { VisitModeSegment } from './VisitModeCards';
import { TemplateSelect, templateSectionList } from './TemplateSelect';
import { useAuth } from '../../hooks/AuthContext';
import {
  SCRIBE_LANGUAGES,
  scribeApi,
  type NoteTemplate,
  type ScribeMode,
} from '../../services/scribeService';
import {
  scribeFieldHint,
  scribeFieldLabel,
  scribeBtnPrimary,
  scribeBtnSecondary,
  scribeBtnSm,
  scribeInput,
  scribeOutlineBtn,
} from '../../lib/scribeUi';

function SetupStep({
  step,
  title,
  children,
  className,
}: {
  step: string;
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={clsx('min-w-0', className)}>
      <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-anixi-green">{step}</p>
      <h3 className="mt-0.5 text-sm font-semibold text-[#1a4d4d]">{title}</h3>
      <div className="mt-2.5">{children}</div>
    </section>
  );
}

type Props = {
  templates: NoteTemplate[];
  /** The clinician's default template; new sessions start with it. */
  defaultKey: string;
  onCreated: (id: string) => void;
};

export function ScribeNewSessionForm({ templates, defaultKey, onCreated }: Props) {
  const { practiceSession } = useAuth();
  const [params] = useSearchParams();
  const practiceId = practiceSession?.practice?.id ?? '';

  const initialGuest =
    Boolean(params.get('patientName') && !params.get('patientId')) || !practiceId;

  const [patientId, setPatientId] = useState(params.get('patientId') ?? '');
  const [patientLabel, setPatientLabel] = useState(params.get('patientName') ?? '');
  const [guestEntry, setGuestEntry] = useState(initialGuest);
  const [mode, setMode] = useState<ScribeMode>((params.get('mode') as ScribeMode) || 'in_person');
  const [language, setLanguage] = useState('en-ZA');
  // "Use this template" on the templates page opens here with ?templateKey=.
  const [templateKey, setTemplateKey] = useState(params.get('templateKey') ?? '');
  const chosenTemplate = templateKey || defaultKey;
  useEffect(() => {
    // A template that was deleted or is no longer shared: fall back to the default.
    if (templateKey && templates.length && !templates.some((t) => t.key === templateKey)) setTemplateKey('');
  }, [templateKey, templates]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const patientSummary = useMemo(() => {
    if (patientId && patientLabel) return patientLabel;
    if (guestEntry && patientLabel.trim()) return patientLabel.trim();
    if (patientId) return 'Roster patient';
    return 'No patient selected';
  }, [guestEntry, patientId, patientLabel]);

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const session = await scribeApi.create({
        patientId: patientId || undefined,
        patientLabel: patientLabel.trim() || undefined,
        appointmentId: params.get('appointmentId') ?? undefined,
        practiceId: practiceId || undefined,
        mode,
        language,
        templateKey: chosenTemplate || undefined,
      });
      onCreated(session.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start the session.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="clinic-panel flex min-h-0 flex-1 flex-col overflow-hidden lg:min-h-full">
      <ClinicPanelHeader
        eyebrow="Scribe"
        title="New session"
        actions={
          <div className="flex flex-col items-stretch gap-1 sm:items-end">
            <button
              type="button"
              disabled={busy}
              onClick={() => void create()}
              className={clsx(scribeBtnPrimary, 'min-h-10 min-w-[10rem] px-5 text-sm')}
            >
              {busy ? 'Starting…' : 'Continue to recording'}
            </button>
            <p className="text-right text-[11px] text-[#94a3b8]">
              <span className="font-medium text-[#65758b]">{patientSummary}</span>
              <span className="hidden sm:inline"> · ready when you are</span>
            </p>
          </div>
        }
      />

      {error ? (
        <p className="shrink-0 border-b border-red-100 bg-red-50 px-4 py-2 text-sm text-red-700 sm:px-5">
          {error}
        </p>
      ) : null}

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="flex min-h-0 flex-1 justify-center overflow-y-auto p-4 sm:p-6">
          <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 pb-2">
          <SetupStep step="Step 1" title="How is this visit happening?">
            <VisitModeSegment value={mode} onChange={setMode} />
          </SetupStep>

          <SetupStep step="Step 2" title="Who is the visit for?">
            {!guestEntry && practiceId ? (
              <>
                <PracticePatientPicker
                  practiceId={practiceId}
                  value={patientId}
                  onChange={(id, patient) => {
                    setPatientId(id);
                    setPatientLabel(patient?.displayName ?? '');
                  }}
                  placeholder="Search name, email, or phone"
                  source="panel"
                />
                <button
                  type="button"
                  onClick={() => {
                    setGuestEntry(true);
                    setPatientId('');
                  }}
                  className="mt-2 text-xs font-semibold text-anixi-green hover:underline"
                >
                  Not on the roster? Enter a name
                </button>
              </>
            ) : (
              <>
                <input
                  value={patientLabel}
                  onChange={(e) => setPatientLabel(e.target.value)}
                  placeholder="Patient name (optional for dictation-only)"
                  className={scribeInput}
                />
                {practiceId ? (
                  <button
                    type="button"
                    onClick={() => {
                      setGuestEntry(false);
                      setPatientLabel('');
                    }}
                    className="mt-2 text-xs font-semibold text-anixi-green hover:underline"
                  >
                    Search clinic roster instead
                  </button>
                ) : null}
              </>
            )}
          </SetupStep>

          <SetupStep step="Step 3" title="Note settings">
            <div className="grid gap-4">
              <label className="block min-w-0">
                <span className={scribeFieldLabel}>Language spoken</span>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className={scribeInput}
                >
                  {SCRIBE_LANGUAGES.map((row) => (
                    <option key={row.code} value={row.code}>
                      {row.label}
                    </option>
                  ))}
                </select>
                <span className={scribeFieldHint}>Written note stays in English.</span>
              </label>
              <div className="block min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className={scribeFieldLabel}>Template</span>
                  <Link
                    to="/scribe/templates"
                    className={clsx(scribeBtnSecondary, scribeBtnSm, scribeOutlineBtn, '!mt-0 !px-3')}
                  >
                    Manage templates
                  </Link>
                </div>
                <TemplateSelect
                  templates={templates}
                  value={chosenTemplate}
                  defaultKey={defaultKey}
                  onChange={setTemplateKey}
                />
                {templateSectionList(templates, chosenTemplate) ? (
                  <span className={scribeFieldHint}>
                    Ayah writes: {templateSectionList(templates, chosenTemplate)}. You can switch template after
                    recording too.
                  </span>
                ) : null}
              </div>
            </div>
          </SetupStep>
          </div>
        </div>
      </div>
    </div>
  );
}

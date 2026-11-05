import clsx from 'clsx';
import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { PracticePatientPicker } from '../clinic/PracticePatientPicker';
import { ClinicPanelHeader } from '../clinic/ClinicPanelHeader';
import { AyahBottomDock } from '../ayah/AyahBottomDock';
import { VisitModeSegment } from './VisitModeCards';
import { ScribeSetupFooter } from './ScribeSetupFooter';
import { TemplateSelect, templateSectionList } from './TemplateSelect';
import { SCRIBE_CONTEXT_PHRASES } from '../../lib/scribeComposerPhrases';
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
  scribeBtnSecondary,
  scribeBtnSm,
  scribeInput,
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
  const [contextNotes, setContextNotes] = useState('');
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
    <div className="clinic-panel flex min-h-0 flex-1 flex-col overflow-hidden">
      <ClinicPanelHeader
        eyebrow="Scribe"
        title="New session"
        description="Choose how you’re seeing the patient, link them on the roster if you can, then continue to recording."
      />

      <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="grid lg:grid-cols-2 lg:divide-x lg:divide-[var(--glass-edge)]">
        <div className="flex flex-col gap-5 p-4 sm:p-5">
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
        </div>

        <div className="flex min-h-0 flex-col gap-5 p-4 sm:p-5">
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
                  <Link to="/scribe/templates" className={clsx(scribeBtnSecondary, scribeBtnSm, '!mt-0 !px-2')}>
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

      <AyahBottomDock
        value={contextNotes}
        onChange={setContextNotes}
        typewriterPhrases={SCRIBE_CONTEXT_PHRASES}
        placeholder="Reason for visit, results to review, or exam findings you want in the note…"
        hint="Saved with this session · Ayah weaves this into the note"
      />

      <ScribeSetupFooter
        error={error}
        busy={busy}
        onContinue={() => void create()}
        summary={patientSummary}
      />
    </div>
  );
}

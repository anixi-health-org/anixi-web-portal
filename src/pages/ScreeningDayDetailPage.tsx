import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeftIcon } from '@heroicons/react/24/outline';
import clsx from 'clsx';
import { useAuth } from '../hooks/useAuth';
import { PageHeader, PageShell } from '../components/page-layout';
import { Toast } from '../components/ui/Toast';
import { ListRowsSkeleton } from '../components/ui';
import {
  FieldError,
  PreventionModal,
  TonePill,
  fieldClass,
  primaryButtonClass,
  secondaryButtonClass,
} from '../components/prevention/PreventionModal';
import { ReferralFormModal } from '../components/prevention/ReferralFormModal';
import {
  EMPTY_SCREENING_FORM,
  canActClinically,
  computeBmi,
  describeScreeningResults,
  followUpLabel,
  formatDateTime,
  invitationStatusLabel,
  screeningFormFromResults,
  validateScreeningForm,
  type ScreeningFormErrors,
  type ScreeningFormValues,
  type Tone,
} from '../lib/prevention';
import {
  getPracticeScreening,
  recordScreeningResult,
  type ScreeningEventDetail,
  type ScreeningRosterEntry,
  type ScreeningTest,
} from '../services/preventionService';

function rosterTone(entry: ScreeningRosterEntry): Tone {
  if (entry.status === 'attended') return entry.followUp.length > 0 ? 'warn' : 'good';
  if (entry.status === 'missed') return 'neutral';
  return 'info';
}

/** One screening day: the roster of Warriors who accepted, with result capture and follow-up referrals. */
const ScreeningDayDetailPage: React.FC = () => {
  const { eventId } = useParams<{ eventId: string }>();
  const { user, practiceSession } = useAuth();
  const practiceId = practiceSession?.practice?.id;
  const canAct = canActClinically(practiceSession, user?.role);

  const [event, setEvent] = useState<ScreeningEventDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [recording, setRecording] = useState<ScreeningRosterEntry | null>(null);
  const [referring, setReferring] = useState<ScreeningRosterEntry | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'warning' } | null>(null);

  const load = useCallback(async () => {
    if (!practiceId || !eventId) return;
    setLoading(true);
    setLoadError(null);
    try {
      setEvent(await getPracticeScreening(practiceId, eventId));
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'The screening day did not load.');
    } finally {
      setLoading(false);
    }
  }, [practiceId, eventId]);

  useEffect(() => {
    void load();
  }, [load]);

  const replaceEntry = (updated: ScreeningRosterEntry) => {
    setEvent((current) =>
      current
        ? { ...current, roster: current.roster.map((row) => (row.id === updated.id ? updated : row)) }
        : current,
    );
  };

  const counts = useMemo(() => {
    const roster = event?.roster ?? [];
    return {
      accepted: roster.length,
      attended: roster.filter((r) => r.status === 'attended').length,
      missed: roster.filter((r) => r.status === 'missed').length,
      followUp: roster.filter((r) => r.status === 'attended' && r.followUp.length > 0).length,
    };
  }, [event]);

  const markMissed = async (entry: ScreeningRosterEntry) => {
    if (!practiceId || !eventId) return;
    if (!window.confirm(`Mark ${entry.patientName} as did not attend?`)) return;
    setBusyId(entry.id);
    try {
      replaceEntry(await recordScreeningResult(practiceId, eventId, entry.id, { attended: false }));
      setToast({ type: 'success', message: `${entry.patientName} marked as did not attend.` });
    } catch (err) {
      setToast({ type: 'error', message: err instanceof Error ? err.message : 'That was not saved.' });
    } finally {
      setBusyId(null);
    }
  };

  const isOpen = event?.status === 'published';

  return (
    <PageShell>
      <Link
        to="/clinic/programs?tab=screenings"
        className="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-[#65758b] hover:text-anixi-green"
      >
        <ArrowLeftIcon className="h-4 w-4" aria-hidden="true" />
        Screening days
      </Link>

      {!practiceId ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Your practice did not load. Refresh the page.
        </p>
      ) : loadError ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
          {loadError}{' '}
          <button type="button" onClick={() => void load()} className="font-semibold underline">
            Try again
          </button>
        </div>
      ) : loading || !event ? (
        <ListRowsSkeleton rows={4} />
      ) : (
        <>
          <PageHeader
            title={event.name}
            description={`For ${event.organizationName} · ${formatDateTime(event.startsAt)} · ${event.location}`}
            badge={event.status === 'cancelled' ? <TonePill tone="bad">Cancelled</TonePill> : undefined}
          />

          <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {(
              [
                ['Invited', event.invitedCount],
                ['Accepted', counts.accepted],
                ['Attended', counts.attended],
                ['Did not attend', counts.missed],
                ['Follow-up flagged', counts.followUp],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className="rounded-xl border border-[#e1e7ef] bg-white px-4 py-3 shadow-sm">
                <p className="text-xs font-semibold text-[#65758b]">{label}</p>
                <p className="mt-1 text-lg font-bold text-[#0E2340]">{value}</p>
              </div>
            ))}
          </div>

          <p className="mb-4 text-sm text-[#65758b]">
            Tests: {event.testLabels.join(', ')}. Readings above the screening range are flagged for follow-up. A flag
            is not a diagnosis.
          </p>

          {!canAct ? (
            <p className="mb-4 rounded-xl border border-[#e1e7ef] bg-[#f8fafc] px-4 py-3 text-sm text-[#65758b]">
              Only clinicians can record results or refer. You can view the roster here.
            </p>
          ) : null}
          {!isOpen ? (
            <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              This screening day is not open, so results cannot be recorded.
            </p>
          ) : null}

          {event.roster.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#c5ced9] bg-white px-6 py-10 text-center text-sm text-[#65758b]">
              No Warriors have accepted yet. People who accept the invitation in the Anixi app appear here.
            </div>
          ) : (
            <ul className="space-y-3">
              {event.roster.map((entry) => {
                const busy = busyId === entry.id;
                const flagged = entry.status === 'attended' && entry.followUp.length > 0;
                return (
                  <li
                    key={entry.id}
                    className={clsx(
                      'rounded-xl border bg-white px-4 py-4 shadow-sm sm:px-5',
                      flagged ? 'border-amber-300' : 'border-[#e1e7ef]',
                    )}
                  >
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[15px] font-semibold text-[#0E2340]">{entry.patientName}</span>
                          <TonePill tone={rosterTone(entry)}>{invitationStatusLabel(entry.status)}</TonePill>
                        </div>
                        {entry.results ? (
                          <ul className="mt-1.5 space-y-0.5 text-sm text-[#344256]">
                            {describeScreeningResults(entry.results).map((line) => (
                              <li key={line}>{line}</li>
                            ))}
                          </ul>
                        ) : null}
                        {flagged ? (
                          <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Follow-up flags">
                            {entry.followUp.map((flag) => (
                              <TonePill key={flag} tone="warn">
                                {followUpLabel(flag)}
                              </TonePill>
                            ))}
                          </div>
                        ) : null}
                        {entry.attendedAt ? (
                          <p className="mt-1.5 text-xs text-[#65758b]">Seen {formatDateTime(entry.attendedAt)}</p>
                        ) : null}
                      </div>
                      {canAct ? (
                        <div className="flex shrink-0 flex-wrap gap-2">
                          {flagged ? (
                            <button
                              type="button"
                              onClick={() => setReferring(entry)}
                              className={primaryButtonClass}
                            >
                              Refer
                            </button>
                          ) : null}
                          {isOpen ? (
                            <>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => setRecording(entry)}
                                className={secondaryButtonClass}
                              >
                                {entry.status === 'attended' ? 'Edit results' : 'Record results'}
                              </button>
                              {entry.status !== 'missed' ? (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void markMissed(entry)}
                                  className="inline-flex items-center justify-center rounded-xl px-3 py-2 text-sm font-semibold text-[#65758b] hover:bg-[#f1f5f9] disabled:opacity-60"
                                >
                                  Did not attend
                                </button>
                              ) : null}
                            </>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      {recording && event && practiceId ? (
        <ScreeningResultModal
          practiceId={practiceId}
          eventId={event.id}
          tests={event.tests}
          entry={recording}
          onClose={() => setRecording(null)}
          onSaved={(updated) => {
            replaceEntry(updated);
            setRecording(null);
            setToast(
              updated.followUp.length > 0
                ? {
                    type: 'warning',
                    message: `Saved. Follow-up flagged: ${updated.followUp.map(followUpLabel).join('; ')}.`,
                  }
                : { type: 'success', message: 'Results saved. Nothing flagged for follow-up.' },
            );
          }}
        />
      ) : null}

      {referring && practiceId ? (
        <ReferralFormModal
          practiceId={practiceId}
          patientId={referring.patientId}
          patientName={referring.patientName}
          screeningInvitationId={referring.id}
          initialReason={[
            `Screening day${event ? ` (${event.name})` : ''}: ${referring.followUp.map(followUpLabel).join('; ')}.`,
            ...describeScreeningResults(referring.results),
          ].join('\n')}
          onClose={() => setReferring(null)}
          onCreated={() => {
            setReferring(null);
            setToast({ type: 'success', message: 'Referral created. Track it under Referrals.' });
          }}
        />
      ) : null}

      {toast ? <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} /> : null}
    </PageShell>
  );
};

const ScreeningResultModal: React.FC<{
  practiceId: string;
  eventId: string;
  tests: ScreeningTest[];
  entry: ScreeningRosterEntry;
  onClose: () => void;
  onSaved: (entry: ScreeningRosterEntry) => void;
}> = ({ practiceId, eventId, tests, entry, onClose, onSaved }) => {
  const [values, setValues] = useState<ScreeningFormValues>(() =>
    entry.results ? screeningFormFromResults(entry.results) : EMPTY_SCREENING_FORM,
  );
  const [errors, setErrors] = useState<ScreeningFormErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const set = <K extends keyof ScreeningFormValues>(key: K, value: ScreeningFormValues[K]) => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined, form: undefined }));
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const checked = validateScreeningForm(tests, values);
    setErrors(checked.errors);
    if (Object.keys(checked.errors).length > 0) return;
    setSaving(true);
    setServerError(null);
    try {
      onSaved(await recordScreeningResult(practiceId, eventId, entry.id, { attended: true, results: checked.results }));
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'The results were not saved.');
    } finally {
      setSaving(false);
    }
  };

  const bmiPreview = computeBmi(Number(values.heightCm.replace(',', '.')), Number(values.weightKg.replace(',', '.')));

  const numberField = (
    key: Exclude<keyof ScreeningFormValues, 'glucoseFasting'>,
    label: string,
    unit: string,
    props: { step?: string; inputMode?: 'numeric' | 'decimal' } = {},
  ) => {
    const id = `screening-${key}`;
    const errorId = `${id}-error`;
    const message = errors[key];
    return (
      <div>
        <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-[#344256]">
          {label} <span className="font-normal text-[#94a3b8]">({unit})</span>
        </label>
        <input
          id={id}
          type="text"
          inputMode={props.inputMode ?? 'decimal'}
          autoComplete="off"
          value={values[key]}
          onChange={(e) => set(key, e.target.value)}
          aria-invalid={Boolean(message)}
          aria-describedby={message ? errorId : undefined}
          className={fieldClass}
        />
        <FieldError id={errorId} message={message} />
      </div>
    );
  };

  return (
    <PreventionModal
      title={entry.status === 'attended' ? 'Edit results' : 'Record results'}
      description={`${entry.patientName}. Leave a test blank if it was not done.`}
      onClose={onClose}
      busy={saving}
      footer={
        <>
          {errors.form || serverError ? (
            <p className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
              {serverError || errors.form}
            </p>
          ) : null}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-xl px-4 py-2.5 text-sm font-semibold text-[#65758b] hover:bg-[#f1f5f9]"
            >
              Cancel
            </button>
            <button type="submit" form="screening-result-form" disabled={saving} className={primaryButtonClass}>
              {saving ? 'Saving…' : 'Save results'}
            </button>
          </div>
        </>
      }
    >
      <form id="screening-result-form" className="space-y-5" onSubmit={(e) => void submit(e)} noValidate>
        {tests.includes('bloodPressure') ? (
          <fieldset>
            <legend className="mb-2 text-sm font-bold text-[#0E2340]">Blood pressure</legend>
            <div className="grid grid-cols-2 gap-3">
              {numberField('systolic', 'Systolic', 'mmHg', { inputMode: 'numeric' })}
              {numberField('diastolic', 'Diastolic', 'mmHg', { inputMode: 'numeric' })}
            </div>
          </fieldset>
        ) : null}

        {tests.includes('glucose') ? (
          <fieldset>
            <legend className="mb-2 text-sm font-bold text-[#0E2340]">Blood sugar</legend>
            {numberField('glucoseMmol', 'Glucose', 'mmol/L')}
            <label className="mt-2 inline-flex cursor-pointer items-center gap-2 text-sm text-[#344256]">
              <input
                type="checkbox"
                checked={values.glucoseFasting}
                onChange={(e) => set('glucoseFasting', e.target.checked)}
                className="h-4 w-4 accent-anixi-green"
              />
              Fasting sample (at least 8 hours without food)
            </label>
          </fieldset>
        ) : null}

        {tests.includes('cholesterol') ? (
          <fieldset>
            <legend className="mb-2 text-sm font-bold text-[#0E2340]">Cholesterol</legend>
            {numberField('cholesterolMmol', 'Total cholesterol', 'mmol/L')}
          </fieldset>
        ) : null}

        {tests.includes('bmi') ? (
          <fieldset>
            <legend className="mb-2 text-sm font-bold text-[#0E2340]">Weight and BMI</legend>
            <div className="grid grid-cols-2 gap-3">
              {numberField('heightCm', 'Height', 'cm')}
              {numberField('weightKg', 'Weight', 'kg')}
            </div>
            {bmiPreview != null && values.heightCm.trim() && values.weightKg.trim() ? (
              <p className="mt-2 text-sm text-[#65758b]" aria-live="polite">
                BMI {bmiPreview}
              </p>
            ) : null}
          </fieldset>
        ) : null}
      </form>
    </PreventionModal>
  );
};

export default ScreeningDayDetailPage;

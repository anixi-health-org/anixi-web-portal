import React, { useState } from 'react';
import {
  EMPTY_REFERRAL_FORM,
  REFERRAL_DESTINATIONS,
  REFERRAL_URGENCIES,
  buildReferralPayload,
  todayIso,
  validateReferralForm,
  type ReferralFormErrors,
  type ReferralFormValues,
} from '../../lib/prevention';
import { createReferral, type PreventionReferral } from '../../services/preventionService';
import { FieldError, PreventionModal, fieldClass, primaryButtonClass } from './PreventionModal';

interface ReferralFormModalProps {
  practiceId: string;
  patientId: string;
  patientName?: string | null;
  appointmentId?: string;
  /** Set when referring from a screening day; the server then links the referral to that result. */
  screeningInvitationId?: string;
  initialReason?: string;
  onClose: () => void;
  onCreated: (referral: PreventionReferral) => void;
}

/** Creates a tracked referral. The Warrior gets a push and can mark it booked or done in the app. */
export const ReferralFormModal: React.FC<ReferralFormModalProps> = ({
  practiceId,
  patientId,
  patientName,
  appointmentId,
  screeningInvitationId,
  initialReason = '',
  onClose,
  onCreated,
}) => {
  const [values, setValues] = useState<ReferralFormValues>({ ...EMPTY_REFERRAL_FORM, reason: initialReason });
  const [errors, setErrors] = useState<ReferralFormErrors>({});
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const today = todayIso();

  const set = <K extends keyof ReferralFormValues>(key: K, value: ReferralFormValues[K]) => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const submit = async (event?: React.FormEvent) => {
    event?.preventDefault();
    const found = validateReferralForm(values, today);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setSaving(true);
    setServerError(null);
    try {
      const created = await createReferral(
        practiceId,
        buildReferralPayload(values, { patientId, appointmentId, screeningInvitationId }),
      );
      onCreated(created);
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'The referral was not saved. Try again.');
    } finally {
      setSaving(false);
    }
  };

  const urgencyHint = REFERRAL_URGENCIES.find((u) => u.value === values.urgency)?.dueHint;
  const describedBy = (key: keyof ReferralFormValues) => (errors[key] ? `referral-${key}-error` : undefined);

  return (
    <PreventionModal
      title="Refer"
      description={
        <>
          A tracked referral for {patientName || 'this Warrior'}. They are notified in the Anixi app and can mark it
          booked or done.
        </>
      }
      onClose={onClose}
      busy={saving}
      footer={
        <>
          {serverError ? (
            <p className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
              {serverError}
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
            <button type="submit" form="prevention-referral-form" disabled={saving} className={primaryButtonClass}>
              {saving ? 'Saving…' : 'Create referral'}
            </button>
          </div>
        </>
      }
    >
      <form id="prevention-referral-form" className="space-y-4" onSubmit={(event) => void submit(event)} noValidate>
        <div>
          <label htmlFor="referral-destination" className="mb-1.5 block text-sm font-semibold text-[#344256]">
            Refer to
          </label>
          <select
            id="referral-destination"
            value={values.destination}
            onChange={(event) => set('destination', event.target.value as ReferralFormValues['destination'])}
            aria-invalid={Boolean(errors.destination)}
            aria-describedby={describedBy('destination')}
            required
            className={fieldClass}
          >
            <option value="">Choose a destination</option>
            {REFERRAL_DESTINATIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <FieldError id="referral-destination-error" message={errors.destination} />
        </div>

        <div>
          <label htmlFor="referral-to-name" className="mb-1.5 block text-sm font-semibold text-[#344256]">
            Name of practice or clinician <span className="font-normal text-[#94a3b8]">(optional)</span>
          </label>
          <input
            id="referral-to-name"
            value={values.toName}
            maxLength={255}
            onChange={(event) => set('toName', event.target.value)}
            aria-invalid={Boolean(errors.toName)}
            aria-describedby={describedBy('toName')}
            placeholder="e.g. Lancet Laboratories, Dr N Mokoena"
            className={fieldClass}
          />
          <FieldError id="referral-toName-error" message={errors.toName} />
        </div>

        <div>
          <label htmlFor="referral-reason" className="mb-1.5 block text-sm font-semibold text-[#344256]">
            Reason
          </label>
          <textarea
            id="referral-reason"
            value={values.reason}
            maxLength={4000}
            rows={4}
            onChange={(event) => set('reason', event.target.value)}
            aria-invalid={Boolean(errors.reason)}
            aria-describedby={describedBy('reason')}
            required
            placeholder="What you need done and why. The Warrior sees this."
            className={fieldClass}
          />
          <FieldError id="referral-reason-error" message={errors.reason} />
        </div>

        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold text-[#344256]">Urgency</legend>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {REFERRAL_URGENCIES.map((option) => (
              <label
                key={option.value}
                className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-sm ${
                  values.urgency === option.value
                    ? 'border-anixi-green bg-[#f4faf7] font-semibold text-[#0E2340]'
                    : 'border-[#e1e7ef] text-[#344256]'
                }`}
              >
                <input
                  type="radio"
                  name="referral-urgency"
                  value={option.value}
                  checked={values.urgency === option.value}
                  onChange={() => set('urgency', option.value)}
                  className="accent-anixi-green"
                />
                {option.label}
              </label>
            ))}
          </div>
        </fieldset>

        <div>
          <label htmlFor="referral-due" className="mb-1.5 block text-sm font-semibold text-[#344256]">
            Due date <span className="font-normal text-[#94a3b8]">(optional)</span>
          </label>
          <input
            id="referral-due"
            type="date"
            min={today}
            value={values.dueOn}
            onChange={(event) => set('dueOn', event.target.value)}
            aria-invalid={Boolean(errors.dueOn)}
            aria-describedby={errors.dueOn ? 'referral-dueOn-error' : 'referral-due-hint'}
            className={fieldClass}
          />
          {errors.dueOn ? (
            <FieldError id="referral-dueOn-error" message={errors.dueOn} />
          ) : (
            <p id="referral-due-hint" className="mt-1 text-xs text-[#65758b]">
              Leave blank and it is {urgencyHint}. Open referrals past this date show as overdue.
            </p>
          )}
        </div>
      </form>
    </PreventionModal>
  );
};

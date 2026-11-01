import {
  EMPTY_REFERRAL_FORM,
  EMPTY_SCREENING_FORM,
  buildReferralPayload,
  computeBmi,
  describeScreeningResults,
  followUpLabel,
  healthFlagLabel,
  referralNextActions,
  referralStatusLabel,
  referralStatusTone,
  replaceReferral,
  screeningFormFromResults,
  todayIso,
  validateReferralForm,
  validateScreeningForm,
} from './prevention';
import type { PreventionReferral } from '../services/preventionService';

describe('referral labels and actions', () => {
  it('labels statuses in plain words', () => {
    expect(referralStatusLabel('sent')).toBe('Referred');
    expect(referralStatusLabel('booked')).toBe('Booked');
    expect(referralStatusLabel('mystery')).toBe('mystery');
  });

  it('offers only valid next steps', () => {
    expect(referralNextActions('sent')).toEqual(['booked', 'completed', 'cancelled']);
    expect(referralNextActions('booked')).toEqual(['completed', 'cancelled']);
    expect(referralNextActions('completed')).toEqual([]);
    expect(referralNextActions('cancelled')).toEqual([]);
  });

  it('marks overdue referrals as the strongest tone', () => {
    expect(referralStatusTone('booked', true)).toBe('bad');
    expect(referralStatusTone('completed', false)).toBe('good');
  });

  it('replaces a referral without mutating the list', () => {
    const a = { id: 'a', status: 'sent' } as PreventionReferral;
    const b = { id: 'b', status: 'sent' } as PreventionReferral;
    const list = [a, b];
    const next = replaceReferral(list, { ...b, status: 'booked' });
    expect(next).not.toBe(list);
    expect(list[1].status).toBe('sent');
    expect(next[1].status).toBe('booked');
  });
});

describe('validateReferralForm', () => {
  const today = '2026-11-01';

  it('requires destination and reason', () => {
    const errors = validateReferralForm(EMPTY_REFERRAL_FORM, today);
    expect(errors.destination).toBeTruthy();
    expect(errors.reason).toBeTruthy();
  });

  it('rejects a due date in the past', () => {
    const errors = validateReferralForm(
      { ...EMPTY_REFERRAL_FORM, destination: 'lab', reason: 'HbA1c', dueOn: '2026-10-31' },
      today,
    );
    expect(errors.dueOn).toBe('The due date cannot be in the past');
  });

  it('accepts a complete form', () => {
    expect(
      validateReferralForm({ ...EMPTY_REFERRAL_FORM, destination: 'lab', reason: 'HbA1c', dueOn: today }, today),
    ).toEqual({});
  });
});

describe('buildReferralPayload', () => {
  it('trims text and drops empty optional fields', () => {
    const payload = buildReferralPayload(
      { ...EMPTY_REFERRAL_FORM, destination: 'specialist', reason: '  Raised BP  ', toName: '  ' },
      { patientId: 'p1' },
    );
    expect(payload).toEqual({ patientId: 'p1', destination: 'specialist', reason: 'Raised BP', urgency: 'routine' });
  });

  it('passes the screening invitation and appointment through', () => {
    const payload = buildReferralPayload(
      { ...EMPTY_REFERRAL_FORM, destination: 'clinic', reason: 'Follow up', toName: 'Dr Mokoena', dueOn: '2026-12-01' },
      { patientId: 'p1', appointmentId: 'a1', screeningInvitationId: 'i1' },
    );
    expect(payload).toMatchObject({
      toName: 'Dr Mokoena',
      dueOn: '2026-12-01',
      appointmentId: 'a1',
      screeningInvitationId: 'i1',
    });
  });
});

describe('validateScreeningForm', () => {
  const all = ['bloodPressure', 'glucose', 'cholesterol', 'bmi'] as const;

  it('needs at least one result', () => {
    const { errors } = validateScreeningForm([...all], EMPTY_SCREENING_FORM);
    expect(errors.form).toBeTruthy();
  });

  it('needs both blood pressure numbers and systolic above diastolic', () => {
    expect(validateScreeningForm([...all], { ...EMPTY_SCREENING_FORM, systolic: '120' }).errors.diastolic).toBe(
      'Enter the diastolic pressure',
    );
    expect(
      validateScreeningForm([...all], { ...EMPTY_SCREENING_FORM, systolic: '80', diastolic: '90' }).errors.diastolic,
    ).toBe('Systolic pressure must be higher than diastolic');
  });

  it('checks ranges like the server', () => {
    const { errors } = validateScreeningForm([...all], {
      ...EMPTY_SCREENING_FORM,
      glucoseMmol: '55',
      cholesterolMmol: 'abc',
    });
    expect(errors.glucoseMmol).toBe('Blood sugar should be between 1 and 40');
    expect(errors.cholesterolMmol).toBe('Enter a number for Total cholesterol');
  });

  it('builds results for the event tests only', () => {
    const { errors, results } = validateScreeningForm(['bloodPressure', 'glucose'], {
      ...EMPTY_SCREENING_FORM,
      systolic: '142',
      diastolic: '88',
      glucoseMmol: '6,4',
      glucoseFasting: true,
      cholesterolMmol: '6.1',
    });
    expect(errors).toEqual({});
    expect(results).toEqual({
      bloodPressure: { systolic: 142, diastolic: 88 },
      glucose: { mmol: 6.4, fasting: true },
    });
  });

  it('round-trips recorded results into the form', () => {
    const form = screeningFormFromResults({ bmi: { heightCm: 170, weightKg: 80, bmi: 27.7 } });
    expect(form.heightCm).toBe('170');
    expect(validateScreeningForm(['bmi'], form).results).toEqual({ bmi: { heightCm: 170, weightKg: 80 } });
  });
});

describe('display helpers', () => {
  it('describes readings and computes BMI', () => {
    expect(computeBmi(170, 80)).toBe(27.7);
    expect(
      describeScreeningResults({ bloodPressure: { systolic: 130, diastolic: 85 }, glucose: { mmol: 5.2, fasting: false } }),
    ).toEqual(['Blood pressure 130/85 mmHg', 'Blood sugar 5.2 mmol/L (random)']);
  });

  it('never words a flag as a diagnosis', () => {
    expect(followUpLabel('glucose')).toBe('Blood sugar above screening range');
    expect(healthFlagLabel('diabetesRiskHigh')).toBe('High type 2 diabetes risk score');
  });

  it('gives today in South Africa', () => {
    expect(todayIso(new Date('2026-10-31T23:30:00Z'))).toBe('2026-11-01');
  });
});

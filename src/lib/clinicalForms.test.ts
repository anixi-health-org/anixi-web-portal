import {
  formatAnswer,
  newFieldId,
  normalizeAnswers,
  normalizeFieldDefinitions,
  parseNumberInput,
  validateAnswers,
  validateFieldDefinitions,
  type FormField,
} from './clinicalForms';

const FIELDS: FormField[] = [
  { id: 'h1', label: 'History', type: 'section_heading', required: false },
  { id: 'complaint', label: 'Presenting complaint', type: 'textarea', required: true },
  { id: 'weight', label: 'Weight (kg)', type: 'number', required: false },
  { id: 'seen', label: 'Last seen', type: 'date', required: false },
  { id: 'consent', label: 'Consent given', type: 'checkbox', required: true },
  { id: 'smoker', label: 'Smoker', type: 'yes_no', required: false },
  { id: 'side', label: 'Side', type: 'select', required: false, options: ['Left', 'Right'] },
  {
    id: 'symptoms',
    label: 'Symptoms',
    type: 'multiselect',
    required: false,
    options: ['Cough', 'Fever', 'Pain'],
  },
];

describe('validateFieldDefinitions', () => {
  it('accepts a valid list', () => {
    expect(validateFieldDefinitions(FIELDS)).toEqual({});
  });

  it('flags missing labels, duplicate ids and bad options', () => {
    const errors = validateFieldDefinitions([
      { id: 'a', label: ' ', type: 'text', required: false },
      { id: 'b', label: 'B', type: 'text', required: false },
      { id: 'b', label: 'B2', type: 'text', required: false },
      { id: 'c', label: 'C', type: 'select', required: false, options: [] },
      { id: 'd', label: 'D', type: 'multiselect', required: false, options: ['x', ' x '] },
      { id: 'bad id', label: 'E', type: 'text', required: false },
    ]);
    expect(Object.keys(errors).sort()).toEqual(['0', '2', '3', '4', '5']);
  });
});

describe('normalizeFieldDefinitions', () => {
  it('trims, drops required on headings and options on non-choice fields', () => {
    const out = normalizeFieldDefinitions([
      { id: 'h', label: ' Head ', type: 'section_heading', required: true, options: ['x'] },
      { id: 't', label: 'T', type: 'text', required: true, options: ['y'], help: '  ' },
      { id: 's', label: 'S', type: 'select', required: false, options: [' A ', 'B'] },
    ]);
    expect(out).toEqual([
      { id: 'h', label: 'Head', type: 'section_heading', required: false },
      { id: 't', label: 'T', type: 'text', required: true },
      { id: 's', label: 'S', type: 'select', required: false, options: ['A', 'B'] },
    ]);
  });
});

describe('validateAnswers', () => {
  it('only enforces required fields when completing', () => {
    expect(validateAnswers(FIELDS, { consent: false, complaint: ' ' }, { requireComplete: false })).toEqual({});
    const errors = validateAnswers(FIELDS, { consent: false }, { requireComplete: true });
    expect(Object.keys(errors).sort()).toEqual(['complaint', 'consent']);
  });

  it('checks types and option membership', () => {
    const errors = validateAnswers(
      FIELDS,
      {
        weight: 'heavy',
        seen: '2026-02-30',
        smoker: 'maybe',
        side: 'Middle',
        symptoms: ['Rash'],
        h1: 'x',
        unknown: 'x',
      },
      { requireComplete: false },
    );
    expect(Object.keys(errors).sort()).toEqual(
      ['h1', 'seen', 'side', 'smoker', 'symptoms', 'unknown', 'weight'].sort(),
    );
  });

  it('accepts a complete valid form including zero', () => {
    expect(
      validateAnswers(
        FIELDS,
        {
          complaint: 'Headache',
          weight: 0,
          seen: '2024-02-29',
          consent: true,
          smoker: 'no',
          side: 'Left',
          symptoms: ['Pain', 'Cough'],
        },
        { requireComplete: true },
      ),
    ).toEqual({});
  });
});

describe('normalizeAnswers', () => {
  it('drops empties and unknowns, trims text, orders multiselect, does not mutate input', () => {
    const input = {
      complaint: '  Chest pain ',
      weight: 0,
      consent: false,
      side: '',
      symptoms: ['Pain', 'Cough'],
      stray: 'x',
    };
    const snapshot = JSON.stringify(input);
    expect(normalizeAnswers(FIELDS, input)).toEqual({
      complaint: 'Chest pain',
      weight: 0,
      symptoms: ['Cough', 'Pain'],
    });
    expect(JSON.stringify(input)).toBe(snapshot);
  });
});

describe('helpers', () => {
  it('parses number inputs', () => {
    expect(parseNumberInput('')).toBeUndefined();
    expect(parseNumberInput('abc')).toBeUndefined();
    expect(parseNumberInput('72,5')).toBe(72.5);
    expect(parseNumberInput(' 0 ')).toBe(0);
  });

  it('formats answers for print', () => {
    const [, complaint, , , consent, smoker, , symptoms] = FIELDS;
    expect(formatAnswer(complaint, undefined)).toBe('Not answered');
    expect(formatAnswer(consent, undefined)).toBe('No');
    expect(formatAnswer(consent, true)).toBe('Yes');
    expect(formatAnswer(smoker, 'yes')).toBe('Yes');
    expect(formatAnswer(symptoms, ['Cough', 'Pain'])).toBe('Cough, Pain');
  });

  it('creates unique field ids', () => {
    const id = newFieldId(['f_a']);
    expect(id).toMatch(/^f_[a-z0-9]+$/);
    expect(id).not.toBe('f_a');
  });
});

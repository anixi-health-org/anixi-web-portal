/**
 * Clinical forms: field definitions and answer validation.
 * Mirrors anixi-backend `apps/clinical_forms/services/fields.py`; keep the two in step.
 */

export const FORM_FIELD_TYPES = [
  'text',
  'textarea',
  'number',
  'date',
  'checkbox',
  'select',
  'multiselect',
  'yes_no',
  'section_heading',
] as const;

export type FormFieldType = (typeof FORM_FIELD_TYPES)[number];

export const FORM_FIELD_TYPE_LABELS: Record<FormFieldType, string> = {
  text: 'Short text',
  textarea: 'Long text',
  number: 'Number',
  date: 'Date',
  checkbox: 'Tick box',
  select: 'Single choice',
  multiselect: 'Multiple choice',
  yes_no: 'Yes or no',
  section_heading: 'Section heading',
};

export interface FormField {
  id: string;
  label: string;
  type: FormFieldType;
  required: boolean;
  options?: string[];
  help?: string;
}

export type FormAnswerValue = string | number | boolean | string[];
export type FormAnswers = Record<string, FormAnswerValue>;

export const MAX_FIELDS = 200;
export const MAX_OPTIONS = 100;
const MAX_LABEL = 300;
const MAX_HELP = 1000;
const MAX_OPTION = 200;
const MAX_TEXT = 2000;
const MAX_TEXTAREA = 20000;
const FIELD_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const isOptionType = (type: FormFieldType): boolean =>
  type === 'select' || type === 'multiselect';

export const isInputField = (field: Pick<FormField, 'type'>): boolean =>
  field.type !== 'section_heading';

/** Short random id for a new field. Ids are stable keys for answers, never shown to users. */
export function newFieldId(existing: readonly string[] = []): string {
  const taken = new Set(existing);
  for (let i = 0; i < 50; i += 1) {
    const id = `f_${Math.random().toString(36).slice(2, 10)}`;
    if (!taken.has(id)) return id;
  }
  return `f_${Date.now().toString(36)}`;
}

/** Errors keyed by field index (as a string), plus `form` for list-level problems. */
export function validateFieldDefinitions(fields: readonly FormField[]): Record<string, string> {
  const errors: Record<string, string> = {};
  if (fields.length > MAX_FIELDS) {
    errors.form = `A form can have at most ${MAX_FIELDS} fields.`;
  }
  const seen = new Set<string>();
  fields.forEach((field, index) => {
    const key = String(index);
    if (!FIELD_ID_RE.test(field.id)) {
      errors[key] = 'Field id is invalid.';
      return;
    }
    if (seen.has(field.id)) {
      errors[key] = 'Duplicate field id.';
      return;
    }
    seen.add(field.id);
    if (!FORM_FIELD_TYPES.includes(field.type)) {
      errors[key] = 'Unknown field type.';
      return;
    }
    const label = field.label.trim();
    if (!label) {
      errors[key] = 'Every field needs a label.';
      return;
    }
    if (label.length > MAX_LABEL) {
      errors[key] = `Label must be at most ${MAX_LABEL} characters.`;
      return;
    }
    if ((field.help ?? '').trim().length > MAX_HELP) {
      errors[key] = `Help text must be at most ${MAX_HELP} characters.`;
      return;
    }
    if (isOptionType(field.type)) {
      const options = (field.options ?? []).map((o) => o.trim());
      if (options.length === 0) {
        errors[key] = 'Choice fields need at least one option.';
        return;
      }
      if (options.length > MAX_OPTIONS) {
        errors[key] = `At most ${MAX_OPTIONS} options per field.`;
        return;
      }
      if (
        options.some((o) => !o || o.length > MAX_OPTION) ||
        new Set(options).size !== options.length
      ) {
        errors[key] = 'Options must be unique, non-empty text.';
      }
    }
  });
  return errors;
}

/** Clean copy of field definitions for saving (trimmed, options only where they apply). */
export function normalizeFieldDefinitions(fields: readonly FormField[]): FormField[] {
  return fields.map((field) => {
    const help = (field.help ?? '').trim();
    const out: FormField = {
      id: field.id,
      label: field.label.trim(),
      type: field.type,
      required: isInputField(field) ? Boolean(field.required) : false,
    };
    if (help) out.help = help;
    if (isOptionType(field.type)) out.options = (field.options ?? []).map((o) => o.trim());
    return out;
  });
}

export function isEmptyAnswer(value: FormAnswerValue | null | undefined): boolean {
  if (value === null || value === undefined || value === false) return true;
  if (typeof value === 'string') return value.trim() === '';
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

function validateValue(field: FormField, value: FormAnswerValue): string | null {
  switch (field.type) {
    case 'text':
    case 'textarea': {
      if (typeof value !== 'string') return 'Must be text.';
      const limit = field.type === 'text' ? MAX_TEXT : MAX_TEXTAREA;
      return value.trim().length > limit ? `Must be at most ${limit} characters.` : null;
    }
    case 'number':
      return typeof value === 'number' && Number.isFinite(value) ? null : 'Must be a number.';
    case 'date': {
      if (typeof value !== 'string' || !DATE_RE.test(value)) return 'Must be a date (YYYY-MM-DD).';
      const [y, m, d] = value.split('-').map(Number);
      const parsed = new Date(Date.UTC(y, m - 1, d));
      return parsed.getUTCFullYear() === y && parsed.getUTCMonth() === m - 1 && parsed.getUTCDate() === d
        ? null
        : 'Must be a valid date.';
    }
    case 'checkbox':
      return typeof value === 'boolean' ? null : 'Must be ticked or unticked.';
    case 'yes_no':
      return value === 'yes' || value === 'no' ? null : 'Must be yes or no.';
    case 'select':
      return typeof value === 'string' && (field.options ?? []).includes(value)
        ? null
        : 'Choose one of the listed options.';
    case 'multiselect': {
      if (!Array.isArray(value)) return 'Must be a list of options.';
      const options = field.options ?? [];
      if (value.some((v) => !options.includes(v))) return 'Choose from the listed options.';
      return new Set(value).size === value.length ? null : 'Each option can only be chosen once.';
    }
    default:
      return 'This field does not take an answer.';
  }
}

/**
 * Validate answers against a field snapshot. Returns errors keyed by field id.
 * `requireComplete` enforces required fields (a required tick box must be ticked).
 */
export function validateAnswers(
  fields: readonly FormField[],
  answers: Readonly<Record<string, FormAnswerValue | null | undefined>>,
  { requireComplete }: { requireComplete: boolean },
): Record<string, string> {
  const errors: Record<string, string> = {};
  const byId = new Map(fields.map((f) => [f.id, f]));
  Object.keys(answers).forEach((key) => {
    const field = byId.get(key);
    if (!field || !isInputField(field)) errors[key] = 'Unknown field.';
  });
  fields.forEach((field) => {
    if (!isInputField(field)) return;
    const value = answers[field.id];
    if (isEmptyAnswer(value)) {
      if (requireComplete && field.required) errors[field.id] = 'This field is required.';
      return;
    }
    const problem = validateValue(field, value as FormAnswerValue);
    if (problem) errors[field.id] = problem;
  });
  return errors;
}

/**
 * Payload for the API: drops empty values and unknown keys, trims text, keeps multiselect
 * choices in the template's option order. Returns a new object.
 */
export function normalizeAnswers(
  fields: readonly FormField[],
  answers: Readonly<Record<string, FormAnswerValue | null | undefined>>,
): FormAnswers {
  const out: FormAnswers = {};
  fields.forEach((field) => {
    if (!isInputField(field)) return;
    const value = answers[field.id];
    if (isEmptyAnswer(value)) return;
    if (typeof value === 'string' && (field.type === 'text' || field.type === 'textarea')) {
      out[field.id] = value.trim();
    } else if (Array.isArray(value) && field.type === 'multiselect') {
      out[field.id] = (field.options ?? []).filter((o) => value.includes(o));
    } else {
      out[field.id] = value as FormAnswerValue;
    }
  });
  return out;
}

/** Parse a number input's raw text. Empty or invalid text yields undefined. */
export function parseNumberInput(raw: string): number | undefined {
  const trimmed = raw.trim().replace(',', '.');
  if (!trimmed) return undefined;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : undefined;
}

/** Human-readable answer for read-only and print views. */
export function formatAnswer(field: FormField, value: FormAnswerValue | null | undefined): string {
  if (field.type === 'checkbox') return value === true ? 'Yes' : 'No';
  if (isEmptyAnswer(value)) return 'Not answered';
  if (field.type === 'yes_no') return value === 'yes' ? 'Yes' : 'No';
  if (Array.isArray(value)) return value.join(', ');
  if (field.type === 'date' && typeof value === 'string') {
    const [y, m, d] = value.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('en-ZA', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  }
  return String(value);
}

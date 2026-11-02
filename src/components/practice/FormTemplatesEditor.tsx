import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  FileText,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  FORM_FIELD_TYPES,
  FORM_FIELD_TYPE_LABELS,
  MAX_FIELDS,
  isInputField,
  isOptionType,
  newFieldId,
  normalizeFieldDefinitions,
  validateFieldDefinitions,
  type FormField,
  type FormFieldType,
} from '../../lib/clinicalForms';
import {
  createTemplate,
  listPracticeTemplates,
  updateTemplate,
  type FormTemplate,
} from '../../services/clinicalFormsService';

interface Draft {
  id: string | null;
  title: string;
  description: string;
  fields: FormField[];
}

const emptyDraft = (): Draft => ({ id: null, title: '', description: '', fields: [] });

const draftFromTemplate = (t: FormTemplate): Draft => ({
  id: t.id,
  title: t.title,
  description: t.description,
  fields: t.fields.map((f) => ({ ...f, options: f.options ? [...f.options] : undefined })),
});

const inputClass =
  'w-full rounded-lg border border-[#e1e7ef] bg-white px-3 py-2 text-sm text-[#0E2340] focus:border-anixi-green focus:outline-none focus:ring-1 focus:ring-anixi-green disabled:bg-[#f6f8fa]';

interface FormTemplatesEditorProps {
  practiceId: string;
}

export const FormTemplatesEditor: React.FC<FormTemplatesEditorProps> = ({ practiceId }) => {
  const [templates, setTemplates] = useState<FormTemplate[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listPracticeTemplates(practiceId);
      setTemplates(res.templates);
      setCanManage(res.canManage);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load forms.');
    } finally {
      setLoading(false);
    }
  }, [practiceId]);

  useEffect(() => {
    void load();
  }, [load]);

  const editing = draft !== null;
  const readOnly = !canManage;

  const updateField = (index: number, patch: Partial<FormField>) => {
    setDraft((d) =>
      d ? { ...d, fields: d.fields.map((f, i) => (i === index ? { ...f, ...patch } : f)) } : d,
    );
  };

  const changeType = (index: number, type: FormFieldType) => {
    setDraft((d) => {
      if (!d) return d;
      return {
        ...d,
        fields: d.fields.map((f, i) => {
          if (i !== index) return f;
          const next: FormField = { ...f, type };
          if (isOptionType(type)) next.options = f.options ?? [];
          else delete next.options;
          if (!isInputField(next)) next.required = false;
          return next;
        }),
      };
    });
  };

  const addField = () => {
    setDraft((d) => {
      if (!d || d.fields.length >= MAX_FIELDS) return d;
      const field: FormField = {
        id: newFieldId(d.fields.map((f) => f.id)),
        label: '',
        type: 'text',
        required: false,
      };
      return { ...d, fields: [...d.fields, field] };
    });
  };

  const moveField = (index: number, delta: -1 | 1) => {
    setDraft((d) => {
      if (!d) return d;
      const target = index + delta;
      if (target < 0 || target >= d.fields.length) return d;
      const fields = [...d.fields];
      [fields[index], fields[target]] = [fields[target], fields[index]];
      return { ...d, fields };
    });
    setFieldErrors({});
  };

  const removeField = (index: number) => {
    setDraft((d) => (d ? { ...d, fields: d.fields.filter((_, i) => i !== index) } : d));
    setFieldErrors({});
  };

  const save = async () => {
    if (!draft) return;
    const title = draft.title.trim();
    const cleanedFields = draft.fields.map((f) =>
      isOptionType(f.type)
        ? { ...f, options: (f.options ?? []).map((o) => o.trim()).filter(Boolean) }
        : f,
    );
    const errors = validateFieldDefinitions(cleanedFields);
    if (!title) errors.title = 'A form needs a title.';
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;
    setSaving(true);
    setError(null);
    try {
      const payload = {
        title,
        description: draft.description.trim(),
        fields: normalizeFieldDefinitions(cleanedFields),
      };
      if (draft.id) {
        await updateTemplate(draft.id, payload);
        setNotice('Form saved. Forms already filled in keep the version they were started on.');
      } else {
        await createTemplate(practiceId, payload);
        setNotice('Form created.');
      }
      setDraft(null);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the form.');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (t: FormTemplate) => {
    setError(null);
    try {
      await updateTemplate(t.id, { active: !t.active });
      setNotice(t.active ? `"${t.title}" archived.` : `"${t.title}" restored.`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update the form.');
    }
  };

  const sorted = useMemo(
    () => [...templates].sort((a, b) => Number(b.active) - Number(a.active) || a.title.localeCompare(b.title)),
    [templates],
  );

  return (
    <div>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-[#0E2340]">Clinical forms</h2>
          <p className="mt-1 text-[13px] text-[#65758b]">
            Recreate your practice&apos;s paper forms here. Clinicians fill them in from a
            Warrior&apos;s profile.
          </p>
        </div>
        {canManage && !editing ? (
          <button
            type="button"
            onClick={() => {
              setDraft(emptyDraft());
              setFieldErrors({});
              setNotice(null);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-anixi-green px-3 py-2 text-sm font-semibold text-white hover:brightness-105"
          >
            <Plus className="h-4 w-4" />
            New form
          </button>
        ) : null}
      </div>

      {error ? (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>
      ) : null}
      {notice && !editing ? (
        <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          {notice}
        </div>
      ) : null}

      {editing && draft ? (
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#65758b]">
              Title
            </label>
            <input
              className={inputClass}
              value={draft.title}
              maxLength={200}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            />
            {fieldErrors.title ? <p className="mt-1 text-xs text-red-600">{fieldErrors.title}</p> : null}
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#65758b]">
              Description (optional)
            </label>
            <textarea
              className={inputClass}
              rows={2}
              maxLength={4000}
              value={draft.description}
              onChange={(e) => setDraft({ ...draft, description: e.target.value })}
            />
          </div>

          <div className="space-y-3">
            {draft.fields.length === 0 ? (
              <p className="rounded-lg border border-dashed border-[#d8dee5] p-4 text-center text-sm text-[#65758b]">
                No fields yet. Add the questions from your paper form.
              </p>
            ) : null}
            {draft.fields.map((field, index) => (
              <div key={field.id} className="rounded-xl border border-[#e1e7ef] bg-[#f8fafc] p-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
                  <div className="flex-1">
                    <input
                      className={inputClass}
                      aria-label={`Field ${index + 1} label`}
                      placeholder={field.type === 'section_heading' ? 'Section heading' : 'Question label'}
                      value={field.label}
                      maxLength={300}
                      onChange={(e) => updateField(index, { label: e.target.value })}
                    />
                  </div>
                  <select
                    className={`${inputClass} sm:w-44`}
                    aria-label={`Field ${index + 1} type`}
                    value={field.type}
                    onChange={(e) => changeType(index, e.target.value as FormFieldType)}
                  >
                    {FORM_FIELD_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {FORM_FIELD_TYPE_LABELS[t]}
                      </option>
                    ))}
                  </select>
                  <div className="flex items-center gap-1">
                    <IconButton label="Move up" disabled={index === 0} onClick={() => moveField(index, -1)}>
                      <ArrowUp className="h-4 w-4" />
                    </IconButton>
                    <IconButton
                      label="Move down"
                      disabled={index === draft.fields.length - 1}
                      onClick={() => moveField(index, 1)}
                    >
                      <ArrowDown className="h-4 w-4" />
                    </IconButton>
                    <IconButton label="Remove field" onClick={() => removeField(index)}>
                      <Trash2 className="h-4 w-4" />
                    </IconButton>
                  </div>
                </div>

                {isInputField(field) ? (
                  <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto] sm:items-center">
                    <input
                      className={inputClass}
                      aria-label={`Field ${index + 1} help text`}
                      placeholder="Help text (optional)"
                      value={field.help ?? ''}
                      maxLength={1000}
                      onChange={(e) => updateField(index, { help: e.target.value })}
                    />
                    <label className="inline-flex items-center gap-2 text-sm text-[#344256]">
                      <input
                        type="checkbox"
                        checked={field.required}
                        onChange={(e) => updateField(index, { required: e.target.checked })}
                      />
                      Required
                    </label>
                  </div>
                ) : null}

                {isOptionType(field.type) ? (
                  <div className="mt-2">
                    <label className="mb-1 block text-xs text-[#65758b]">Options, one per line</label>
                    <textarea
                      className={inputClass}
                      rows={3}
                      value={(field.options ?? []).join('\n')}
                      onChange={(e) => updateField(index, { options: e.target.value.split('\n') })}
                    />
                  </div>
                ) : null}

                {fieldErrors[String(index)] ? (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors[String(index)]}</p>
                ) : null}
              </div>
            ))}
          </div>
          {fieldErrors.form ? <p className="text-xs text-red-600">{fieldErrors.form}</p> : null}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={addField}
              disabled={draft.fields.length >= MAX_FIELDS}
              className="inline-flex items-center gap-2 rounded-lg border border-[#e1e7ef] bg-white px-3 py-2 text-sm font-medium text-[#344256] hover:border-anixi-green/40 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              Add field
            </button>
            <div className="flex-1" />
            <button
              type="button"
              onClick={() => {
                setDraft(null);
                setFieldErrors({});
              }}
              className="rounded-lg px-3 py-2 text-sm font-medium text-[#65758b] hover:text-[#0E2340]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void save()}
              disabled={saving}
              className="rounded-lg bg-anixi-green px-4 py-2 text-sm font-semibold text-white hover:brightness-105 disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save form'}
            </button>
          </div>
        </div>
      ) : loading ? (
        <p className="text-sm text-[#65758b]">Loading forms...</p>
      ) : sorted.length === 0 ? (
        <div className="flex flex-col items-center rounded-xl border border-dashed border-[#d8dee5] p-8 text-center">
          <FileText className="mb-2 h-6 w-6 text-[#8FA0B6]" />
          <p className="text-sm font-medium text-[#344256]">No forms yet</p>
          <p className="mt-1 text-xs text-[#65758b]">
            {canManage
              ? 'Create your first form to start capturing it digitally.'
              : 'Your practice owner, practice manager or a doctor can create forms.'}
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-[#eef1f5] rounded-xl border border-[#e1e7ef]">
          {sorted.map((t) => (
            <li key={t.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 font-medium text-[#0E2340]">
                  {t.title}
                  <span className="rounded-full bg-[#f0f4f8] px-2 py-0.5 text-[11px] font-semibold text-[#65758b]">
                    v{t.version}
                  </span>
                  {!t.active ? (
                    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                      Archived
                    </span>
                  ) : null}
                </p>
                <p className="mt-0.5 text-xs text-[#65758b]">
                  {t.fields.filter(isInputField).length} questions
                  {t.description ? ` · ${t.description}` : ''}
                </p>
              </div>
              {!readOnly ? (
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDraft(draftFromTemplate(t));
                      setFieldErrors({});
                      setNotice(null);
                    }}
                    className="rounded-lg border border-[#e1e7ef] px-3 py-1.5 text-sm font-medium text-[#344256] hover:border-anixi-green/40"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => void toggleActive(t)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#e1e7ef] px-3 py-1.5 text-sm font-medium text-[#344256] hover:border-anixi-green/40"
                  >
                    {t.active ? <Archive className="h-4 w-4" /> : <ArchiveRestore className="h-4 w-4" />}
                    {t.active ? 'Archive' : 'Restore'}
                  </button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

const IconButton: React.FC<{
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}> = ({ label, onClick, disabled, children }) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    onClick={onClick}
    disabled={disabled}
    className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#e1e7ef] bg-white text-[#65758b] hover:text-[#0E2340] disabled:opacity-40"
  >
    {children}
  </button>
);

export default FormTemplatesEditor;

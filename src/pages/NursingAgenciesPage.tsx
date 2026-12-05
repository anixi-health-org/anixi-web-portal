import React from 'react';
import clsx from 'clsx';
import { PageHeader, PageShell } from '../components/page-layout';
import { AskAyahPageButton } from '../components/ayah/AskAyahPageButton';
import { NURSING_PROMPT, shiftAskPrompt } from '../lib/ayahPagePrompts';
import { useAuth } from '../hooks/AuthContext';
import {
  NURSE_CATEGORY_LABELS,
  nursingService,
  type AgencyInput,
  type AgencyNurse,
  type NurseCategory,
  type NurseInput,
  type NurseShift,
  type NursingAccess,
  type NursingAgency,
  type NursingMonthlySummary,
  type ShiftInput,
} from '../services/nursingService';
import {
  SHIFT_STATUS_LABELS,
  addDays,
  allowedNextStatuses,
  findOverlappingShift,
  formatHours,
  formatRands,
  groupShiftsByDay,
  isoToPracticeInput,
  parseRandsToCents,
  practiceDayKey,
  practiceDayStartIso,
  practiceInputToIso,
  practiceMonthKey,
  practiceTime,
  validateShiftWindow,
  weekStartKey,
  type NurseShiftStatus,
} from '../lib/nursingShifts';

type TabId = 'shifts' | 'agencies' | 'summary';

const inputClass =
  'w-full rounded-lg border border-[#e1e7ef] bg-white px-3 py-2 text-sm text-[#344256] focus:border-[#1a4d4d] focus:outline-none focus:ring-1 focus:ring-[#1a4d4d]';
const labelClass = 'mb-1 block text-xs font-semibold uppercase tracking-wide text-[#65758b]';
const primaryBtn =
  'rounded-lg bg-[#1a4d4d] px-4 py-2 text-sm font-semibold text-white hover:bg-[#143c3c] disabled:cursor-not-allowed disabled:opacity-50';
const secondaryBtn =
  'rounded-lg border border-[#e1e7ef] bg-white px-3 py-2 text-sm font-semibold text-[#344256] hover:bg-[#f5f7fa] disabled:opacity-50';
const smallBtn =
  'rounded-md border border-[#e1e7ef] bg-white px-2.5 py-1 text-xs font-semibold text-[#344256] hover:bg-[#f5f7fa] disabled:opacity-50';
const cardClass = 'rounded-2xl border border-[#e1e7ef] bg-white';

const STATUS_BADGE: Record<NurseShiftStatus, string> = {
  requested: 'bg-amber-50 text-amber-800 border-amber-200',
  confirmed: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  completed: 'bg-slate-100 text-slate-700 border-slate-200',
  cancelled: 'bg-red-50 text-red-700 border-red-200',
  no_show: 'bg-red-50 text-red-700 border-red-200',
};

const ACTION_LABELS: Partial<Record<NurseShiftStatus, string>> = {
  confirmed: 'Confirm',
  completed: 'Mark completed',
  cancelled: 'Cancel',
  no_show: 'Mark no show',
};

function errorMessage(err: unknown): string {
  return err instanceof Error && err.message ? err.message : 'Something went wrong. Please try again.';
}

function formatDayHeading(dayKey: string): string {
  const [y, m, d] = dayKey.split('-').map(Number);
  return new Intl.DateTimeFormat('en-ZA', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

function formatMonthHeading(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return new Intl.DateTimeFormat('en-ZA', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(Date.UTC(y, m - 1, 1)),
  );
}

function centsToRandInput(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return '';
  return (cents / 100).toFixed(2);
}

function ErrorBanner({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
      {message}
    </p>
  );
}

// ---------------------------------------------------------------------------
// Shifts
// ---------------------------------------------------------------------------

type ShiftFormState = {
  agencyId: string;
  nurseId: string;
  startsAt: string;
  endsAt: string;
  roleNote: string;
  notes: string;
  status: 'requested' | 'confirmed';
  rate: string;
};

function emptyShiftForm(dayKey: string, agencies: NursingAgency[]): ShiftFormState {
  return {
    agencyId: agencies.find((a) => a.active)?.id ?? '',
    nurseId: '',
    startsAt: `${dayKey}T07:00`,
    endsAt: `${dayKey}T19:00`,
    roleNote: '',
    notes: '',
    status: 'requested',
    rate: '',
  };
}

function ShiftForm({
  access,
  agencies,
  nurses,
  existing,
  initial,
  editing,
  onCancel,
  onSubmit,
}: {
  access: NursingAccess;
  agencies: NursingAgency[];
  nurses: AgencyNurse[];
  existing: NurseShift[];
  initial: ShiftFormState;
  editing: NurseShift | null;
  onCancel: () => void;
  onSubmit: (input: ShiftInput) => Promise<void>;
}) {
  const [form, setForm] = React.useState<ShiftFormState>(initial);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  const agencyNurses = nurses.filter(
    (n) => n.agencyId === form.agencyId && (n.active || n.id === form.nurseId),
  );
  const selectableAgencies = agencies.filter((a) => a.active || a.id === form.agencyId);
  const set = (patch: Partial<ShiftFormState>) => setForm((prev) => ({ ...prev, ...patch }));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const startsAt = practiceInputToIso(form.startsAt);
    const endsAt = practiceInputToIso(form.endsAt);
    if (!form.agencyId) {
      setError('Choose an agency.');
      return;
    }
    const windowError = validateShiftWindow(startsAt, endsAt);
    if (windowError) {
      setError(windowError);
      return;
    }
    const status = editing ? editing.status : form.status;
    const clash = findOverlappingShift(
      { id: editing?.id ?? null, nurseId: form.nurseId || null, startsAt, endsAt, status },
      existing,
    );
    if (clash) {
      setError(
        `${clash.nurseName ?? 'This nurse'} already has a confirmed shift from ${practiceTime(clash.startsAt)} to ${practiceTime(clash.endsAt)}.`,
      );
      return;
    }
    let rate: number | null | undefined;
    if (access.canManage) {
      if (form.rate.trim()) {
        const parsed = parseRandsToCents(form.rate);
        if (parsed === null) {
          setError('Enter the hourly rate in rand, for example 250 or 250.50.');
          return;
        }
        rate = parsed;
      } else {
        rate = editing ? null : undefined;
      }
    }
    const input: ShiftInput = {
      agencyId: form.agencyId,
      nurseId: form.nurseId || null,
      startsAt,
      endsAt,
      roleNote: form.roleNote,
      notes: form.notes,
    };
    if (!editing && access.canManage) input.status = form.status;
    if (rate !== undefined) input.hourlyRateCents = rate;
    setSaving(true);
    setError(null);
    try {
      await onSubmit(input);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className={clsx(cardClass, 'mb-6 p-4 sm:p-5')}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-heading text-base font-bold text-[#344256]">
          {editing ? 'Edit shift' : access.canManage ? 'Book an agency shift' : 'Request an agency shift'}
        </h3>
        {editing ? (
          <AskAyahPageButton prompt={shiftAskPrompt(editing.id)} ids={{ shiftId: editing.id }} />
        ) : null}
      </div>
      <ErrorBanner message={error} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <label>
          <span className={labelClass}>Agency</span>
          <select
            className={inputClass}
            value={form.agencyId}
            onChange={(e) => set({ agencyId: e.target.value, nurseId: '' })}
            required
          >
            <option value="">Choose an agency</option>
            {selectableAgencies.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className={labelClass}>Nurse (optional)</span>
          <select className={inputClass} value={form.nurseId} onChange={(e) => set({ nurseId: e.target.value })}>
            <option value="">Not named yet</option>
            {agencyNurses.map((n) => (
              <option key={n.id} value={n.id}>
                {n.fullName} ({NURSE_CATEGORY_LABELS[n.nurseCategory]})
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className={labelClass}>Role or ward</span>
          <input
            className={inputClass}
            value={form.roleNote}
            maxLength={255}
            placeholder="For example: treatment room cover"
            onChange={(e) => set({ roleNote: e.target.value })}
          />
        </label>
        <label>
          <span className={labelClass}>Starts</span>
          <input
            type="datetime-local"
            className={inputClass}
            value={form.startsAt}
            onChange={(e) => set({ startsAt: e.target.value })}
            required
          />
        </label>
        <label>
          <span className={labelClass}>Ends</span>
          <input
            type="datetime-local"
            className={inputClass}
            value={form.endsAt}
            onChange={(e) => set({ endsAt: e.target.value })}
            required
          />
        </label>
        {access.canManage && (
          <label>
            <span className={labelClass}>Hourly rate (R)</span>
            <input
              className={inputClass}
              inputMode="decimal"
              value={form.rate}
              placeholder="Uses the agency rate when empty"
              onChange={(e) => set({ rate: e.target.value })}
            />
          </label>
        )}
        {access.canManage && !editing && (
          <label>
            <span className={labelClass}>Status</span>
            <select
              className={inputClass}
              value={form.status}
              onChange={(e) => set({ status: e.target.value as ShiftFormState['status'] })}
            >
              <option value="requested">Requested from agency</option>
              <option value="confirmed">Confirmed by agency</option>
            </select>
          </label>
        )}
        <label className="sm:col-span-2 lg:col-span-3">
          <span className={labelClass}>Notes</span>
          <textarea
            className={inputClass}
            rows={2}
            value={form.notes}
            maxLength={4000}
            onChange={(e) => set({ notes: e.target.value })}
          />
        </label>
      </div>
      <p className="mt-3 text-xs text-[#65758b]">Times are in South African time (Africa/Johannesburg).</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="submit" className={primaryBtn} disabled={saving}>
          {saving ? 'Saving...' : editing ? 'Save changes' : access.canManage ? 'Save shift' : 'Send request'}
        </button>
        <button type="button" className={secondaryBtn} onClick={onCancel} disabled={saving}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function ShiftsTab({
  practiceId,
  access,
  agencies,
  nurses,
}: {
  practiceId: string;
  access: NursingAccess;
  agencies: NursingAgency[];
  nurses: AgencyNurse[];
}) {
  const todayKey = practiceDayKey(new Date());
  const [weekStart, setWeekStart] = React.useState(() => weekStartKey(todayKey));
  const [shifts, setShifts] = React.useState<NurseShift[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [formOpen, setFormOpen] = React.useState<{ initial: ShiftFormState; editing: NurseShift | null } | null>(
    null,
  );
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const rows = await nursingService.listShifts(practiceId, {
        from: practiceDayStartIso(weekStart),
        to: practiceDayStartIso(addDays(weekStart, 7)),
      });
      setShifts(rows);
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [practiceId, weekStart]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const byDay = groupShiftsByDay(shifts);
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  const changeStatus = async (shift: NurseShift, status: NurseShiftStatus) => {
    if (status === 'cancelled' && !window.confirm('Cancel this agency shift?')) return;
    setBusyId(shift.id);
    try {
      const updated = await nursingService.setShiftStatus(practiceId, shift.id, status);
      setShifts((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const openCreate = (dayKey: string) => {
    setFormOpen({ initial: emptyShiftForm(dayKey, agencies), editing: null });
  };

  const openEdit = (shift: NurseShift) => {
    setFormOpen({
      editing: shift,
      initial: {
        agencyId: shift.agencyId,
        nurseId: shift.nurseId ?? '',
        startsAt: isoToPracticeInput(shift.startsAt),
        endsAt: isoToPracticeInput(shift.endsAt),
        roleNote: shift.roleNote,
        notes: shift.notes,
        status: shift.status === 'confirmed' ? 'confirmed' : 'requested',
        rate: centsToRandInput(shift.hourlyRateCents),
      },
    });
  };

  const submitForm = async (input: ShiftInput) => {
    if (formOpen?.editing) {
      await nursingService.updateShift(practiceId, formOpen.editing.id, input);
    } else {
      await nursingService.createShift(practiceId, input);
    }
    setFormOpen(null);
    await load();
  };

  const hasActiveAgency = agencies.some((a) => a.active);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={secondaryBtn} onClick={() => setWeekStart(addDays(weekStart, -7))}>
            Previous week
          </button>
          <button type="button" className={secondaryBtn} onClick={() => setWeekStart(weekStartKey(todayKey))}>
            This week
          </button>
          <button type="button" className={secondaryBtn} onClick={() => setWeekStart(addDays(weekStart, 7))}>
            Next week
          </button>
          <span className="ml-1 text-sm font-semibold text-[#344256]">
            {formatDayHeading(weekStart)} to {formatDayHeading(addDays(weekStart, 6))}
          </span>
        </div>
        {access.canRequestShifts && !formOpen && (
          <button
            type="button"
            className={primaryBtn}
            onClick={() => openCreate(weekStart <= todayKey && todayKey < addDays(weekStart, 7) ? todayKey : weekStart)}
            disabled={!hasActiveAgency}
            title={hasActiveAgency ? undefined : 'Add an agency first'}
          >
            {access.canManage ? 'Book shift' : 'Request shift'}
          </button>
        )}
      </div>
      {access.canRequestShifts && !hasActiveAgency && (
        <p className="mb-4 text-sm text-[#65758b]">
          {access.canManage
            ? 'Add an agency under Agencies and nurses before booking shifts.'
            : 'No agencies are set up yet. Ask the practice manager to add one.'}
        </p>
      )}
      {formOpen && (
        <ShiftForm
          key={formOpen.editing?.id ?? 'new'}
          access={access}
          agencies={agencies}
          nurses={nurses}
          existing={shifts}
          initial={formOpen.initial}
          editing={formOpen.editing}
          onCancel={() => setFormOpen(null)}
          onSubmit={submitForm}
        />
      )}
      <ErrorBanner message={error} />
      {loading ? (
        <p className="text-sm text-[#65758b]">Loading shifts...</p>
      ) : (
        <div className="space-y-4">
          {days.map((day) => {
            const dayShifts = byDay.get(day) ?? [];
            return (
              <section key={day} className={clsx(cardClass, 'p-4')}>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h3 className={clsx('text-sm font-bold', day === todayKey ? 'text-[#1a4d4d]' : 'text-[#344256]')}>
                    {formatDayHeading(day)}
                    {day === todayKey ? ' (today)' : ''}
                  </h3>
                  {access.canRequestShifts && hasActiveAgency && !formOpen && (
                    <button type="button" className={smallBtn} onClick={() => openCreate(day)}>
                      Add
                    </button>
                  )}
                </div>
                {dayShifts.length === 0 ? (
                  <p className="text-sm text-[#94a3b8]">No agency shifts.</p>
                ) : (
                  <ul className="divide-y divide-[#eef2f6]">
                    {dayShifts.map((shift) => (
                      <li key={shift.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-[#344256]">
                              {practiceTime(shift.startsAt)} to {practiceTime(shift.endsAt)}
                            </span>
                            <span className="text-xs text-[#65758b]">{formatHours(shift.durationMinutes)}</span>
                            <span
                              className={clsx(
                                'rounded-full border px-2 py-0.5 text-xs font-semibold',
                                STATUS_BADGE[shift.status],
                              )}
                            >
                              {SHIFT_STATUS_LABELS[shift.status]}
                            </span>
                          </div>
                          <p className="mt-0.5 text-sm text-[#344256]">
                            {shift.nurseName ?? 'Nurse not named yet'}
                            <span className="text-[#65758b]"> from {shift.agencyName ?? 'agency'}</span>
                          </p>
                          {(shift.roleNote || shift.notes) && (
                            <p className="mt-0.5 text-xs text-[#65758b]">
                              {[shift.roleNote, shift.notes].filter(Boolean).join('. ')}
                            </p>
                          )}
                          {access.canManage && shift.amountCents !== undefined && (
                            <p className="mt-0.5 text-xs text-[#65758b]">{formatRands(shift.amountCents)}</p>
                          )}
                        </div>
                        {access.canManage && (
                          <div className="flex flex-wrap gap-2">
                            {(shift.status === 'requested' || shift.status === 'confirmed') && !formOpen && (
                              <button type="button" className={smallBtn} onClick={() => openEdit(shift)}>
                                Edit
                              </button>
                            )}
                            {allowedNextStatuses(shift.status).map((next) => (
                              <button
                                key={next}
                                type="button"
                                className={smallBtn}
                                disabled={busyId === shift.id}
                                onClick={() => changeStatus(shift, next)}
                              >
                                {ACTION_LABELS[next] ?? SHIFT_STATUS_LABELS[next]}
                              </button>
                            ))}
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Agencies and nurses
// ---------------------------------------------------------------------------

type AgencyFormState = {
  name: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  rate: string;
  notes: string;
};

function AgencyForm({
  initial,
  editing,
  onCancel,
  onSubmit,
}: {
  initial: AgencyFormState;
  editing: boolean;
  onCancel: () => void;
  onSubmit: (input: AgencyInput) => Promise<void>;
}) {
  const [form, setForm] = React.useState(initial);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const set = (patch: Partial<AgencyFormState>) => setForm((prev) => ({ ...prev, ...patch }));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.name.trim()) {
      setError('Enter the agency name.');
      return;
    }
    let rate: number | null = null;
    if (form.rate.trim()) {
      rate = parseRandsToCents(form.rate);
      if (rate === null) {
        setError('Enter the hourly rate in rand, for example 250 or 250.50.');
        return;
      }
    }
    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        name: form.name,
        contactName: form.contactName,
        contactEmail: form.contactEmail,
        contactPhone: form.contactPhone,
        hourlyRateCents: rate,
        notes: form.notes,
      });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className={clsx(cardClass, 'mb-4 p-4 sm:p-5')}>
      <h3 className="mb-4 font-heading text-base font-bold text-[#344256]">
        {editing ? 'Edit agency' : 'Add agency'}
      </h3>
      <ErrorBanner message={error} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <label>
          <span className={labelClass}>Agency name</span>
          <input className={inputClass} value={form.name} maxLength={255} onChange={(e) => set({ name: e.target.value })} required />
        </label>
        <label>
          <span className={labelClass}>Contact person</span>
          <input className={inputClass} value={form.contactName} maxLength={255} onChange={(e) => set({ contactName: e.target.value })} />
        </label>
        <label>
          <span className={labelClass}>Default hourly rate (R)</span>
          <input
            className={inputClass}
            inputMode="decimal"
            value={form.rate}
            placeholder="Optional"
            onChange={(e) => set({ rate: e.target.value })}
          />
        </label>
        <label>
          <span className={labelClass}>Contact email</span>
          <input type="email" className={inputClass} value={form.contactEmail} onChange={(e) => set({ contactEmail: e.target.value })} />
        </label>
        <label>
          <span className={labelClass}>Contact phone</span>
          <input type="tel" className={inputClass} value={form.contactPhone} maxLength={32} onChange={(e) => set({ contactPhone: e.target.value })} />
        </label>
        <label className="sm:col-span-2 lg:col-span-3">
          <span className={labelClass}>Notes</span>
          <textarea className={inputClass} rows={2} value={form.notes} maxLength={4000} onChange={(e) => set({ notes: e.target.value })} />
        </label>
      </div>
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="submit" className={primaryBtn} disabled={saving}>
          {saving ? 'Saving...' : 'Save agency'}
        </button>
        <button type="button" className={secondaryBtn} onClick={onCancel} disabled={saving}>
          Cancel
        </button>
      </div>
    </form>
  );
}

type NurseFormState = {
  fullName: string;
  nurseCategory: NurseCategory;
  sancNumber: string;
  phone: string;
  email: string;
};

function NurseForm({
  initial,
  editing,
  onCancel,
  onSubmit,
}: {
  initial: NurseFormState;
  editing: boolean;
  onCancel: () => void;
  onSubmit: (input: NurseInput) => Promise<void>;
}) {
  const [form, setForm] = React.useState(initial);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const set = (patch: Partial<NurseFormState>) => setForm((prev) => ({ ...prev, ...patch }));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.fullName.trim()) {
      setError('Enter the nurse\'s full name.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSubmit({ ...form });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="mt-3 rounded-xl border border-[#eef2f6] bg-[#fafcfb] p-4">
      <h4 className="mb-3 text-sm font-bold text-[#344256]">{editing ? 'Edit nurse' : 'Add nurse'}</h4>
      <ErrorBanner message={error} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label>
          <span className={labelClass}>Full name</span>
          <input className={inputClass} value={form.fullName} maxLength={255} onChange={(e) => set({ fullName: e.target.value })} required />
        </label>
        <label>
          <span className={labelClass}>Category</span>
          <select
            className={inputClass}
            value={form.nurseCategory}
            onChange={(e) => set({ nurseCategory: e.target.value as NurseCategory })}
          >
            {(Object.keys(NURSE_CATEGORY_LABELS) as NurseCategory[]).map((key) => (
              <option key={key} value={key}>
                {NURSE_CATEGORY_LABELS[key]}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className={labelClass}>SANC number</span>
          <input className={inputClass} value={form.sancNumber} maxLength={32} onChange={(e) => set({ sancNumber: e.target.value })} />
        </label>
        <label>
          <span className={labelClass}>Phone</span>
          <input type="tel" className={inputClass} value={form.phone} maxLength={32} onChange={(e) => set({ phone: e.target.value })} />
        </label>
        <label>
          <span className={labelClass}>Email</span>
          <input type="email" className={inputClass} value={form.email} onChange={(e) => set({ email: e.target.value })} />
        </label>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="submit" className={primaryBtn} disabled={saving}>
          {saving ? 'Saving...' : 'Save nurse'}
        </button>
        <button type="button" className={secondaryBtn} onClick={onCancel} disabled={saving}>
          Cancel
        </button>
      </div>
    </form>
  );
}

const emptyNurseForm: NurseFormState = {
  fullName: '',
  nurseCategory: 'registered_nurse',
  sancNumber: '',
  phone: '',
  email: '',
};

function AgenciesTab({
  practiceId,
  access,
  agencies,
  nurses,
  reload,
}: {
  practiceId: string;
  access: NursingAccess;
  agencies: NursingAgency[];
  nurses: AgencyNurse[];
  reload: () => Promise<void>;
}) {
  const [agencyForm, setAgencyForm] = React.useState<{ agency: NursingAgency | null } | null>(null);
  const [nurseForm, setNurseForm] = React.useState<{ agencyId: string; nurse: AgencyNurse | null } | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await action();
      await reload();
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const saveAgency = async (input: AgencyInput) => {
    if (agencyForm?.agency) {
      await nursingService.updateAgency(practiceId, agencyForm.agency.id, input);
    } else {
      await nursingService.createAgency(practiceId, input);
    }
    setAgencyForm(null);
    await reload();
  };

  const saveNurse = async (input: NurseInput) => {
    if (!nurseForm) return;
    if (nurseForm.nurse) {
      await nursingService.updateNurse(practiceId, nurseForm.nurse.id, input);
    } else {
      await nursingService.createNurse(practiceId, nurseForm.agencyId, input);
    }
    setNurseForm(null);
    await reload();
  };

  return (
    <div>
      {access.canManage && !agencyForm && (
        <div className="mb-4 flex justify-end">
          <button type="button" className={primaryBtn} onClick={() => setAgencyForm({ agency: null })}>
            Add agency
          </button>
        </div>
      )}
      {agencyForm && (
        <AgencyForm
          key={agencyForm.agency?.id ?? 'new'}
          editing={Boolean(agencyForm.agency)}
          initial={{
            name: agencyForm.agency?.name ?? '',
            contactName: agencyForm.agency?.contactName ?? '',
            contactEmail: agencyForm.agency?.contactEmail ?? '',
            contactPhone: agencyForm.agency?.contactPhone ?? '',
            rate: centsToRandInput(agencyForm.agency?.hourlyRateCents),
            notes: agencyForm.agency?.notes ?? '',
          }}
          onCancel={() => setAgencyForm(null)}
          onSubmit={saveAgency}
        />
      )}
      <ErrorBanner message={error} />
      {agencies.length === 0 ? (
        <div className={clsx(cardClass, 'p-6 text-center')}>
          <p className="text-sm text-[#65758b]">
            No nursing agencies yet.
            {access.canManage ? ' Add the agencies that supply nurses to your practice.' : ''}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {agencies.map((agency) => {
            const pool = nurses.filter((n) => n.agencyId === agency.id);
            return (
              <section key={agency.id} className={clsx(cardClass, 'p-4 sm:p-5', !agency.active && 'opacity-75')}>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-heading text-base font-bold text-[#344256]">{agency.name}</h3>
                      {!agency.active && (
                        <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
                          Inactive
                        </span>
                      )}
                    </div>
                    {access.canManage && (
                      <p className="mt-1 text-sm text-[#65758b]">
                        {[agency.contactName, agency.contactPhone, agency.contactEmail].filter(Boolean).join(' · ') ||
                          'No contact details'}
                      </p>
                    )}
                    <p className="mt-1 text-sm text-[#65758b]">
                      Default rate:{' '}
                      {agency.hourlyRateCents === null ? 'not set' : `${formatRands(agency.hourlyRateCents)} per hour`}
                    </p>
                    {access.canManage && agency.notes && <p className="mt-1 text-xs text-[#65758b]">{agency.notes}</p>}
                  </div>
                  {access.canManage && (
                    <div className="flex flex-wrap gap-2">
                      <button type="button" className={smallBtn} onClick={() => setAgencyForm({ agency })}>
                        Edit
                      </button>
                      <button
                        type="button"
                        className={smallBtn}
                        disabled={busy}
                        onClick={() =>
                          run(() => nursingService.updateAgency(practiceId, agency.id, { active: !agency.active }))
                        }
                      >
                        {agency.active ? 'Mark inactive' : 'Reactivate'}
                      </button>
                      <button
                        type="button"
                        className={smallBtn}
                        disabled={busy}
                        onClick={() => {
                          if (window.confirm(`Remove ${agency.name}? Agencies with shifts on record can only be marked inactive.`)) {
                            void run(() => nursingService.deleteAgency(practiceId, agency.id));
                          }
                        }}
                      >
                        Remove
                      </button>
                    </div>
                  )}
                </div>

                <div className="mt-4">
                  <div className="mb-2 flex items-center justify-between">
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-[#65758b]">
                      Nurses ({pool.length})
                    </h4>
                    {access.canManage && !nurseForm && (
                      <button
                        type="button"
                        className={smallBtn}
                        onClick={() => setNurseForm({ agencyId: agency.id, nurse: null })}
                      >
                        Add nurse
                      </button>
                    )}
                  </div>
                  {pool.length === 0 ? (
                    <p className="text-sm text-[#94a3b8]">No nurses recorded for this agency.</p>
                  ) : (
                    <ul className="divide-y divide-[#eef2f6] rounded-xl border border-[#eef2f6]">
                      {pool.map((nurse) => (
                        <li
                          key={nurse.id}
                          className="flex flex-col gap-2 px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0">
                            <p className={clsx('text-sm font-semibold', nurse.active ? 'text-[#344256]' : 'text-[#94a3b8]')}>
                              {nurse.fullName}
                              {!nurse.active ? ' (inactive)' : ''}
                            </p>
                            <p className="text-xs text-[#65758b]">
                              {NURSE_CATEGORY_LABELS[nurse.nurseCategory]}
                              {access.canViewNurseContacts && nurse.sancNumber ? ` · SANC ${nurse.sancNumber}` : ''}
                              {access.canViewNurseContacts && nurse.phone ? ` · ${nurse.phone}` : ''}
                              {access.canViewNurseContacts && nurse.email ? ` · ${nurse.email}` : ''}
                            </p>
                          </div>
                          {access.canManage && (
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                className={smallBtn}
                                onClick={() => setNurseForm({ agencyId: agency.id, nurse })}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className={smallBtn}
                                disabled={busy}
                                onClick={() =>
                                  run(() => nursingService.updateNurse(practiceId, nurse.id, { active: !nurse.active }))
                                }
                              >
                                {nurse.active ? 'Mark inactive' : 'Reactivate'}
                              </button>
                              <button
                                type="button"
                                className={smallBtn}
                                disabled={busy}
                                onClick={() => {
                                  if (window.confirm(`Remove ${nurse.fullName}? Nurses with shifts on record can only be marked inactive.`)) {
                                    void run(() => nursingService.deleteNurse(practiceId, nurse.id));
                                  }
                                }}
                              >
                                Remove
                              </button>
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                  {nurseForm && nurseForm.agencyId === agency.id && (
                    <NurseForm
                      key={nurseForm.nurse?.id ?? 'new'}
                      editing={Boolean(nurseForm.nurse)}
                      initial={
                        nurseForm.nurse
                          ? {
                              fullName: nurseForm.nurse.fullName,
                              nurseCategory: nurseForm.nurse.nurseCategory,
                              sancNumber: nurseForm.nurse.sancNumber ?? '',
                              phone: nurseForm.nurse.phone ?? '',
                              email: nurseForm.nurse.email ?? '',
                            }
                          : emptyNurseForm
                      }
                      onCancel={() => setNurseForm(null)}
                      onSubmit={saveNurse}
                    />
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Monthly summary
// ---------------------------------------------------------------------------

function SummaryTab({ practiceId }: { practiceId: string }) {
  const [month, setMonth] = React.useState(() => practiceMonthKey(new Date()));
  const [summary, setSummary] = React.useState<NursingMonthlySummary | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!/^\d{4}-\d{2}$/.test(month)) return;
    let cancelled = false;
    setLoading(true);
    nursingService
      .getMonthlySummary(practiceId, month)
      .then((data) => {
        if (cancelled) return;
        setSummary(data);
        setError(null);
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [practiceId, month]);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <label>
          <span className={labelClass}>Month</span>
          <input type="month" className={inputClass} value={month} onChange={(e) => setMonth(e.target.value)} />
        </label>
        <p className="max-w-xl text-sm text-[#65758b]">
          Completed shifts only, by start time in South African time. Use this to check each agency&apos;s invoice.
        </p>
      </div>
      <ErrorBanner message={error} />
      {loading && !summary ? (
        <p className="text-sm text-[#65758b]">Loading summary...</p>
      ) : summary ? (
        <div className={clsx(cardClass, 'overflow-x-auto')}>
          <table className="min-w-full text-left text-sm">
            <caption className="px-4 pt-4 text-left font-heading text-base font-bold text-[#344256]">
              {formatMonthHeading(summary.month)}
            </caption>
            <thead className="bg-[#fafcfb] text-xs font-semibold uppercase tracking-wide text-[#65758b]">
              <tr>
                <th className="px-4 py-3">Agency</th>
                <th className="px-4 py-3 text-right">Shifts</th>
                <th className="px-4 py-3 text-right">Hours</th>
                <th className="px-4 py-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef2f6]">
              {summary.agencies.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-[#65758b]">
                    No completed agency shifts in this month.
                  </td>
                </tr>
              ) : (
                summary.agencies.map((row) => (
                  <tr key={row.agencyId}>
                    <td className="px-4 py-3 font-semibold text-[#344256]">
                      {row.agencyName}
                      {row.unpricedShiftCount > 0 && (
                        <span className="block text-xs font-normal text-amber-700">
                          {row.unpricedShiftCount} shift{row.unpricedShiftCount === 1 ? '' : 's'} without a rate, not in the amount
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">{row.shiftCount}</td>
                    <td className="px-4 py-3 text-right">{formatHours(row.totalMinutes)}</td>
                    <td className="px-4 py-3 text-right">{formatRands(row.amountCents)}</td>
                  </tr>
                ))
              )}
            </tbody>
            {summary.agencies.length > 0 && (
              <tfoot className="border-t border-[#e1e7ef] bg-[#fafcfb] font-semibold text-[#344256]">
                <tr>
                  <td className="px-4 py-3">Total</td>
                  <td className="px-4 py-3 text-right">{summary.totals.shiftCount}</td>
                  <td className="px-4 py-3 text-right">{formatHours(summary.totals.totalMinutes)}</td>
                  <td className="px-4 py-3 text-right">{formatRands(summary.totals.amountCents)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

type NursingPageProps = { embedded?: boolean };

export const NursingAgenciesPage: React.FC<NursingPageProps> = ({ embedded = false }) => {
  const { practiceSession } = useAuth();
  const practiceId = practiceSession?.practice?.id ?? '';
  const [access, setAccess] = React.useState<NursingAccess | null>(null);
  const [accessError, setAccessError] = React.useState<string | null>(null);
  const [agencies, setAgencies] = React.useState<NursingAgency[]>([]);
  const [nurses, setNurses] = React.useState<AgencyNurse[]>([]);
  const [directoryError, setDirectoryError] = React.useState<string | null>(null);
  const [tab, setTab] = React.useState<TabId | null>(null);

  React.useEffect(() => {
    if (!practiceId) return;
    let cancelled = false;
    nursingService
      .getAccess(practiceId)
      .then((value) => {
        if (cancelled) return;
        setAccess(value);
        setAccessError(null);
      })
      .catch((err) => {
        if (!cancelled) setAccessError(errorMessage(err));
      });
    return () => {
      cancelled = true;
    };
  }, [practiceId]);

  const loadDirectory = React.useCallback(async () => {
    if (!practiceId || !access?.canViewAgencies) return;
    try {
      const [agencyRows, nurseRows] = await Promise.all([
        nursingService.listAgencies(practiceId),
        nursingService.listNurses(practiceId),
      ]);
      setAgencies(agencyRows);
      setNurses(nurseRows);
      setDirectoryError(null);
    } catch (err) {
      setDirectoryError(errorMessage(err));
    }
  }, [practiceId, access?.canViewAgencies]);

  React.useEffect(() => {
    void loadDirectory();
  }, [loadDirectory]);

  const tabs: { id: TabId; label: string }[] = [];
  if (access?.canViewShifts) tabs.push({ id: 'shifts', label: 'Shifts' });
  if (access?.canViewAgencies) tabs.push({ id: 'agencies', label: 'Agencies and nurses' });
  if (access?.canViewSummary) tabs.push({ id: 'summary', label: 'Monthly summary' });
  const activeTab = tab && tabs.some((t) => t.id === tab) ? tab : tabs[0]?.id ?? null;

  const body = (
    <>
      {!embedded ? (
        <PageHeader
          title="Agency nurses"
          description="Nursing agencies that supply nurses to the practice, the shifts you book with them, and monthly hours for checking agency invoices."
          actions={
            <AskAyahPageButton prompt={NURSING_PROMPT} />
          }
        />
      ) : null}
      {!practiceId ? (
        <p className="text-sm text-[#65758b]">No practice is linked to your account.</p>
      ) : accessError ? (
        <ErrorBanner message={accessError} />
      ) : !access ? (
        <p className="text-sm text-[#65758b]">Loading...</p>
      ) : tabs.length === 0 ? (
        <p className="text-sm text-[#65758b]">Your role does not include agency nurse management.</p>
      ) : (
        <>
          <div role="tablist" aria-label="Agency nurses" className="mb-5 flex flex-wrap gap-2 border-b border-[#e1e7ef]">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={activeTab === t.id}
                className={clsx(
                  '-mb-px border-b-2 px-3 py-2 text-sm font-semibold',
                  activeTab === t.id
                    ? 'border-[#1a4d4d] text-[#1a4d4d]'
                    : 'border-transparent text-[#65758b] hover:text-[#344256]',
                )}
                onClick={() => setTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
          <ErrorBanner message={directoryError} />
          {activeTab === 'shifts' && (
            <ShiftsTab practiceId={practiceId} access={access} agencies={agencies} nurses={nurses} />
          )}
          {activeTab === 'agencies' && (
            <AgenciesTab
              practiceId={practiceId}
              access={access}
              agencies={agencies}
              nurses={nurses}
              reload={loadDirectory}
            />
          )}
          {activeTab === 'summary' && <SummaryTab practiceId={practiceId} />}
        </>
      )}
    </>
  );

  if (embedded) return body;
  return (
    <PageShell maxWidth="wide" className="py-6 sm:py-8">
      {body}
    </PageShell>
  );
};

export default NursingAgenciesPage;

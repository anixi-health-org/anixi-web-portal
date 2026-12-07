import { MapPinIcon } from '@heroicons/react/24/outline';
import clsx from 'clsx';
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader, PageShell } from '../../components/page-layout';
import { clinicButtonClasses } from '../../components/clinic/clinicButtonStyles';
import { useAuth } from '../../hooks/AuthContext';
import { usePermissions } from '../../hooks/usePermissions';
import type { PracticeFacility } from '../../lib/facilityMappers';
import type { PracticeLocation } from '../../types';
import {
  createDepartment,
  createFacility,
  listFacilities,
  updateDepartment,
  updateFacility,
} from '../../services/facilityService';

const FACILITY_KINDS: Array<[string, string]> = [
  ['clinic', 'Clinic'],
  ['hospital', 'Hospital'],
  ['day_hospital', 'Day hospital'],
  ['mobile_clinic', 'Mobile clinic'],
  ['pharmacy', 'Pharmacy'],
  ['laboratory', 'Laboratory'],
  ['other', 'Other'],
];

const DEPARTMENT_KINDS: Array<[string, string]> = [
  ['outpatient', 'Outpatients'],
  ['pharmacy', 'Pharmacy'],
  ['laboratory', 'Laboratory'],
  ['emergency', 'Emergency'],
  ['ward', 'Ward'],
  ['icu', 'Intensive care'],
  ['theatre', 'Theatre'],
  ['maternity', 'Maternity'],
  ['paediatrics', 'Paediatrics'],
  ['radiology', 'Radiology'],
  ['rehabilitation', 'Rehabilitation'],
  ['occupational', 'Occupational health'],
  ['administration', 'Administration'],
  ['other', 'Other'],
];

const BED_KINDS = new Set(['ward', 'icu', 'maternity', 'paediatrics']);

const fieldClass =
  'mt-1 w-full rounded-xl border border-[#e1e7ef] bg-white px-3 py-2.5 text-sm text-[#344256] focus:border-anixi-green focus:outline-none focus:ring-2 focus:ring-anixi-green/20';

const cardLift =
  'rounded-2xl border border-white shadow-[0_10px_28px_rgba(28,39,49,0.07)]';

function labelFor(options: Array<[string, string]>, value: string): string {
  return options.find(([key]) => key === value)?.[1] || value;
}

function kindForLocation(type: PracticeLocation['type']): string {
  if (type === 'hospital') return 'hospital';
  if (type === 'clinic') return 'clinic';
  return 'other';
}

function errorText(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

type SiteDraft = { name: string; kind: string; address: string; phone: string };
type DeptDraft = { name: string; kind: string; bedCount: string };

const emptySite = (name = ''): SiteDraft => ({ name, kind: 'clinic', address: '', phone: '' });
const emptyDept = (): DeptDraft => ({ name: '', kind: 'outpatient', bedCount: '' });

export const ClinicFacilitiesPage: React.FC = () => {
  const { practiceSession } = useAuth();
  const { can, isClinic } = usePermissions();
  const practice = practiceSession?.practice;
  const canManage = can('manageMembers') || can('editBookingPolicies');
  const [rows, setRows] = useState<PracticeFacility[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<SiteDraft>(emptySite());
  const seededName = React.useRef(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<SiteDraft>(emptySite());
  const [deptDraft, setDeptDraft] = useState<Record<string, DeptDraft>>({});

  const reload = async (practiceId: string) => {
    setRows(await listFacilities(practiceId));
  };

  useEffect(() => {
    if (!loaded || !practice || seededName.current) return;
    seededName.current = true;
    if (rows.length === 0) setDraft(emptySite(practice.tradingName || practice.name));
  }, [loaded, practice, rows.length]);

  useEffect(() => {
    if (!practice?.id) return;
    let cancelled = false;
    listFacilities(practice.id)
      .then((list) => {
        if (!cancelled) setRows(list);
      })
      .catch((err) => {
        if (!cancelled) setError(errorText(err, 'Could not load facilities.'));
      })
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [practice?.id]);

  if (!practice) return null;

  const ordered = [...rows].sort(
    (a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name),
  );
  const openCount = rows.filter((row) => row.active).length;
  const knownNames = new Set(rows.map((row) => row.name.trim().toLowerCase()));
  const bookingSites = (practice.locations || []).filter(
    (location) => location.type !== 'virtual' && location.name.trim() && !knownNames.has(location.name.trim().toLowerCase()),
  );

  const run = async (work: () => Promise<void>, fallback: string) => {
    setBusy(true);
    setError(null);
    try {
      await work();
      await reload(practice.id);
    } catch (err) {
      setError(errorText(err, fallback));
    } finally {
      setBusy(false);
    }
  };

  const addSite = (site: SiteDraft) => {
    const name = site.name.trim();
    if (!name) return;
    void run(async () => {
      await createFacility(practice.id, {
        name,
        kind: site.kind,
        address: site.address.trim(),
        phone: site.phone.trim(),
      });
      setDraft(emptySite());
    }, 'Could not add that facility.');
  };

  return (
    <PageShell className="py-6 sm:py-8">
      <PageHeader
        title="Facilities"
        description="Each place patients can visit. A clinic with one address has one facility. Rooms stay under Rooms."
        badge={
          loaded ? (
            <span className="rounded-full bg-[#eef4f1] px-2.5 py-1 text-xs font-semibold text-[#3d5c50]">
              {rows.length === 0 ? 'None yet' : `${openCount} open`}
            </span>
          ) : null
        }
      />
      {error ? (
        <p className="mt-4 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
      ) : null}

      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        <Explainer
          surface="bg-gradient-to-br from-[#f3f7f4] to-white"
          title="A place, not a room"
          body="Name the building or branch. Consult rooms are set up separately, under Rooms."
        />
        <Explainer
          surface="bg-gradient-to-br from-[#fbf7f1] to-white"
          title="Departments are optional"
          body="Add one only when a site is split, such as outpatients, a pharmacy, or a ward."
        />
        <Explainer
          surface="bg-gradient-to-br from-[#f4f7fb] to-white"
          title="Who works where"
          body="Staff see every facility until you limit them on a person’s page under Team & doctors."
        />
      </div>

      {!loaded ? (
        <div className={clsx(cardLift, 'mt-6 h-40 animate-pulse bg-[#f6f8f7]')} />
      ) : (
        <>
          {ordered.length > 0 ? (
            <ul className="mt-6 grid gap-4 lg:grid-cols-2">
              {ordered.map((facility) => (
                <FacilityCard
                  key={facility.id}
                  facility={facility}
                  canManage={canManage}
                  busy={busy}
                  editing={editingId === facility.id}
                  editDraft={editDraft}
                  deptDraft={deptDraft[facility.id] || emptyDept()}
                  onEdit={() => {
                    setEditingId(facility.id);
                    setEditDraft({
                      name: facility.name,
                      kind: facility.kind,
                      address: facility.address,
                      phone: facility.phone,
                    });
                  }}
                  onCancelEdit={() => setEditingId(null)}
                  onEditChange={setEditDraft}
                  onSaveEdit={() => {
                    const name = editDraft.name.trim();
                    if (!name) return;
                    void run(async () => {
                      await updateFacility(practice.id, facility.id, {
                        name,
                        kind: editDraft.kind,
                        address: editDraft.address.trim(),
                        phone: editDraft.phone.trim(),
                      });
                      setEditingId(null);
                    }, 'Could not save that facility.');
                  }}
                  onToggleActive={() =>
                    void run(
                      () => updateFacility(practice.id, facility.id, { active: !facility.active }).then(() => undefined),
                      'Could not update that facility.',
                    )
                  }
                  onDeptChange={(next) =>
                    setDeptDraft((current) => ({ ...current, [facility.id]: next }))
                  }
                  onAddDept={() => {
                    const next = deptDraft[facility.id] || emptyDept();
                    const name = next.name.trim();
                    if (!name) return;
                    const beds = Number(next.bedCount);
                    void run(async () => {
                      await createDepartment(practice.id, facility.id, {
                        name,
                        kind: next.kind,
                        bedCount: BED_KINDS.has(next.kind) && Number.isFinite(beds) ? beds : 0,
                      });
                      setDeptDraft((current) => ({ ...current, [facility.id]: emptyDept() }));
                    }, 'Could not add that department.');
                  }}
                  onToggleDept={(departmentId, active) =>
                    void run(
                      () =>
                        updateDepartment(practice.id, facility.id, departmentId, { active }).then(() => undefined),
                      'Could not update that department.',
                    )
                  }
                />
              ))}
            </ul>
          ) : (
            <p className="mt-6 text-sm text-[#65758b]">
              Nothing is split out yet. The schedule and the patient list treat the whole clinic as one place until you add a facility.
            </p>
          )}

          {canManage && bookingSites.length > 0 ? (
            <section className={clsx(cardLift, 'mt-6 bg-gradient-to-br from-[#f7f4ef] to-white p-5')}>
              <h3 className="text-sm font-semibold text-[#0E2340]">Places you already book at</h3>
              <p className="mt-1 text-sm text-[#65758b]">
                These addresses are used for appointments. Add them here if patients or staff should be limited to one of them.
              </p>
              <ul className="mt-4 space-y-2">
                {bookingSites.map((location) => (
                  <li key={location.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white/80 px-3 py-2.5">
                    <div>
                      <p className="text-sm font-medium text-[#0E2340]">{location.name}</p>
                      <p className="text-xs text-[#65758b]">
                        {location.address || 'No address saved'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      className={clinicButtonClasses('secondary', 'sm')}
                      onClick={() =>
                        addSite({
                          name: location.name,
                          kind: kindForLocation(location.type),
                          address: location.address || '',
                          phone: '',
                        })
                      }
                    >
                      Add as a facility
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {canManage ? (
            <SiteForm
              title={rows.length === 0 ? 'Add the main facility' : 'Add another facility'}
              draft={draft}
              busy={busy}
              onChange={setDraft}
              onSubmit={() => addSite(draft)}
            />
          ) : null}

          <p className="mt-4 text-sm text-[#65758b]">
            Limit a person to one facility from{' '}
            <Link
              to={isClinic ? '/clinic/team' : '/practice-settings?tab=team'}
              className="font-semibold text-[#427160] hover:underline"
            >
              Team & doctors
            </Link>
            . The patient list and the schedule can then be filtered to that place.
          </p>
        </>
      )}
    </PageShell>
  );
};

function Explainer({ surface, title, body }: { surface: string; title: string; body: string }) {
  return (
    <section className={clsx(cardLift, surface, 'p-4')}>
      <h3 className="text-sm font-semibold text-[#0E2340]">{title}</h3>
      <p className="mt-1 text-sm leading-relaxed text-[#5c6b7a]">{body}</p>
    </section>
  );
}

function SiteForm({
  title,
  draft,
  busy,
  onChange,
  onSubmit,
}: {
  title: string;
  draft: SiteDraft;
  busy: boolean;
  onChange: (next: SiteDraft) => void;
  onSubmit: () => void;
}) {
  return (
    <form
      className={clsx(cardLift, 'mt-6 bg-gradient-to-br from-[#f4f8f6] to-white p-5')}
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <h3 className="text-sm font-semibold text-[#0E2340]">{title}</h3>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-medium text-[#65758b]">
          Name
          <input
            className={fieldClass}
            value={draft.name}
            placeholder="Main clinic"
            onChange={(event) => onChange({ ...draft, name: event.target.value })}
          />
        </label>
        <label className="text-xs font-medium text-[#65758b]">
          What it is
          <select
            className={fieldClass}
            value={draft.kind}
            onChange={(event) => onChange({ ...draft, kind: event.target.value })}
          >
            {FACILITY_KINDS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-[#65758b]">
          Address
          <input
            className={fieldClass}
            value={draft.address}
            placeholder="Optional"
            onChange={(event) => onChange({ ...draft, address: event.target.value })}
          />
        </label>
        <label className="text-xs font-medium text-[#65758b]">
          Phone
          <input
            className={fieldClass}
            value={draft.phone}
            placeholder="Optional"
            onChange={(event) => onChange({ ...draft, phone: event.target.value })}
          />
        </label>
      </div>
      <button type="submit" disabled={busy || !draft.name.trim()} className={clsx(clinicButtonClasses('primary'), 'mt-4')}>
        Add facility
      </button>
    </form>
  );
}

function FacilityCard({
  facility,
  canManage,
  busy,
  editing,
  editDraft,
  deptDraft,
  onEdit,
  onCancelEdit,
  onEditChange,
  onSaveEdit,
  onToggleActive,
  onDeptChange,
  onAddDept,
  onToggleDept,
}: {
  facility: PracticeFacility;
  canManage: boolean;
  busy: boolean;
  editing: boolean;
  editDraft: SiteDraft;
  deptDraft: DeptDraft;
  onEdit: () => void;
  onCancelEdit: () => void;
  onEditChange: (next: SiteDraft) => void;
  onSaveEdit: () => void;
  onToggleActive: () => void;
  onDeptChange: (next: DeptDraft) => void;
  onAddDept: () => void;
  onToggleDept: (departmentId: string, active: boolean) => void;
}) {
  const detail = [facility.address, facility.phone].filter(Boolean).join(' · ');
  return (
    <li className={clsx(cardLift, 'bg-gradient-to-br from-white to-[#f7faf8] p-5', !facility.active && 'opacity-70')}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 gap-3">
          <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#e7f0eb] text-[#3d5c50]">
            <MapPinIcon className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-[#0E2340]">{facility.name}</p>
            <p className="mt-0.5 text-xs text-[#65758b]">
              {labelFor(FACILITY_KINDS, facility.kind)}
              {detail ? ` · ${detail}` : ''}
            </p>
          </div>
        </div>
        <span
          className={clsx(
            'shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold',
            facility.active ? 'bg-[#e7f0eb] text-[#2f6b4f]' : 'bg-[#f1f5f9] text-[#65758b]',
          )}
        >
          {facility.active ? 'Open' : 'Closed'}
        </span>
      </div>

      {editing ? (
        <form
          className="mt-4 grid gap-3 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            onSaveEdit();
          }}
        >
          <label className="text-xs font-medium text-[#65758b]">
            Name
            <input className={fieldClass} value={editDraft.name} onChange={(event) => onEditChange({ ...editDraft, name: event.target.value })} />
          </label>
          <label className="text-xs font-medium text-[#65758b]">
            What it is
            <select className={fieldClass} value={editDraft.kind} onChange={(event) => onEditChange({ ...editDraft, kind: event.target.value })}>
              {FACILITY_KINDS.map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>
          <label className="text-xs font-medium text-[#65758b]">
            Address
            <input className={fieldClass} value={editDraft.address} onChange={(event) => onEditChange({ ...editDraft, address: event.target.value })} />
          </label>
          <label className="text-xs font-medium text-[#65758b]">
            Phone
            <input className={fieldClass} value={editDraft.phone} onChange={(event) => onEditChange({ ...editDraft, phone: event.target.value })} />
          </label>
          <div className="flex gap-2 sm:col-span-2">
            <button type="submit" disabled={busy} className={clinicButtonClasses('primary', 'sm')}>Save</button>
            <button type="button" className={clinicButtonClasses('ghost', 'sm')} onClick={onCancelEdit}>Cancel</button>
          </div>
        </form>
      ) : null}

      <div className="mt-4">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8FA0B6]">Departments</p>
        {facility.departments.length === 0 ? (
          <p className="mt-1 text-sm text-[#65758b]">None. Leave it this way if the whole site works as one unit.</p>
        ) : (
          <ul className="mt-2 flex flex-wrap gap-2">
            {facility.departments.map((dept) => (
              <li
                key={dept.id}
                className={clsx(
                  'inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-xs font-medium',
                  dept.active ? 'bg-[#eef4f1] text-[#244034]' : 'bg-[#f1f5f9] text-[#8FA0B6]',
                )}
              >
                <span className={dept.active ? undefined : 'line-through'}>
                  {dept.name}
                  <span className="text-[#8FA0B6]"> · {labelFor(DEPARTMENT_KINDS, dept.kind)}</span>
                  {dept.bedCount ? ` · ${dept.bedCount} beds` : ''}
                </span>
                {canManage ? (
                  <button
                    type="button"
                    disabled={busy}
                    className="font-semibold text-[#427160]"
                    onClick={() => onToggleDept(dept.id, !dept.active)}
                  >
                    {dept.active ? 'Close' : 'Reopen'}
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>

      {canManage ? (
        <form
          className="mt-3 flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            onAddDept();
          }}
        >
          <label className="min-w-[10rem] flex-1 text-xs font-medium text-[#65758b]">
            Department
            <input
              className={fieldClass}
              placeholder="Outpatients"
              value={deptDraft.name}
              onChange={(event) => onDeptChange({ ...deptDraft, name: event.target.value })}
            />
          </label>
          <label className="w-36 text-xs font-medium text-[#65758b]">
            Kind
            <select
              className={fieldClass}
              value={deptDraft.kind}
              onChange={(event) => onDeptChange({ ...deptDraft, kind: event.target.value })}
            >
              {DEPARTMENT_KINDS.map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>
          {BED_KINDS.has(deptDraft.kind) ? (
            <label className="w-20 text-xs font-medium text-[#65758b]">
              Beds
              <input
                className={fieldClass}
                inputMode="numeric"
                value={deptDraft.bedCount}
                onChange={(event) => onDeptChange({ ...deptDraft, bedCount: event.target.value })}
              />
            </label>
          ) : null}
          <button type="submit" disabled={busy || !deptDraft.name.trim()} className={clinicButtonClasses('secondary', 'sm')}>
            Add
          </button>
        </form>
      ) : null}

      {canManage && !editing ? (
        <div className="mt-3 flex gap-4">
          <button type="button" className="text-xs font-semibold text-[#427160]" onClick={onEdit}>
            Edit details
          </button>
          <button type="button" className="text-xs font-semibold text-[#65758b]" disabled={busy} onClick={onToggleActive}>
            {facility.active ? 'Close facility' : 'Reopen facility'}
          </button>
        </div>
      ) : null}
    </li>
  );
}

export default ClinicFacilitiesPage;

import React, { useEffect, useState } from 'react';
import { PageHeader, PageShell } from '../../components/page-layout';
import { clinicButtonClasses } from '../../components/clinic/clinicButtonStyles';
import { useAuth } from '../../hooks/AuthContext';
import { usePermissions } from '../../hooks/usePermissions';
import type { PracticeFacility } from '../../lib/facilityMappers';
import {
  createDepartment,
  createFacility,
  listFacilities,
  updateFacility,
} from '../../services/facilityService';

const fieldClass =
  'mt-1 w-full rounded-xl border border-[#e1e7ef] bg-white px-3 py-2.5 text-sm text-[#344256] focus:border-anixi-green focus:outline-none focus:ring-2 focus:ring-anixi-green/20';

export const ClinicFacilitiesPage: React.FC = () => {
  const { practiceSession } = useAuth();
  const { can } = usePermissions();
  const practice = practiceSession?.practice;
  const canManage = can('manageMembers') || can('editBookingPolicies');
  const [rows, setRows] = useState<PracticeFacility[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [deptName, setDeptName] = useState<Record<string, string>>({});

  const load = async () => {
    if (!practice?.id) return;
    try {
      setRows(await listFacilities(practice.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load facilities.');
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [practice?.id]);

  if (!practice) return null;

  return (
    <PageShell maxWidth="full" className="py-6 sm:py-8">
      <PageHeader
        title="Facilities"
        description="Sites of this clinic, and the departments inside them. Staff can be limited to some facilities."
      />
      {error ? <p className="mt-4 text-sm text-red-600">{error}</p> : null}

      {canManage ? (
        <form
          className="mt-6 flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (!name.trim()) return;
            void createFacility(practice.id, { name: name.trim() })
              .then(() => {
                setName('');
                return load();
              })
              .catch((err) => setError(err instanceof Error ? err.message : 'Could not add that facility.'));
          }}
        >
          <label className="text-xs font-medium text-[#65758b]">
            New facility
            <input className={fieldClass} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <button type="submit" className={clinicButtonClasses('primary')}>
            Add facility
          </button>
        </form>
      ) : null}

      <ul className="mt-8 space-y-4">
        {rows.map((facility) => (
          <li key={facility.id} className="rounded-2xl border border-[#e1e7ef] bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-[#0E2340]">{facility.name}</p>
                <p className="text-xs text-[#65758b]">
                  {facility.kind}
                  {facility.facilityCode ? ` · ${facility.facilityCode}` : ''}
                  {facility.address ? ` · ${facility.address}` : ''}
                </p>
              </div>
              {canManage ? (
                <button
                  type="button"
                  className="text-xs font-semibold text-[#427160]"
                  onClick={() =>
                    void updateFacility(practice.id, facility.id, { active: !facility.active }).then(() => load())
                  }
                >
                  {facility.active ? 'Deactivate' : 'Reactivate'}
                </button>
              ) : null}
            </div>
            <ul className="mt-3 space-y-1 text-sm text-[#344256]">
              {facility.departments.map((dept) => (
                <li key={dept.id}>
                  {dept.name}
                  {dept.bedCount ? ` · ${dept.bedCount} beds` : ''}
                </li>
              ))}
            </ul>
            {canManage ? (
              <form
                className="mt-3 flex flex-wrap items-end gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  const value = (deptName[facility.id] || '').trim();
                  if (!value) return;
                  void createDepartment(practice.id, facility.id, { name: value })
                    .then(() => {
                      setDeptName((current) => ({ ...current, [facility.id]: '' }));
                      return load();
                    })
                    .catch((err) => setError(err instanceof Error ? err.message : 'Could not add that department.'));
                }}
              >
                <input
                  className={fieldClass}
                  placeholder="Department name"
                  value={deptName[facility.id] || ''}
                  onChange={(e) => setDeptName((current) => ({ ...current, [facility.id]: e.target.value }))}
                />
                <button type="submit" className={clinicButtonClasses('secondary')}>
                  Add department
                </button>
              </form>
            ) : null}
          </li>
        ))}
      </ul>
    </PageShell>
  );
};

export default ClinicFacilitiesPage;

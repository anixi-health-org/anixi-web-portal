import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PlusIcon, UserGroupIcon, ArrowPathIcon } from '@heroicons/react/24/outline';
import clsx from 'clsx';
import { useAuth } from '../hooks/useAuth';
import { usePermissions } from '../hooks/usePermissions';
import { SharingRequestsList } from '../components/patients/SharingRequestsList';
import { AddPatientModal } from '../components/patients/AddPatientModal';
import { DoctorPatientRecordsTable } from '../components/patients/DoctorPatientRecordsTable';
import { DataTablePageSkeleton, PatientsPageSkeleton } from '../components/ui';
import { TabBar, TabCount, TabPill } from '../components/ui/TabPill';
import { Patient } from '../types';
import { getDoctorPatients, listenToDoctorPatients } from '../services/patientManagementService';
import { listPracticePatientsPage } from '../services/practicePatientService';
import { isThrottledMessage, parseRetrySeconds } from '../utils/apiThrottle';
import { isManagedOrgType } from '../lib/doctorAccess';
import { listPracticeClinicians } from '../services/practiceSettingsService';
import { FacilityScopeSelect } from '../components/clinic/FacilityScopeSelect';
import { patientAccountStatus, type PatientAccountStatus } from '../utils/patientRosterStatus';
import {
  useApproveIncomingRequest,
  useIncomingSharingRequests,
  useRejectIncomingRequest,
} from '../hooks/useIncomingSharingRequests';

type TabType = 'assigned' | 'roster' | 'requests';
type StatusFilter = 'all' | PatientAccountStatus;

const ROSTER_PAGE_SIZE = 50;
const ASSIGNED_PAGE_SIZE = 10;

export const PatientsTab: React.FC = () => {
  const { user, practiceSession } = useAuth();
  const { isClinicEmployedClinician } = usePermissions();
  const navigate = useNavigate();
  const doctorId = user?.id;
  const practice = practiceSession?.practice;
  const showClinicRoster = isManagedOrgType(practice?.orgType) && Boolean(practice?.id);

  const [activeTab, setActiveTab] = useState<TabType>('assigned');
  const [patients, setPatients] = useState<Patient[]>([]);
  const [patientsLoading, setPatientsLoading] = useState(true);
  const [patientsError, setPatientsError] = useState<string | null>(null);
  const [showAddPatient, setShowAddPatient] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [assignedPage, setAssignedPage] = useState(1);

  const [rosterPatients, setRosterPatients] = useState<Patient[]>([]);
  const [rosterTotal, setRosterTotal] = useState(0);
  const [rosterPage, setRosterPage] = useState(1);
  const [rosterQuery, setRosterQuery] = useState('');
  const [debouncedRosterQuery, setDebouncedRosterQuery] = useState('');
  const [rosterLoading, setRosterLoading] = useState(false);
  const [rosterError, setRosterError] = useState<string | null>(null);
  const [clinicianNameById, setClinicianNameById] = useState<Map<string, string>>(new Map());
  const [rosterFacilityId, setRosterFacilityId] = useState('');

  const {
    requests: sharingRequests,
    isLoading: sharingRequestsLoading,
    error: sharingRequestsError,
    refetch: refetchSharingRequests,
  } = useIncomingSharingRequests(doctorId);

  const approveMutation = useApproveIncomingRequest(doctorId);
  const rejectMutation = useRejectIncomingRequest(doctorId);

  useEffect(() => {
    if (!doctorId) return;
    const unsubscribe = listenToDoctorPatients(
      doctorId,
      (nextPatients) => {
        setPatients(nextPatients);
        setPatientsLoading(false);
      },
      (error) => {
        setPatientsError(error.message);
        setPatientsLoading(false);
      }
    );
    return unsubscribe;
  }, [doctorId]);

  useEffect(() => {
    if (!successMessage) return;
    const timer = setTimeout(() => setSuccessMessage(null), 3000);
    return () => clearTimeout(timer);
  }, [successMessage]);

  useEffect(() => {
    const handle = window.setTimeout(() => setDebouncedRosterQuery(rosterQuery.trim()), 300);
    return () => window.clearTimeout(handle);
  }, [rosterQuery]);

  useEffect(() => {
    setRosterPage(1);
  }, [debouncedRosterQuery]);

  useEffect(() => {
    if (!showClinicRoster || !practice?.id) return;
    void listPracticeClinicians(practice.id)
      .then((members) => {
        const map = new Map<string, string>();
        members.forEach((member) => {
          map.set(member.uid, member.displayName || member.email || 'Doctor');
        });
        setClinicianNameById(map);
      })
      .catch(() => {
        setClinicianNameById(new Map());
      });
  }, [showClinicRoster, practice?.id]);

  const loadRoster = useCallback(async () => {
    if (!showClinicRoster || !practice?.id) return;
    setRosterLoading(true);
    setRosterError(null);
    try {
      const result = await listPracticePatientsPage(practice.id, {
        q: debouncedRosterQuery,
        page: rosterPage,
        limit: ROSTER_PAGE_SIZE,
        facilityId: rosterFacilityId || undefined,
      });
      setRosterPatients(result.patients);
      setRosterTotal(result.total);
    } catch (err) {
      setRosterError(err instanceof Error ? err.message : 'Could not load the clinic roster');
      setRosterPatients([]);
      setRosterTotal(0);
    } finally {
      setRosterLoading(false);
    }
  }, [showClinicRoster, practice?.id, debouncedRosterQuery, rosterPage, rosterFacilityId]);

  useEffect(() => {
    if (!showClinicRoster || activeTab !== 'roster') return;
    void loadRoster();
  }, [showClinicRoster, activeTab, loadRoster]);

  useEffect(() => {
    if (!rosterError || activeTab !== 'roster' || !isThrottledMessage(rosterError)) return;
    const retrySeconds = parseRetrySeconds(rosterError) ?? 12;
    const timer = window.setTimeout(() => {
      void loadRoster();
    }, retrySeconds * 1000);
    return () => window.clearTimeout(timer);
  }, [rosterError, activeTab, loadRoster]);

  const refreshAssignedPatients = useCallback(async () => {
    if (!doctorId) return;
    setPatientsLoading(true);
    setPatientsError(null);
    try {
      const nextPatients = await getDoctorPatients(doctorId);
      setPatients(nextPatients);
    } catch (err) {
      setPatientsError(err instanceof Error ? err.message : 'Could not load assigned patients');
    } finally {
      setPatientsLoading(false);
    }
  }, [doctorId]);

  useEffect(() => {
    if (!patientsError || activeTab !== 'assigned' || !isThrottledMessage(patientsError)) return;
    const retrySeconds = parseRetrySeconds(patientsError) ?? 12;
    const timer = window.setTimeout(() => {
      void refreshAssignedPatients();
    }, retrySeconds * 1000);
    return () => window.clearTimeout(timer);
  }, [patientsError, activeTab, refreshAssignedPatients]);

  const pendingCount = sharingRequests.filter((r) => r.status === 'pending').length;

  const statusCounts = useMemo(() => {
    const counts = { total: patients.length, pending: 0, active: 0, unknown: 0 };
    patients.forEach((patient) => {
      counts[patientAccountStatus(patient)] += 1;
    });
    return counts;
  }, [patients]);

  const filteredPatients = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return patients.filter((patient) => {
      const status = patientAccountStatus(patient);
      if (statusFilter !== 'all' && status !== statusFilter) return false;
      if (!needle) return true;
      return (
        (patient.displayName || '').toLowerCase().includes(needle) ||
        (patient.email || '').toLowerCase().includes(needle) ||
        (patient.phoneNumber || '').toLowerCase().includes(needle)
      );
    });
  }, [patients, query, statusFilter]);

  useEffect(() => {
    setAssignedPage(1);
  }, [query, statusFilter]);

  const assignedPageCount = Math.max(1, Math.ceil(filteredPatients.length / ASSIGNED_PAGE_SIZE));
  const assignedPageSafe = Math.min(assignedPage, assignedPageCount);
  const assignedFrom = filteredPatients.length === 0 ? 0 : (assignedPageSafe - 1) * ASSIGNED_PAGE_SIZE + 1;
  const assignedTo = Math.min(assignedPageSafe * ASSIGNED_PAGE_SIZE, filteredPatients.length);
  const assignedPagePatients = filteredPatients.slice(
    (assignedPageSafe - 1) * ASSIGNED_PAGE_SIZE,
    assignedPageSafe * ASSIGNED_PAGE_SIZE,
  );

  const rosterPageCount = Math.max(1, Math.ceil(rosterTotal / ROSTER_PAGE_SIZE));
  const rosterFrom = rosterTotal === 0 ? 0 : (rosterPage - 1) * ROSTER_PAGE_SIZE + 1;
  const rosterTo = Math.min(rosterPage * ROSTER_PAGE_SIZE, rosterTotal);

  const handleAcceptSharingRequest = async (
    patientId: string,
    _doctorId: string,
    requestId: string
  ) => {
    await approveMutation.mutateAsync({ requestId, patientId });
    setSuccessMessage('Request approved successfully!');
  };

  const handleRejectSharingRequest = async (
    patientId: string,
    _doctorId: string,
    requestId: string
  ) => {
    await rejectMutation.mutateAsync({ requestId, patientId });
    setSuccessMessage('Request rejected.');
  };

  const openPatient = (patientId: string) => {
    navigate(`/patient-profile/${patientId}`);
  };

  const renderErrorBanner = (
    message: string,
    onRetry?: () => void,
  ) => (
    <div className="mb-4 flex flex-col gap-3 rounded-[12px] border border-red-200 bg-red-50 p-4 text-red-700 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="font-medium">{message}</p>
        {isThrottledMessage(message) ? (
          <p className="mt-1 text-sm text-red-600/90">
            {(() => {
              const retrySeconds = parseRetrySeconds(message);
              return retrySeconds
                ? `Retrying automatically in ${retrySeconds} seconds…`
                : 'Retrying automatically in a moment…';
            })()}
          </p>
        ) : null}
      </div>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-2 self-start rounded-lg border border-red-200 bg-white px-3 py-1.5 text-sm font-semibold text-red-700 sm:self-center"
        >
          <ArrowPathIcon className="h-4 w-4" />
          Retry now
        </button>
      ) : null}
    </div>
  );

  if (patientsLoading && activeTab === 'assigned') {
    return <PatientsPageSkeleton />;
  }

  const assignedDoctorName = (patient: Patient) => {
    if (!patient.assignedDoctorId) return 'Unassigned';
    if (patient.assignedDoctorId === doctorId) return 'You';
    return clinicianNameById.get(patient.assignedDoctorId) || 'Assigned';
  };

  const accountFilters: ReadonlyArray<{ value: StatusFilter; label: string; count: number }> = [
    { value: 'all', label: 'All', count: statusCounts.total },
    { value: 'active', label: 'In the app', count: statusCounts.active },
    { value: 'pending', label: 'Invited', count: statusCounts.pending },
    { value: 'unknown', label: 'No app account', count: statusCounts.unknown },
  ];
  const statusesInUse = accountFilters.filter((option) => option.value !== 'all' && option.count > 0).length;
  const showAccountFilters = statusesInUse > 1 || statusFilter !== 'all';

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <TabBar variant="subnav" className="min-w-0 flex-1">
          <TabPill active={activeTab === 'assigned'} onClick={() => setActiveTab('assigned')}>
            Your patients
            <TabCount active={activeTab === 'assigned'}>{patients.length}</TabCount>
          </TabPill>
          {showClinicRoster ? (
            <TabPill active={activeTab === 'roster'} onClick={() => setActiveTab('roster')}>
              Clinic roster
              {rosterTotal ? <TabCount active={activeTab === 'roster'}>{rosterTotal}</TabCount> : null}
            </TabPill>
          ) : null}
          <TabPill active={activeTab === 'requests'} onClick={() => setActiveTab('requests')}>
            Share requests
            {pendingCount > 0 ? (
              <TabCount active={activeTab === 'requests'}>{pendingCount}</TabCount>
            ) : null}
          </TabPill>
        </TabBar>
        {!isClinicEmployedClinician && activeTab !== 'requests' ? (
          <button type="button" onClick={() => setShowAddPatient(true)} className="btn-primary h-8 shrink-0 px-3 text-xs">
            <PlusIcon className="h-3.5 w-3.5" />
            Add patient
          </button>
        ) : null}
      </div>

      {successMessage && (
        <div className="rounded-[12px] border border-green-200 bg-green-50 p-3 text-sm text-green-700">
          {successMessage}
        </div>
      )}

      {pendingCount > 0 && activeTab !== 'requests' ? (
        <button
          type="button"
          onClick={() => setActiveTab('requests')}
          className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-left text-sm text-amber-950"
        >
          <span>
            {pendingCount === 1
              ? '1 person asked to share their record with you.'
              : `${pendingCount} people asked to share their records with you.`}
          </span>
          <span className="shrink-0 text-xs font-semibold text-amber-800">Review</span>
        </button>
      ) : null}

      {patientsError && activeTab === 'assigned'
        ? renderErrorBanner(patientsError, () => {
            void refreshAssignedPatients();
          })
        : null}
      {rosterError && activeTab === 'roster'
        ? renderErrorBanner(rosterError, () => {
            void loadRoster();
          })
        : null}
      {sharingRequestsError && activeTab === 'requests' ? (
        <div className="mb-4 rounded-[12px] border border-red-200 bg-red-50 p-4 text-red-700">
          {sharingRequestsError.message}
        </div>
      ) : null}

      {activeTab === 'assigned' ? (
        <div className="clinic-table-shell flex min-h-0 flex-1 flex-col">
          <div className="clinic-table-head flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:px-4">
            <div className="flex flex-wrap items-center gap-2">
              {showAccountFilters
                ? accountFilters
                    .filter((option) => option.value === 'all' || option.count > 0 || option.value === statusFilter)
                    .map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={statusFilter === option.value}
                        onClick={() => setStatusFilter(option.value)}
                        className={
                          statusFilter === option.value
                            ? 'h-8 rounded-full bg-[#425950] px-3 text-xs font-semibold text-white'
                            : 'h-8 rounded-full border border-[#e1e7ef] bg-white px-3 text-xs font-semibold text-[#344256]'
                        }
                      >
                        {option.label} ({option.count})
                      </button>
                    ))
                : null}
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search by name, phone or email"
                aria-label="Search your patients"
                className="h-8 w-full rounded-lg border border-[#e1e7ef] bg-[#f8fafc] px-2.5 text-xs text-[#344256] outline-none focus:border-[#427160] sm:w-56"
              />
            </div>
          </div>
          {filteredPatients.length === 0 && !query && statusFilter === 'all' ? (
            <div className="flex flex-col items-center px-6 py-14 text-center">
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#eef4f0] text-[#427160]">
                <UserGroupIcon className="h-7 w-7" />
              </div>
              <p className="text-base font-semibold text-[#344256]">No patients assigned yet</p>
              <p className="mt-2 max-w-md text-sm text-[#65758b]">
                Patients linked to you through sharing requests, appointments, or clinic roster assignment will appear here.
              </p>
              {!isClinicEmployedClinician ? (
                <button
                  type="button"
                  onClick={() => setShowAddPatient(true)}
                  className="btn-primary mt-5 h-10 px-4"
                >
                  <PlusIcon className="h-4 w-4" />
                  Add patient
                </button>
              ) : null}
            </div>
          ) : (
            <div className="min-h-0 flex-1 overflow-y-auto">
              <DoctorPatientRecordsTable
                patients={assignedPagePatients}
                emptyMessage="No assigned patients match your filters."
                onOpen={openPatient}
              />
            </div>
          )}
          <ListFooter
            from={assignedFrom}
            to={assignedTo}
            total={filteredPatients.length}
            page={assignedPageSafe}
            pageCount={assignedPageCount}
            onPrevious={() => setAssignedPage((current) => Math.max(1, current - 1))}
            onNext={() => setAssignedPage((current) => Math.min(assignedPageCount, current + 1))}
          />
        </div>
      ) : null}

      {activeTab === 'roster' ? (
        <div className="clinic-table-shell flex min-h-0 flex-1 flex-col">
          <div className="clinic-table-head flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:px-4">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-[#344256]">Everyone at this clinic</h3>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <FacilityScopeSelect
                value={rosterFacilityId}
                onChange={setRosterFacilityId}
                className="w-full text-xs font-medium text-[#65758b] sm:w-44"
              />
              <input
                value={rosterQuery}
                onChange={(event) => setRosterQuery(event.target.value)}
                placeholder="Search the clinic roster"
                className="h-8 w-full rounded-lg border border-[#e1e7ef] bg-[#f8fafc] px-2.5 text-xs text-[#344256] outline-none focus:border-[#427160] sm:w-64"
              />
            </div>
          </div>
          {rosterLoading && rosterPatients.length === 0 ? (
            <DataTablePageSkeleton columns={5} rows={8} withToolbar={false} />
          ) : (
            <>
              <div className={clsx('min-h-0 flex-1 overflow-y-auto', rosterLoading && 'opacity-60')}>
                {rosterPatients.length === 0 && !debouncedRosterQuery ? (
                  <div className="flex flex-col items-center px-6 py-14 text-center">
                    <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#eef4f0] text-[#427160]">
                      <UserGroupIcon className="h-7 w-7" />
                    </div>
                    <p className="text-base font-semibold text-[#344256]">Clinic roster is empty</p>
                    <p className="mt-2 max-w-md text-sm text-[#65758b]">
                      Bulk-imported patients from your clinic admin will show up here once they are linked to this practice.
                    </p>
                  </div>
                ) : (
                  <DoctorPatientRecordsTable
                    patients={rosterPatients}
                    emptyMessage={
                      debouncedRosterQuery
                        ? 'No clinic patients match your search.'
                        : 'No patients on the clinic roster yet.'
                    }
                    onOpen={openPatient}
                    assignedDoctorName={assignedDoctorName}
                  />
                )}
              </div>
              <ListFooter
                from={rosterFrom}
                to={rosterTo}
                total={rosterTotal}
                page={rosterPage}
                pageCount={rosterPageCount}
                disabled={rosterLoading}
                onPrevious={() => setRosterPage((current) => Math.max(1, current - 1))}
                onNext={() => setRosterPage((current) => current + 1)}
              />
            </>
          )}
        </div>
      ) : null}

      {activeTab === 'requests' ? (
        <div className="clinic-table-shell">
          <div className="clinic-table-head flex items-start justify-between gap-3 px-4 py-3 sm:px-5">
            <div>
              <h3 className="text-sm font-semibold text-[#344256]">Waiting for your answer</h3>
            </div>
            <button
              type="button"
              onClick={() => void refetchSharingRequests()}
              disabled={approveMutation.isPending || rejectMutation.isPending}
              className="h-8 shrink-0 rounded-lg border border-[#e1e7ef] bg-white px-3 text-xs font-semibold text-[#344256] disabled:opacity-60"
            >
              Refresh
            </button>
          </div>
          <div className="p-3 sm:p-4">
          <SharingRequestsList
            requests={sharingRequests}
            loading={sharingRequestsLoading}
            doctorId={doctorId || ''}
            onAccept={handleAcceptSharingRequest}
            onReject={handleRejectSharingRequest}
          />
          </div>
        </div>
      ) : null}

      <AddPatientModal
        isOpen={showAddPatient}
        onClose={() => setShowAddPatient(false)}
        onAdded={(result) => {
          setSuccessMessage(result.inviteWarning || 'Patient added successfully');
          setShowAddPatient(false);
          void refreshAssignedPatients();
          if (showClinicRoster) void loadRoster();
        }}
      />
    </div>
  );
};

function ListFooter({
  from,
  to,
  total,
  page,
  pageCount,
  disabled,
  onPrevious,
  onNext,
}: {
  from: number;
  to: number;
  total: number;
  page: number;
  pageCount: number;
  disabled?: boolean;
  onPrevious: () => void;
  onNext: () => void;
}) {
  if (total === 0 || pageCount <= 1) return null;

  return (
    <div className="mt-auto flex shrink-0 flex-col gap-2 border-t border-[#eef2f6] px-3 py-2 text-xs text-[#65758b] sm:flex-row sm:items-center sm:justify-between sm:px-4">
      <p>
        Showing {from}–{to} of {total}
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={disabled || page <= 1}
          onClick={onPrevious}
          className="rounded-lg border border-[#e1e7ef] px-2.5 py-1 text-xs font-semibold text-[#344256] disabled:opacity-50"
        >
          Previous
        </button>
        <span className="tabular-nums">
          Page {page} of {pageCount}
        </span>
        <button
          type="button"
          disabled={disabled || page >= pageCount}
          onClick={onNext}
          className="rounded-lg border border-[#e1e7ef] px-2.5 py-1 text-xs font-semibold text-[#344256] disabled:opacity-50"
        >
          Next
        </button>
      </div>
    </div>
  );
}

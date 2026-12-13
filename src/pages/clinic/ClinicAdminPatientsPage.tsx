import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BulkPatientImportPanel } from '../../components/onboarding/BulkPatientImportPanel';
import { UnichartPdfImportPanel } from '../../components/clinic/UnichartPdfImportPanel';
import { ClinicAddPatientPanel, type ClinicAddPatientResult } from '../../components/clinic/ClinicAddPatientPanel';
import {
  BULK_APP_INVITE_MAX,
  ClinicPatientBulkActions,
  type AppInviteChannel,
} from '../../components/clinic/ClinicPatientBulkActions';
import { ClinicSecondaryAction } from '../../components/clinic/ClinicSecondaryAction';
import { PageShell } from '../../components/page-layout';
import { useAuth } from '../../hooks/AuthContext';
import { usePermissions } from '../../hooks/usePermissions';
import { userFacingLoadError } from '../../services/djangoApiService';
import { readRosterCache, rosterCacheKey, writeRosterCache } from '../../lib/clinicPageCache';
import {
  bulkAssignPracticePatients,
  bulkSendPatientAppInvites,
  invalidateRosterCache,
  listPracticePatientsPage,
  updatePracticePatientAssignedDoctor,
} from '../../services/practicePatientService';
import { listPracticeClinicians } from '../../services/practiceSettingsService';
import { formatSaPhoneIntlDisplay } from '../../lib/formatSaPhone';
import { DataTablePageSkeleton } from '../../components/ui';
import { FacilityScopeSelect } from '../../components/clinic/FacilityScopeSelect';
import { unichartsChartNameLabel } from '../../lib/patientDisplayName';
import { PatientWarriorAvatar } from '../../components/patients/PatientWarriorAvatar';
import type { Patient, PracticeMember } from '../../types';

const PAGE_SIZE = 50;

export const ClinicAdminPatientsPage: React.FC = () => {
  const { user, practiceSession } = useAuth();
  const { can } = usePermissions();
  const practice = practiceSession?.practice;
  const seededRoster = practice?.id
    ? readRosterCache(rosterCacheKey(practice.id, { page: 1, facilityId: '' }))
    : null;
  const [patients, setPatients] = useState<Patient[]>(
    () => (seededRoster?.patients as Patient[]) ?? [],
  );
  const [total, setTotal] = useState(seededRoster?.total ?? 0);
  const [page, setPage] = useState(1);
  const [clinicians, setClinicians] = useState<PracticeMember[]>([]);
  const [loading, setLoading] = useState(!seededRoster);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [assigningPatientId, setAssigningPatientId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [selectAllMatching, setSelectAllMatching] = useState(false);
  const [bulkDoctorId, setBulkDoctorId] = useState('');
  const [inviteChannel, setInviteChannel] = useState<AppInviteChannel>('whatsapp');
  const [inviteBusy, setInviteBusy] = useState(false);
  const [assignBusy, setAssignBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [facilityId, setFacilityId] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const importPanelRef = React.useRef<HTMLDivElement>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [copiedClinicCode, setCopiedClinicCode] = useState(false);

  const canManagePatients = can('managePatients');
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(page * PAGE_SIZE, total);

  useEffect(() => {
    const handle = window.setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => window.clearTimeout(handle);
  }, [search]);

  useEffect(() => {
    setPage(1);
    setSelectedIds(new Set());
    setSelectAllMatching(false);
  }, [debouncedSearch, facilityId]);

  const loadClinicians = useCallback(async () => {
    if (!practice?.id) return;
    try {
      const clinicianRows = await listPracticeClinicians(practice.id);
      setClinicians(clinicianRows);
    } catch {
      // A missing session rejects with "Not signed in". The roster request
      // already reports that. Leave the assign list empty instead of an
      // unhandled rejection.
      setClinicians([]);
    }
  }, [practice?.id]);

  const loadPatients = useCallback(async () => {
    if (!practice?.id) return;
    const cacheKey = rosterCacheKey(practice.id, {
      q: debouncedSearch,
      page,
      facilityId,
    });
    const cached = readRosterCache(cacheKey);
    if (cached) {
      setPatients(cached.patients as Patient[]);
      setTotal(cached.total);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError(null);
    setRefreshing(true);
    try {
      const result = await listPracticePatientsPage(practice.id, {
        q: debouncedSearch,
        page,
        limit: PAGE_SIZE,
        facilityId: facilityId || undefined,
      });
      setPatients(result.patients);
      setTotal(result.total);
      writeRosterCache(cacheKey, { patients: result.patients, total: result.total });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the patient roster.');
      if (!cached) {
        setPatients([]);
        setTotal(0);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [practice?.id, debouncedSearch, page, facilityId]);

  useEffect(() => {
    void loadClinicians();
  }, [loadClinicians]);

  useEffect(() => {
    void loadPatients();
  }, [loadPatients]);

  useEffect(() => {
    if (!importOpen) return;
    importPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [importOpen]);

  const copyClinicCode = async () => {
    if (!practice?.clinicCode) return;
    try {
      await navigator.clipboard.writeText(practice.clinicCode);
      setCopiedClinicCode(true);
      window.setTimeout(() => setCopiedClinicCode(false), 2000);
    } catch {
      setError('Could not copy the clinic code.');
    }
  };

  const clinicianNameById = useMemo(() => {
    const map = new Map<string, string>();
    clinicians.forEach((member) => {
      map.set(member.uid, member.displayName || member.email || 'Doctor');
    });
    return map;
  }, [clinicians]);

  const pageIds = useMemo(() => patients.map((patient) => patient.id), [patients]);
  const allPageSelected =
    pageIds.length > 0 && (selectAllMatching || pageIds.every((id) => selectedIds.has(id)));
  const selectedCount = selectAllMatching ? total : selectedIds.size;

  const toggleRow = (patientId: string) => {
    if (selectAllMatching) {
      setSelectAllMatching(false);
      setSelectedIds(new Set(pageIds.filter((id) => id !== patientId)));
      return;
    }
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(patientId)) next.delete(patientId);
      else next.add(patientId);
      return next;
    });
  };

  const togglePage = () => {
    if (selectAllMatching || allPageSelected) {
      setSelectAllMatching(false);
      setSelectedIds((current) => {
        const next = new Set(current);
        pageIds.forEach((id) => next.delete(id));
        return next;
      });
      return;
    }
    setSelectedIds((current) => {
      const next = new Set(current);
      pageIds.forEach((id) => next.add(id));
      return next;
    });
  };

  const clearSelection = () => {
    setSelectedIds(new Set());
    setSelectAllMatching(false);
  };

  const handleBulkAppInvite = async () => {
    if (!canManagePatients || !practice?.id || selectedCount === 0) return;
    setInviteBusy(true);
    setError(null);
    setSuccess(null);
    try {
      const preview = await bulkSendPatientAppInvites(practice.id, {
        channels: inviteChannel,
        patientIds: selectAllMatching ? [] : Array.from(selectedIds),
        allMatching: selectAllMatching,
        q: selectAllMatching ? debouncedSearch : '',
        dryRun: true,
      });
      const sample = preview.previewText?.trim() || '';
      const appLink = preview.appDownloadUrl?.trim() || '';
      const intro =
        selectAllMatching && total > pageIds.length
          ? `Send the Anixi app invite to all ${selectedCount} patients matching this search`
          : `Send the Anixi app invite to ${selectedCount} selected patient${selectedCount === 1 ? '' : 's'}`;
      const channelLabel =
        inviteChannel === 'whatsapp'
          ? 'via WhatsApp only (Meta template with app link + clinic code)'
          : inviteChannel === 'email'
            ? 'via email only'
            : 'via WhatsApp and email (where contact details exist)';
      const linkLine = appLink ? `\n\nApp link in message:\n${appLink}` : '';
      const backgroundLine = preview.willQueue
        ? `\n\nThis is sent in the background, in batches of ${BULK_APP_INVITE_MAX}.`
        : '';
      if (
        !window.confirm(
          `${intro} ${channelLabel}?${backgroundLine}${linkLine}\n\nMessage preview:\n\n${sample.slice(0, 900)}${sample.length > 900 ? '…' : ''}`,
        )
      ) {
        return;
      }
      const result = await bulkSendPatientAppInvites(practice.id, {
        channels: inviteChannel,
        patientIds: selectAllMatching ? [] : Array.from(selectedIds),
        allMatching: selectAllMatching,
        q: selectAllMatching ? debouncedSearch : '',
      });
      if (result.queued) {
        const count = result.recipientCount ?? selectedCount;
        setSuccess(
          `Sending to ${count.toLocaleString()} patients in the background. Patients who already activated are skipped.`,
        );
        return;
      }
      const wa = result.sentWhatsapp ?? 0;
      const em = result.sentEmail ?? 0;
      const fail = result.failed ?? 0;
      const skipped = result.skipped ?? 0;
      const skippedNote = skipped
        ? ` ${skipped} already activated, not sent.`
        : '';
      if (inviteChannel === 'whatsapp') {
        setSuccess(
          fail > 0
            ? `WhatsApp invites, sent: ${wa}, failed: ${fail}.${skippedNote}`
            : `WhatsApp app invites sent to ${wa} patient${wa === 1 ? '' : 's'}.${skippedNote}`,
        );
      } else if (inviteChannel === 'email') {
        setSuccess(`Email app invites sent to ${em} patient${em === 1 ? '' : 's'}.${skippedNote}`);
      } else {
        setSuccess(
          `App invites sent, WhatsApp: ${wa}, email: ${em}${fail ? `, failed: ${fail}` : ''}.${skippedNote}`,
        );
      }
      if (fail > 0 && (result.results?.length ?? 0) > 0) {
        const firstErr = result.results?.find((row) => !row.success)?.error;
        if (firstErr) {
          setError(`Some invites failed (example: ${firstErr})`);
        }
      }
    } catch (err) {
      setError(userFacingLoadError(err, 'Could not send WhatsApp invites.'));
    } finally {
      setInviteBusy(false);
    }
  };

  const handleBulkAssign = async (assignedDoctorId: string | null) => {
    if (!canManagePatients || !practice?.id || selectedCount === 0) return;
    const doctorLabel =
      assignedDoctorId == null
        ? 'unassigned'
        : clinicianNameById.get(assignedDoctorId) || 'this doctor';
    const confirmLarge =
      selectAllMatching && total > pageIds.length
        ? assignedDoctorId == null
          ? `Unassign all ${total} patients matching this search?`
          : `Assign all ${total} patients matching this search to ${doctorLabel}?`
        : selectedCount > 20
          ? assignedDoctorId == null
            ? `Unassign ${selectedCount} selected patients?`
            : `Assign ${selectedCount} selected patients to ${doctorLabel}?`
          : null;
    if (confirmLarge && !window.confirm(confirmLarge)) return;
    setAssignBusy(true);
    setError(null);
    try {
      const result = await bulkAssignPracticePatients(practice.id, {
        assignedDoctorId,
        patientIds: selectAllMatching ? [] : Array.from(selectedIds),
        allMatching: selectAllMatching,
        q: selectAllMatching ? debouncedSearch : '',
      });
      setSuccess(
        assignedDoctorId
          ? `${result.assigned} patient${result.assigned === 1 ? '' : 's'} assigned to ${doctorLabel}.`
          : `${result.assigned} patient${result.assigned === 1 ? '' : 's'} unassigned.`,
      );
      clearSelection();
      await loadPatients();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not assign these patients.');
    } finally {
      setAssignBusy(false);
    }
  };

  const handleAssignDoctor = async (patientId: string, doctorId: string) => {
    if (!canManagePatients || !practice?.id) return;
    setAssigningPatientId(patientId);
    try {
      await updatePracticePatientAssignedDoctor(
        practice.id,
        patientId,
        doctorId || null,
      );
      setPatients((current) =>
        current.map((patient) =>
          patient.id === patientId
            ? { ...patient, assignedDoctorId: doctorId || undefined }
            : patient,
        ),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not assign this doctor.');
    } finally {
      setAssigningPatientId(null);
    }
  };

  const handleAdded = (result: ClinicAddPatientResult) => {
    const parts = [`${result.displayName} was added to the roster.`];
    if (practice?.clinicCode) {
      parts.push(`They activate with clinic code ${practice.clinicCode}.`);
    }
    if (result.inviteQueued) {
      parts.push('Activation instructions were emailed.');
    }
    if (practice?.id) invalidateRosterCache(practice.id);
    setSuccess(result.inviteWarning ? `${parts.join(' ')} ${result.inviteWarning}` : parts.join(' '));
    setError(null);
    setAddOpen(false);
    setSearch(result.displayName);
    setPage(1);
  };

  if (!user || !practice) {
    return null;
  }

  const hasRoster = total > 0;
  const showImport = canManagePatients && !loading && (!hasRoster || importOpen);
  const refreshAfterImport = () => {
    setPage(1);
    setImportOpen(false);
    void loadPatients();
  };

  const importPanel = canManagePatients ? (
    <div className="space-y-6">
      <UnichartPdfImportPanel practiceId={practice.id} onComplete={refreshAfterImport} />
      <BulkPatientImportPanel
        doctorId={user.id}
        practiceId={practice.id}
        practiceName={practice.name}
        clinicCode={practice.clinicCode}
        onComplete={refreshAfterImport}
      />
    </div>
  ) : null;

  return (
    <PageShell maxWidth="full" className="py-6 sm:py-8">
      {!canManagePatients ? (
        <div className="mt-2 clinic-panel-pad p-5 text-sm text-[#65758b]">
          You can view the clinic roster but don&apos;t have permission to import patients.
        </div>
      ) : null}

      {practice.clinicCode ? (
        <div className="mt-4 flex flex-col gap-3 clinic-panel-pad px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#8FA0B6]">
              Clinic activation code
            </p>
            <p className="mt-1 text-sm text-[#65758b]">
              Every patient uses this same code in the Anixi app, then confirms their name and details
              against the roster.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-lg bg-[#f4f7f6] px-4 py-2 font-mono text-lg font-bold tracking-widest text-[#1e3a5f]">
              {practice.clinicCode}
            </span>
            <button
              type="button"
              onClick={() => void copyClinicCode()}
              className="rounded-full border border-[#e1e7ef] px-4 py-2 text-sm font-semibold text-[#344256] hover:bg-[#f8fafc]"
            >
              {copiedClinicCode ? 'Copied' : 'Copy code'}
            </button>
          </div>
        </div>
      ) : null}

      {showImport && !hasRoster ? <div className="mt-2">{importPanel}</div> : null}

      <div className={hasRoster || loading ? 'mt-2' : 'mt-10'}>
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-3">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email, or phone"
            className="glass-input min-w-0 w-full flex-1 rounded-xl border px-3 py-2.5 text-sm shadow-none ring-0 focus:ring-0"
          />
          <FacilityScopeSelect value={facilityId} onChange={setFacilityId} className="w-full sm:w-56 text-xs font-medium text-[#65758b]" />
          {canManagePatients ? (
            <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
              {hasRoster ? (
                <ClinicSecondaryAction
                  open={importOpen}
                  onToggle={() => setImportOpen((open) => !open)}
                  revealLabel="Import CSV or UniCharts PDF"
                  hideLabel="Hide import"
                />
              ) : null}
              <button
                type="button"
                onClick={() => setAddOpen(true)}
                className="rounded-full bg-anixi-green px-5 py-2.5 text-sm font-semibold text-white hover:opacity-90"
              >
                Add one patient
              </button>
            </div>
          ) : null}
        </div>
        {showImport && hasRoster ? (
          <div ref={importPanelRef} className="mb-6 scroll-mt-24">
            {importPanel}
          </div>
        ) : null}
        {error ? (
          <p className="mb-3 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </p>
        ) : null}
        {success ? (
          <p className="mb-3 rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            {success}
          </p>
        ) : null}
        {canManagePatients && addOpen ? (
          <div className="mb-4">
            <ClinicAddPatientPanel
              open={addOpen}
              onCancel={() => setAddOpen(false)}
              onAdded={handleAdded}
            />
          </div>
        ) : null}
        {canManagePatients && selectedCount > 0 ? (
          <ClinicPatientBulkActions
            selectedCount={selectedCount}
            selectAllMatching={selectAllMatching}
            totalMatching={total}
            pagePatientCount={pageIds.length}
            inviteChannel={inviteChannel}
            onInviteChannelChange={setInviteChannel}
            onSendAppInvite={() => void handleBulkAppInvite()}
            inviteBusy={inviteBusy}
            bulkDoctorId={bulkDoctorId}
            onBulkDoctorChange={setBulkDoctorId}
            clinicians={clinicians}
            onAssign={(doctorId) => void handleBulkAssign(doctorId)}
            onUnassign={() => void handleBulkAssign(null)}
            assignBusy={assignBusy}
            onSelectAllMatching={() => {
              setSelectAllMatching(true);
              setSelectedIds(new Set(pageIds));
            }}
            onClear={clearSelection}
          />
        ) : null}
        <div className="overflow-hidden clinic-panel-pad shadow-sm">
          {loading ? (
            <DataTablePageSkeleton columns={6} rows={8} />
          ) : patients.length === 0 ? (
            <p className="p-6 text-sm text-[#65758b]">
              {debouncedSearch
                ? 'No patients match your search.'
                : 'No patients yet. Add one person or import a CSV.'}
            </p>
          ) : (
            <>
              <div className={`overflow-x-auto ${refreshing ? 'opacity-60' : ''}`}>
                <table className="min-w-full text-left text-sm">
                  <thead className="bg-[#fafcfb] text-xs font-semibold uppercase tracking-wide text-[#65758b]">
                    <tr>
                      {canManagePatients ? (
                        <th className="w-10 px-4 py-3">
                          <input
                            type="checkbox"
                            aria-label="Select patients on this page"
                            checked={allPageSelected}
                            onChange={togglePage}
                          />
                        </th>
                      ) : null}
                      <th className="px-4 py-3">Name</th>
                      <th className="px-4 py-3">Email</th>
                      <th className="px-4 py-3">Phone</th>
                      <th className="px-4 py-3">Account</th>
                      <th className="px-4 py-3">Assigned doctor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eef2f6]">
                    {patients.map((patient) => (
                      <tr key={patient.id} className="text-[#344256]">
                        {canManagePatients ? (
                          <td className="px-4 py-3">
                            <input
                              type="checkbox"
                              aria-label={`Select ${patient.displayName || 'patient'}`}
                              checked={selectAllMatching || selectedIds.has(patient.id)}
                              onChange={() => toggleRow(patient.id)}
                            />
                          </td>
                        ) : null}
                        <td className="px-4 py-3">
                          <Link
                            to={`/clinic/patients/${patient.id}`}
                            className="flex items-center gap-3 font-medium text-anixi-green hover:underline"
                          >
                            <PatientWarriorAvatar
                              displayName={patient.displayName}
                              profileImageUrl={patient.photoURL}
                              size="sm"
                            />
                            <span>{patient.displayName || '-'}</span>
                          </Link>
                          {(() => {
                            const chartLabel = unichartsChartNameLabel(
                              patient.displayName,
                              patient.unichartChartName,
                            );
                            if (!chartLabel || chartLabel === (patient.displayName || '').toUpperCase()) {
                              return null;
                            }
                            return (
                              <p className="mt-0.5 text-[11px] text-[#8FA0B6]">
                                Chart: {chartLabel}
                              </p>
                            );
                          })()}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs">
                          {patient.email || '-'}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 tabular-nums text-[#344256]">
                          {formatSaPhoneIntlDisplay(patient.phoneE164, patient.phoneNumber) || '-'}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={
                              patient.rosterStatus === 'active'
                                ? 'rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700'
                                : 'rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700'
                            }
                          >
                            {patient.rosterStatus === 'active' ? 'Activated' : 'Pending activation'}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {canManagePatients ? (
                            <select
                              value={patient.assignedDoctorId || ''}
                              disabled={assigningPatientId === patient.id}
                              onChange={(event) =>
                                void handleAssignDoctor(patient.id, event.target.value)
                              }
                              className="w-full min-w-[180px] rounded-lg border border-[#e1e7ef] px-2 py-1.5 text-sm"
                            >
                              <option value="">Unassigned</option>
                              {clinicians.map((clinician) => (
                                <option key={clinician.uid} value={clinician.uid}>
                                  {clinician.displayName || clinician.email || clinician.uid}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="text-[#65758b]">
                              {patient.assignedDoctorId
                                ? clinicianNameById.get(patient.assignedDoctorId) || 'Assigned'
                                : 'Unassigned'}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-col gap-3 border-t border-[#eef2f6] px-4 py-3 text-sm text-[#65758b] sm:flex-row sm:items-center sm:justify-between">
                <p>
                  Showing {from}-{to} of {total}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1 || refreshing}
                    onClick={() => setPage((current) => Math.max(1, current - 1))}
                    className="rounded-lg border border-[#e1e7ef] px-3 py-1.5 text-sm font-semibold text-[#344256] disabled:opacity-50"
                  >
                    Previous
                  </button>
                  <span className="tabular-nums">
                    Page {page} of {pageCount}
                  </span>
                  <button
                    type="button"
                    disabled={page >= pageCount || refreshing}
                    onClick={() => setPage((current) => current + 1)}
                    className="rounded-lg border border-[#e1e7ef] px-3 py-1.5 text-sm font-semibold text-[#344256] disabled:opacity-50"
                  >
                    Next
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

    </PageShell>
  );
};

export default ClinicAdminPatientsPage;

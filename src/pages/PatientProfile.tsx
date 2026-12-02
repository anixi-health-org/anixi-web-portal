import React, { useEffect, useMemo, useState } from 'react';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeftIcon, CalendarDaysIcon, PlusIcon } from '@heroicons/react/24/outline';
import { AppointmentContextBanner } from '../components/patients/AppointmentContextBanner';
import { PatientCareQuickLinks } from '../components/patients/PatientCareQuickLinks';
import { PatientProfileIdentityCard, usePatientHealthSnapshot } from '../components/patients/PatientProfileIdentityCard';
import { recordPatientVisit } from '../services/recentPatientsService';
import { logPatientActivity } from '../services/patientActivityService';
import { getDoctorPatientAppointments } from '../services/appointmentService';
import { AppointmentDetails } from '../components/appointments/AppointmentDetails';
import { AppointmentList } from '../components/appointments/AppointmentList';
import { useAuth } from '../hooks/useAuth';
import { getPatientForDoctorView } from '../services/patientManagementService';
import { Appointment, Patient } from '../types';
import { CreateAppointmentModal } from '../components/appointments/CreateAppointmentModal';
import { convertTimestamp } from '../utils/dateFormatter';
import { formatGender, formatName } from '../utils/dataFormatter';
import { patientContactLabel } from '../utils/patientContact';
import { patientAccountStatus, patientAccountStatusLabel } from '../utils/patientRosterStatus';
import { PatientProfileSkeleton } from '../components/ui';
import {
  getPatientWearableSummary,
  type PatientWearableSummary,
} from '../services/wearableService';
import { PatientClinicalMetricsPanel } from '../components/metrics/ClinicalMetricsPanels';
import { OfflineChartBanner } from '../components/OfflineStatusBanner';
import { usePatientMedicalVaultAccess } from '../hooks/usePatientMedicalVaultAccess';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { getPatientClinicalMetrics, type PatientClinicalMetrics } from '../services/clinicalMetricsService';
import {
  getOfflinePatientStore,
  type OfflinePatientSnapshot,
} from '../services/offlinePatientStore';
import { PreventionChartCard } from '../components/prevention/PreventionChartCard';
import { canActClinically } from '../lib/prevention';

export const PatientProfile: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { patientId } = useParams<{ patientId: string }>();
  const { user, practiceSession } = useAuth();
  const practiceId = practiceSession?.practice?.id;
  const online = useOnlineStatus();
  const [offlineSnapshot, setOfflineSnapshot] = useState<OfflinePatientSnapshot | null>(null);
  const [viewingCached, setViewingCached] = useState(false);
  const [pinBusy, setPinBusy] = useState(false);

  const contextState = (location.state ?? {}) as {
    appointmentId?: string;
    appointmentTime?: string;
    appointmentDate?: string;
    consultType?: string;
    status?: string;
    patientName?: string;
    patientEmail?: string;
  };
  const appointmentContextId =
    typeof contextState.appointmentId === 'string' && contextState.appointmentId.length > 0
      ? contextState.appointmentId
      : undefined;

  const [patient, setPatient] = useState<Patient | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showFollowUpModal, setShowFollowUpModal] = useState(false);
  const [patientAppointments, setPatientAppointments] = useState<Appointment[]>([]);
  const [appointmentsLoading, setAppointmentsLoading] = useState(false);
  const [appointmentsError, setAppointmentsError] = useState<string | null>(null);
  const [selectedAppointment, setSelectedAppointment] = useState<Appointment | null>(null);
  const [wearableSummary, setWearableSummary] = useState<PatientWearableSummary | null>(null);
  const [clinicalMetrics, setClinicalMetrics] = useState<PatientClinicalMetrics | null>(null);

  const logActivity = (
    actionType: string,
    description: string,
    metadata?: Record<string, string | number | boolean | null | undefined>
  ) => {
    if (!user?.id || !patient?.id) return;
    void logPatientActivity({
      doctorId: user.id,
      patientId: patient.id,
      practiceId,
      appointmentId: appointmentContextId,
      actionType,
      description,
      metadata: {
        contextStatus: contextState.status,
        contextConsultType: contextState.consultType,
        contextAppointmentDate: contextState.appointmentDate,
        contextAppointmentTime: contextState.appointmentTime,
        ...(metadata || {}),
      },
    });
  };

  useEffect(() => {
    const fetchPatient = async () => {
      if (!user || !patientId) {
        setIsLoading(false);
        return;
      }

      try {
        setIsLoading(true);
        setError(null);
        setViewingCached(false);
        const foundPatient = await getPatientForDoctorView(user.id, patientId, {
          patientName: contextState.patientName,
          patientEmail: contextState.patientEmail,
        });
        if (!foundPatient) {
          const cached = await getOfflinePatientStore().getSnapshot(
            user.id,
            practiceId,
            patientId,
          );
          if (cached) {
            setPatient(cached.patient);
            setPatientAppointments(cached.appointments);
            setClinicalMetrics(cached.clinicalMetrics);
            setOfflineSnapshot(cached);
            setViewingCached(true);
            setError(null);
            return;
          }
          setError('Patient not found or you do not have access to this record.');
          return;
        }
        setPatient(foundPatient);
        recordPatientVisit(
          foundPatient.id,
          foundPatient.displayName || foundPatient.email || foundPatient.id,
          foundPatient.email
        );
        const existing = await getOfflinePatientStore().getSnapshot(
          user.id,
          practiceId,
          foundPatient.id,
        );
        setOfflineSnapshot(existing);
        try {
          const wearable = await getPatientWearableSummary(foundPatient.id);
          setWearableSummary(wearable);
        } catch {
          setWearableSummary(null);
        }
      } catch {
        const cached = await getOfflinePatientStore().getSnapshot(
          user.id,
          practiceId,
          patientId,
        );
        if (cached) {
          setPatient(cached.patient);
          setPatientAppointments(cached.appointments);
          setClinicalMetrics(cached.clinicalMetrics);
          setOfflineSnapshot(cached);
          setViewingCached(true);
          setError(null);
        } else {
          setError(
            online
              ? 'Failed to load patient profile'
              : 'This patient is not available offline. Open the chart once while online to cache it.',
          );
        }
      } finally {
        setIsLoading(false);
      }
    };

    fetchPatient();
  }, [user, patientId, contextState.patientEmail, contextState.patientName, practiceId, online]);

  useEffect(() => {
    const loadAppointments = async () => {
      if (!patient?.id || !user?.id || viewingCached) {
        return;
      }

      try {
        setAppointmentsLoading(true);
        setAppointmentsError(null);
        const appointments = await getDoctorPatientAppointments(user.id, patient.id);
        setPatientAppointments(appointments);
      } catch {
        setAppointmentsError('Failed to load appointments for this patient');
      } finally {
        setAppointmentsLoading(false);
      }
    };

    loadAppointments();
  }, [patient?.id, user?.id, viewingCached]);

  const refreshPatientAppointments = async () => {
    if (!patient?.id || !user?.id) return;
    try {
      setAppointmentsLoading(true);
      setAppointmentsError(null);
      const appointments = await getDoctorPatientAppointments(user.id, patient.id);
      setPatientAppointments(appointments);
    } catch {
      setAppointmentsError('Failed to refresh appointments');
    } finally {
      setAppointmentsLoading(false);
    }
  };

  const handleAppointmentStatusChange = (appointmentId: string, newStatus: Appointment['status']) => {
    setPatientAppointments((prev) =>
      prev.map((appointment) =>
        appointment.id === appointmentId
          ? { ...appointment, status: newStatus, updatedAt: new Date() }
          : appointment
      )
    );
  };

  const handleAppointmentReschedule = async (
    appointmentId: string,
    newDate: Date,
    newTime: string
  ) => {
    setPatientAppointments((prev) =>
      prev.map((appointment) =>
        appointment.id === appointmentId
          ? { ...appointment, date: newDate, time: newTime, status: 'confirmed', updatedAt: new Date() }
          : appointment
      )
    );
    await refreshPatientAppointments();
  };

  const { snapshot: healthSnapshot, loading: snapshotLoading } = usePatientHealthSnapshot(
    patient?.id,
    user?.id
  );
  const { canAccess: canViewMedicalVault } = usePatientMedicalVaultAccess(patient);

  useEffect(() => {
    if (!patient || viewingCached) {
      return;
    }
    let cancelled = false;
    void getPatientClinicalMetrics(patient, {
      daysBack: 30,
      appointments: patientAppointments,
      practiceId: practiceSession?.practice?.id,
      includeLabsAndSymptoms: true,
    })
      .then((m) => {
        if (!cancelled) setClinicalMetrics(m);
      })
      .catch(() => {
        if (!cancelled) setClinicalMetrics(null);
      });
    return () => {
      cancelled = true;
    };
  }, [patient, patientAppointments, practiceSession?.practice?.id, viewingCached]);

  // Persist a read-only offline snapshot after a successful online chart load.
  useEffect(() => {
    if (!user?.id || !patient || viewingCached || !online) return;
    if (appointmentsLoading) return;

    const now = Date.now();
    const pinned = Boolean(offlineSnapshot?.pinned);
    void getOfflinePatientStore()
      .putSnapshot({
        key: '',
        doctorId: user.id,
        practiceId: practiceId ?? null,
        patientId: patient.id,
        patient,
        appointments: patientAppointments,
        clinicalMetrics,
        syncedAt: now,
        revision: String(patient.updatedAt ? new Date(patient.updatedAt).getTime() : now),
        pinned,
        lastOpenedAt: now,
      })
      .then(async () => {
        const saved = await getOfflinePatientStore().getSnapshot(user.id, practiceId, patient.id);
        if (saved) setOfflineSnapshot(saved);
      })
      .catch((error) => {
        console.warn('[PatientProfile] Failed to cache patient for offline use', error);
      });
  }, [
    user?.id,
    patient,
    patientAppointments,
    clinicalMetrics,
    appointmentsLoading,
    viewingCached,
    online,
    practiceId,
    offlineSnapshot?.pinned,
  ]);

  const handleTogglePin = async () => {
    if (!user?.id || !patient) return;
    setPinBusy(true);
    try {
      const store = getOfflinePatientStore();
      const nextPinned = !offlineSnapshot?.pinned;
      let current = await store.getSnapshot(user.id, practiceId, patient.id);
      if (!current) {
        const now = Date.now();
        await store.putSnapshot({
          key: '',
          doctorId: user.id,
          practiceId: practiceId ?? null,
          patientId: patient.id,
          patient,
          appointments: patientAppointments,
          clinicalMetrics,
          syncedAt: now,
          revision: String(now),
          pinned: nextPinned,
          lastOpenedAt: now,
        });
      } else {
        await store.setPinned(user.id, practiceId, patient.id, nextPinned);
      }
      current = await store.getSnapshot(user.id, practiceId, patient.id);
      setOfflineSnapshot(current);
    } catch (error) {
      console.warn('[PatientProfile] Failed to update offline pin', error);
    } finally {
      setPinBusy(false);
    }
  };

  const appointmentStats = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const upcoming = patientAppointments.filter((apt) => {
      const date = convertTimestamp(apt.date) ?? new Date();
      const day = new Date(date);
      day.setHours(0, 0, 0, 0);
      return (
        day >= today &&
        (apt.status === 'confirmed' || apt.status === 'pending')
      );
    });

    const completed = patientAppointments.filter((apt) => apt.status === 'completed');

    const nextAppointment = [...upcoming].sort((a, b) => {
      const aDate = convertTimestamp(a.date)?.getTime() ?? 0;
      const bDate = convertTimestamp(b.date)?.getTime() ?? 0;
      return aDate - bDate;
    })[0];

    return {
      total: patientAppointments.length,
      upcoming: upcoming.length,
      completed: completed.length,
      nextAppointment,
    };
  }, [patientAppointments]);

  if (isLoading) {
    return <PatientProfileSkeleton />;
  }

  if (error || !patient) {
    return (
      <div className="px-3 py-4 sm:px-4 sm:py-6 bg-anixi-beige min-h-screen">
        <button
          onClick={() => navigate('/patients')}
          className="mb-4 px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-800 rounded-lg transition-colors"
        >
          ← Back
        </button>
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
          <h3 className="text-lg font-semibold text-red-900">Error</h3>
          <p className="text-red-700 mt-1">{error || 'Patient not found'}</p>
        </div>
      </div>
    );
  }

  const formattedName = formatName(patient.displayName);

  const openFollowUp = () => {
    if (!online || viewingCached) return;
    logActivity('open_follow_up_modal', 'Opened follow-up booking from patient profile.');
    setShowFollowUpModal(true);
  };

  return (
    <div className="min-h-screen bg-[#f5f7fa] px-4 py-6 sm:px-6 lg:px-8">
      <AppointmentContextBanner />

      <div className="mx-auto max-w-7xl">
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/patients')}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#e1e7ef] bg-white text-[#65758b] shadow-sm transition hover:border-[#c5cdd8] hover:text-[#0E2340]"
              aria-label="Back to patients"
            >
              <ArrowLeftIcon className="h-4 w-4" />
            </button>
            <div>
              <h1 className="text-[22px] font-bold tracking-tight text-[#0E2340]">Patient details</h1>
              <p className="mt-0.5 text-[13px] text-[#65758b]">
                Clinical overview, appointments, and care tools
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={pinBusy}
              onClick={() => void handleTogglePin()}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#e1e7ef] bg-white px-3.5 text-sm font-medium text-[#344256] shadow-sm transition hover:border-[#c5cdd8] hover:text-[#0E2340] disabled:opacity-60"
            >
              {offlineSnapshot?.pinned ? 'Remove offline keep' : 'Keep offline'}
            </button>
            <button
              type="button"
              onClick={() => navigate(`/patient-profile/${patient.id}/details`)}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#e1e7ef] bg-white px-3.5 text-sm font-medium text-[#344256] shadow-sm transition hover:border-[#c5cdd8] hover:text-[#0E2340]"
            >
              Full record
            </button>
          </div>
        </div>

        {offlineSnapshot ? (
          <OfflineChartBanner
            syncedAt={offlineSnapshot.syncedAt}
            pinned={Boolean(offlineSnapshot.pinned)}
            onTogglePin={() => void handleTogglePin()}
            pinBusy={pinBusy}
          />
        ) : null}

        <div className="mb-5 rounded-xl border border-[#e1e7ef] bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-anixi-green text-lg font-bold text-white">
                {(formattedName || patient.email || '?')
                  .split(' ')
                  .map((p) => p[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase()}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-bold text-[#0E2340]">{formattedName || 'Unnamed Patient'}</h2>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                    {patientAccountStatusLabel(patientAccountStatus(patient))}
                  </span>
                </div>
                <p className="mt-1 text-[13px] text-[#65758b]">
                  {[formatGender(patient.gender), patientContactLabel(patient.email)].filter(Boolean).join(' · ') || ' '}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4 rounded-lg bg-[#f8fafc] px-4 py-3 text-sm sm:grid-cols-3 lg:grid-cols-4">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-[#8FA0B6]">File no.</p>
                <p className="mt-0.5 font-medium text-[#0E2340]">{patient.fileNumber || '-'}</p>
              </div>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-[#8FA0B6]">ID / passport</p>
                <p className="mt-0.5 font-medium text-[#0E2340]">{patient.idNumber || '-'}</p>
              </div>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-[#8FA0B6]">Phone</p>
                <p className="mt-0.5 font-medium text-[#0E2340]">{patient.phoneNumber || '-'}</p>
              </div>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-[#8FA0B6]">Email</p>
                <p className="mt-0.5 truncate font-medium text-[#0E2340]">
                  {patientContactLabel(patient.email) || '-'}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-[#8FA0B6]">Address</p>
                <p className="mt-0.5 font-medium text-[#0E2340]">{patient.address || '-'}</p>
              </div>
            </div>
          </div>
        </div>

        {clinicalMetrics && (
          <div className="mb-6 rounded-xl border border-[#e1e7ef] bg-white p-5 shadow-sm sm:p-6">
            <h3 className="mb-3 text-sm font-semibold text-[#0E2340]">
              Clinical metrics (30d)
            </h3>
            <PatientClinicalMetricsPanel metrics={clinicalMetrics} />
          </div>
        )}

        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {(
            [
              {
                label: 'Blood group',
                value: patient.bloodGroup?.trim() || '-',
                accent: 'border-rose-100 bg-gradient-to-b from-rose-50/80 to-white',
              },
              {
                label: 'Weight',
                value: patient.weight?.trim()
                  ? /kg|lb/i.test(patient.weight)
                    ? patient.weight
                    : `${patient.weight} kg`
                  : '-',
                accent: 'border-sky-100 bg-gradient-to-b from-sky-50/80 to-white',
              },
              {
                label: 'Allergies',
                value: patient.allergies?.length ? patient.allergies.join(', ') : 'None',
                accent: 'border-[#e1e7ef] bg-white',
              },
              {
                label: 'Conditions',
                value: patient.chronicDiseases?.length
                  ? patient.chronicDiseases.join(', ')
                  : 'None',
                accent: 'border-[#e1e7ef] bg-white',
              },
              {
                label: 'Steps',
                value:
                  wearableSummary?.steps != null
                    ? wearableSummary.steps.toLocaleString()
                    : '-',
                accent: 'border-emerald-100 bg-gradient-to-b from-emerald-50/70 to-white',
              },
              {
                label: 'Avg HR',
                value:
                  wearableSummary?.averageHeartRate != null
                    ? `${wearableSummary.averageHeartRate} bpm`
                    : '-',
                accent: 'border-emerald-100 bg-gradient-to-b from-emerald-50/70 to-white',
              },
            ] as const
          ).map(({ label, value, accent }) => (
            <div
              key={label}
              className={`rounded-xl border px-4 py-3.5 shadow-sm ${accent}`}
            >
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8FA0B6]">
                {label}
              </p>
              <p className="mt-1.5 truncate text-base font-semibold text-[#0E2340]" title={value}>
                {value}
              </p>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          <div className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-6">
            <PatientProfileIdentityCard
              patient={patient}
              onViewAllDetails={() => navigate(`/patient-profile/${patient.id}/details`)}
              upcomingAppointments={appointmentStats.upcoming}
              healthSnapshot={healthSnapshot}
              snapshotLoading={snapshotLoading}
            />
          </div>

          <div className="space-y-6 lg:col-span-7 xl:col-span-8">
            <div className="overflow-hidden rounded-xl border border-[#e1e7ef] bg-white shadow-sm">
              <div className="flex flex-col gap-4 border-b border-[#e1e7ef] px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                <div>
                  <h3 className="flex items-center gap-2 text-[15px] font-semibold text-[#0E2340]">
                    <CalendarDaysIcon className="h-5 w-5 text-anixi-green" />
                    Appointment management
                  </h3>
                  <p className="mt-1 text-[13px] text-[#65758b]">
                    Schedule and review visits for {formattedName || 'this patient'}.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openFollowUp}
                  disabled={!online || viewingCached}
                  title={
                    !online || viewingCached
                      ? 'Booking requires an online connection'
                      : undefined
                  }
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-anixi-green px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#365c4f] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <PlusIcon className="h-4 w-4" />
                  New appointment
                </button>
              </div>

              <div className="space-y-4 p-4 sm:p-6">
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2.5 text-center">
                    <p className="text-lg font-bold text-sky-900">{appointmentStats.upcoming}</p>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-sky-700">
                      Upcoming
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#e1e7ef] bg-[#f8fafc] px-3 py-2.5 text-center">
                    <p className="text-lg font-bold text-[#0E2340]">{appointmentStats.completed}</p>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-[#65758b]">
                      Completed
                    </p>
                  </div>
                  <div className="rounded-lg border border-anixi-green/20 bg-[#eef4f1] px-3 py-2.5 text-center">
                    <p className="text-lg font-bold text-anixi-green">{appointmentStats.total}</p>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-anixi-green/80">
                      Total
                    </p>
                  </div>
                </div>

                {appointmentStats.nextAppointment && (
                  <button
                    type="button"
                    onClick={() => {
                      logActivity('open_appointment_details', 'Opened next appointment from patient profile.', {
                        selectedAppointmentId: appointmentStats.nextAppointment!.id,
                      });
                      setSelectedAppointment(appointmentStats.nextAppointment!);
                    }}
                    className="w-full rounded-[12px] border border-[#427160]/25 bg-gradient-to-r from-[#eef4f1] to-white p-4 text-left transition-shadow hover:shadow-md"
                  >
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#427160]">
                      Next appointment
                    </p>
                    <p className="mt-1 font-semibold text-[#344256]">
                      {(convertTimestamp(appointmentStats.nextAppointment.date) ?? new Date()).toLocaleDateString(
                        'en-US',
                        { weekday: 'long', month: 'long', day: 'numeric' }
                      )}{' '}
                      · {appointmentStats.nextAppointment.time}
                    </p>
                    <p className="mt-0.5 text-sm capitalize text-[#65758b]">
                      {appointmentStats.nextAppointment.type} · {appointmentStats.nextAppointment.status}
                    </p>
                  </button>
                )}

                {appointmentsError && (
                  <div className="rounded-[10px] border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                    {appointmentsError}
                  </div>
                )}

                <AppointmentList
                  appointments={patientAppointments}
                  pageSize={5}
                  onSelectAppointment={(appointment) => {
                    logActivity('open_appointment_details', 'Opened appointment details from patient profile.', {
                      selectedAppointmentId: appointment.id,
                      selectedAppointmentStatus: appointment.status,
                    });
                    setSelectedAppointment(appointment);
                  }}
                  isLoading={appointmentsLoading}
                />
              </div>
            </div>

            <PreventionChartCard
              patientId={patient.id}
              patientName={formattedName || patient.displayName}
              practiceId={practiceId}
              canRefer={canActClinically(practiceSession, user?.role)}
            />

            <PatientCareQuickLinks
              onMoodChecker={() => {
                logActivity('open_mood_checker', 'Opened mood checker from patient profile.');
                navigate(`/patient-profile/${patient.id}/mood-checker`);
              }}
              onAdherenceCalendar={() => {
                logActivity('open_adherence_calendar', 'Opened adherence calendar from patient profile.');
                navigate(`/patient-profile/${patient.id}/adherence-calendar`);
              }}
              onAdherenceLogs={() => {
                logActivity('open_adherence_logs', 'Opened adherence logs from patient profile.');
                navigate(`/patient-profile/${patient.id}/adherence-logs`);
              }}
              onVitalsHistory={() => {
                logActivity('open_vitals_history', 'Opened vitals history from patient profile.');
                navigate(`/patient-profile/${patient.id}/vitals-history`);
              }}
              onMedicalVault={
                canViewMedicalVault
                  ? () => {
                      logActivity(
                        'open_medical_vault',
                        'Opened patient medical record vault from profile.',
                      );
                      navigate(`/patient-profile/${patient.id}/medical-records`);
                    }
                  : undefined
              }
              onWearableData={() => {
                logActivity('open_wearable_data', 'Opened wearable data from patient profile.');
                navigate(`/patient-profile/${patient.id}/wearable`);
              }}
              onScheduleFollowUp={openFollowUp}
            />
          </div>
        </div>
      </div>

      {showFollowUpModal && (
        <CreateAppointmentModal
          isOpen={showFollowUpModal}
          onClose={() => setShowFollowUpModal(false)}
          onAppointmentCreated={async () => {
            setShowFollowUpModal(false);
            await refreshPatientAppointments();
          }}
          prefillPatientId={patient.id}
          prefillPatientName={patient.displayName}
          prefillPatientEmail={patient.email}
          prefillIsManual={false}
          consultTypeDefault="follow-up"
        />
      )}

      {selectedAppointment && (
        <AppointmentDetails
          appointment={selectedAppointment}
          onClose={() => setSelectedAppointment(null)}
          onStatusChange={handleAppointmentStatusChange}
          onReschedule={handleAppointmentReschedule}
        />
      )}
    </div>
  );
};

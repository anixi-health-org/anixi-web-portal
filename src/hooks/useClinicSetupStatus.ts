import { useCallback, useEffect, useState } from 'react';
import { getPracticeDashboardStats } from '../services/practiceDashboardService';
import {
  ensureDefaultClinicalHours,
  getBookableBlocks,
  listPracticeClinicians,
} from '../services/practiceSettingsService';
import type { SetupStep } from '../components/clinic/ClinicAdminSetupBanner';

export type ClinicSetupStatus = {
  loading: boolean;
  doctorCount: number;
  patientCount: number;
  pendingInvites: number;
  hasDoctorHours: boolean;
  appointmentCount: number;
  steps: SetupStep[];
  isReady: boolean;
  reload: () => Promise<void>;
};

export function useClinicSetupStatus(practiceId: string | undefined): ClinicSetupStatus {
  const [loading, setLoading] = useState(true);
  const [doctorCount, setDoctorCount] = useState(0);
  const [activeMembers, setActiveMembers] = useState(0);
  const [patientCount, setPatientCount] = useState(0);
  const [pendingInvites, setPendingInvites] = useState(0);
  const [hasDoctorHours, setHasDoctorHours] = useState(false);
  const [appointmentCount, setAppointmentCount] = useState(0);

  const reload = useCallback(async () => {
    if (!practiceId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      await ensureDefaultClinicalHours(practiceId).catch(() => undefined);
      const [stats, clinicians, blocks] = await Promise.all([
        getPracticeDashboardStats(practiceId),
        listPracticeClinicians(practiceId),
        getBookableBlocks(practiceId),
      ]);
      setDoctorCount(clinicians.length);
      setActiveMembers(stats.activeMembers ?? 0);
      setPatientCount(stats.rosterPatients ?? 0);
      setPendingInvites(stats.pendingInvites ?? 0);
      setAppointmentCount(stats.appointmentCount ?? 0);
      const clinicianIds = new Set(clinicians.map((c) => c.uid));
      setHasDoctorHours(
        blocks.some((b) => b.active !== false && clinicianIds.has(b.doctorId))
      );
    } catch (error) {
      console.warn('[useClinicSetupStatus] failed to load clinic setup', error);
    } finally {
      setLoading(false);
    }
  }, [practiceId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  /** Owner alone is not enough; match the Team page “Active members” card. */
  // Sending an invite completes this step; acceptance shows up in pending invites.
  const hasInvitedTeam = doctorCount > 0 || activeMembers >= 2 || pendingInvites > 0;
  const hasPatients = patientCount > 0;

  const steps: SetupStep[] = [
    {
      id: 'doctors',
      label: 'Invite your team',
      description: 'Doctors and staff receive an email to join the clinic workspace.',
      href: '/clinic/team',
      done: hasInvitedTeam,
    },
    {
      id: 'hours',
      label: 'Set doctor clinic hours',
      description:
        'Standard default is Mon–Fri 08:00–17:00 per clinician; customise under Clinic settings → Schedules.',
      href: '/clinic/settings?tab=schedules',
      done: hasDoctorHours,
    },
    {
      id: 'patients',
      label: 'Import your patient roster',
      description: 'Upload a CSV so patients get app access and login credentials.',
      href: '/clinic/patients',
      done: hasPatients,
    },
    {
      id: 'appointment',
      label: 'Book your first appointment',
      description: 'Schedule a patient visit on the clinic calendar.',
      href: '/clinic/schedule',
      done: appointmentCount > 0,
    },
  ];

  return {
    loading,
    doctorCount,
    patientCount,
    pendingInvites,
    hasDoctorHours,
    appointmentCount,
    steps,
    isReady: steps.every((s) => s.done),
    reload,
  };
}

import React, { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ClinicPanelHeader } from '../components/clinic/ClinicPanelHeader';
import { PageShell } from '../components/page-layout';
import { TabBar, TabPill } from '../components/ui/TabPill';
import { useIncomingSharingRequests } from '../hooks/useIncomingSharingRequests';
import { usePendingAppointmentsCount } from '../hooks/usePendingAppointments';
import { useAuth } from '../hooks/useAuth';
import { APPOINTMENTS_FOCUS_PENDING } from '../lib/pendingConfirmations';
import { PatientsTab } from './Patients';
import { AppointmentsTab } from './AppointmentsPage';

type MainTab = 'patients' | 'appointments';

export default function ClinicalWorkPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab: MainTab = searchParams.get('tab') === 'appointments' ? 'appointments' : 'patients';

  const { requests } = useIncomingSharingRequests(user?.id);
  const pendingRequests = requests.filter((r) => r.status === 'pending').length;
  const pendingAppointments = usePendingAppointmentsCount(user?.id);

  const setTab = useCallback(
    (next: MainTab) => {
      setSearchParams(
        (prev) => {
          const params = new URLSearchParams(prev);
          if (next === 'appointments') params.set('tab', 'appointments');
          else {
            params.delete('tab');
            params.delete('focus');
          }
          return params;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const appointmentsFocus = searchParams.get('focus') === APPOINTMENTS_FOCUS_PENDING;

  return (
    <PageShell>
      <div className="clinic-panel flex min-h-0 flex-col overflow-hidden">
        <ClinicPanelHeader
          eyebrow="Clinical work"
          title={tab === 'patients' ? 'Patients' : 'Appointments'}
        />
        <div className="flex shrink-0 justify-center border-b border-[var(--glass-edge)] px-4 py-3 sm:px-5">
          <TabBar className="w-full max-w-xl gap-2.5 p-1.5">
            <TabPill
              active={tab === 'patients'}
              onClick={() => setTab('patients')}
              className="min-w-[7.5rem] px-6 sm:min-w-[8.5rem] sm:px-8"
            >
              Patients
              {pendingRequests > 0 ? (
                <span className="ml-1.5 rounded-full bg-white/25 px-1.5 py-0.5 text-[11px] tabular-nums">
                  {pendingRequests}
                </span>
              ) : null}
            </TabPill>
            <TabPill
              active={tab === 'appointments'}
              onClick={() => setTab('appointments')}
              className="min-w-[7.5rem] px-6 sm:min-w-[8.5rem] sm:px-8"
            >
              Appointments
              {pendingAppointments > 0 ? (
                <span className="ml-1.5 rounded-full bg-white/25 px-1.5 py-0.5 text-[11px] tabular-nums">
                  {pendingAppointments}
                </span>
              ) : null}
            </TabPill>
          </TabBar>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
          {tab === 'patients' ? (
            <PatientsTab />
          ) : (
            <AppointmentsTab focusPending={appointmentsFocus} />
          )}
        </div>
      </div>
    </PageShell>
  );
}

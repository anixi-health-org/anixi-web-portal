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
    <PageShell className="flex h-full min-h-0 flex-1 flex-col !pb-4">
      <div className="clinic-panel flex min-h-0 flex-1 flex-col overflow-hidden">
        <ClinicPanelHeader
          compact
          eyebrow="Clinical work"
          title={tab === 'patients' ? 'Patients' : 'Appointments'}
        />
        <div className="flex shrink-0 justify-center border-b border-[var(--glass-edge)] px-4 py-2 sm:px-5">
          <TabBar className="w-full max-w-md gap-1 p-1">
            <TabPill
              active={tab === 'patients'}
              onClick={() => setTab('patients')}
              className="!min-h-8 !min-w-[6.5rem] !px-3 !py-1 !text-xs sm:!px-4"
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
              className="!min-h-8 !min-w-[6.5rem] !px-3 !py-1 !text-xs sm:!px-4"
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
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden p-3 sm:p-4">
          {tab === 'patients' ? (
            <PatientsTab />
          ) : (
            <div className="min-h-0 flex-1 overflow-y-auto">
              <AppointmentsTab focusPending={appointmentsFocus} />
            </div>
          )}
        </div>
      </div>
    </PageShell>
  );
}

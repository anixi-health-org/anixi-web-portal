import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { PageShell } from '../../components/page-layout';
import { ClinicAppointmentSheet } from '../../components/clinic/ClinicAppointmentSheet';
import { RoomDetailView } from '../../components/clinic/RoomDetailView';
import { useAuth } from '../../hooks/AuthContext';
import { usePermissions } from '../../hooks/usePermissions';
import { appointmentOnDate } from '../../components/calendar/calendarDateUtils';
import { getPracticeWideAppointments } from '../../services/appointmentService';
import { practiceDateKey } from '../../lib/roomBoard';
import { allPracticeRooms } from '../../services/roomService';
import type { Appointment } from '../../types';

export const ClinicRoomDetailPage: React.FC = () => {
  const { roomId } = useParams<{ roomId: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { practiceSession, refreshPracticeSession } = useAuth();
  const { can } = usePermissions();
  const practice = practiceSession?.practice;
  const canManage = can('editBookingPolicies') || can('manageAppointments');

  const clinicTodayKey = useMemo(() => practiceDateKey(practice), [practice]);

  const selectedDateKey = searchParams.get('date') || clinicTodayKey;
  const isLiveDay = selectedDateKey === clinicTodayKey;

  const setSelectedDateKey = (dateKey: string) => {
    const next = new URLSearchParams(searchParams);
    if (dateKey === clinicTodayKey) {
      next.delete('date');
    } else {
      next.set('date', dateKey);
    }
    setSearchParams(next, { replace: true });
  };

  const room = useMemo(
    () => allPracticeRooms(practice).find((r) => r.id === roomId),
    [practice, roomId],
  );

  const [loading, setLoading] = useState(true);
  const [dayAppointments, setDayAppointments] = useState<Appointment[]>([]);
  const [selectedAppointment, setSelectedAppointment] = useState<Appointment | null>(null);

  const load = useCallback(async () => {
    if (!practice?.id) return;
    setLoading(true);
    try {
      const rows = await getPracticeWideAppointments(practice.id, {
        fromDate: selectedDateKey,
        toDate: selectedDateKey,
      });
      setDayAppointments(rows.filter((apt) => appointmentOnDate(apt, selectedDateKey)));
    } finally {
      setLoading(false);
    }
  }, [practice?.id, selectedDateKey]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!practice?.id) return;
    const timer = window.setInterval(() => void load(), isLiveDay ? 60_000 : 120_000);
    return () => window.clearInterval(timer);
  }, [isLiveDay, load, practice?.id]);

  useEffect(() => {
    const onFocus = () => void load();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [load]);

  if (!practice) {
    return null;
  }

  if (!roomId || !room) {
    return <Navigate to="/clinic/rooms" replace />;
  }

  return (
    <PageShell maxWidth="full" className="py-6 sm:py-8">
      <RoomDetailView
        practice={practice}
        room={room}
        selectedDateKey={selectedDateKey}
        clinicTodayKey={clinicTodayKey}
        dayAppointments={dayAppointments}
        loading={loading}
        canManage={canManage}
        onSelectedDateChange={setSelectedDateKey}
        onOpenAppointment={setSelectedAppointment}
        onEditRoom={() => navigate(`/clinic/rooms?edit=${encodeURIComponent(room.id)}`)}
      />

      {selectedAppointment ? (
        <ClinicAppointmentSheet
          appointment={selectedAppointment}
          onClose={() => setSelectedAppointment(null)}
          onChanged={() => {
            setSelectedAppointment(null);
            void load();
            void refreshPracticeSession();
          }}
        />
      ) : null}
    </PageShell>
  );
};

export default ClinicRoomDetailPage;

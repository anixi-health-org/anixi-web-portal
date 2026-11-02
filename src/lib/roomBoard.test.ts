import type { Appointment } from '../types';
import {
  appointmentsTimeOverlap,
  buildRoomBoard,
  findRoomTimeConflict,
} from './roomBoard';

function apt(partial: Partial<Appointment> & Pick<Appointment, 'id'>): Appointment {
  return {
    doctorId: 'd1',
    patientId: 'p1',
    patientName: 'Test Patient',
    date: new Date('2026-11-04T08:00:00'),
    time: '8:00 AM',
    status: 'confirmed',
    ...partial,
  } as Appointment;
}

describe('roomBoard', () => {
  it('detects overlapping visits in the same room', () => {
    const a = apt({ id: 'a', roomId: 'r1', time: '8:00 AM', durationMinutes: 30 });
    const b = apt({ id: 'b', roomId: 'r1', time: '8:15 AM', durationMinutes: 30 });
    expect(appointmentsTimeOverlap(a, b)).toBe(true);
    expect(findRoomTimeConflict([a, b], 'r1', a)).toBe(b);
  });

  it('marks room in use when patient is checked in', () => {
    const room = {
      id: 'r1',
      name: 'Consult 1',
      type: 'consult' as const,
      active: true,
    };
    const visit = apt({
      id: 'v1',
      roomId: 'r1',
      arrivalStatus: 'checked_in',
      time: '8:00 AM',
    });
    const board = buildRoomBoard([room], [visit], new Date('2026-11-04T08:05:00'));
    expect(board[0].status).toBe('in_use');
    expect(board[0].current?.id).toBe('v1');
  });
});

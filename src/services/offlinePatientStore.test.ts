import type { Patient } from '../types';
import {
  createMemoryOfflinePatientBackend,
  createOfflinePatientStore,
  type OfflinePatientSnapshot,
} from './offlinePatientStore';

const doctorId = 'doc-1';
const practiceId = 'prac-1';

function makePatient(id: string, name: string): Patient {
  return {
    id,
    email: `${id}@example.com`,
    displayName: name,
    role: 'patient',
    createdAt: new Date('2024-01-01'),
    updatedAt: new Date('2024-01-01'),
  } as Patient;
}

function makeSnapshot(
  patientId: string,
  overrides: Partial<OfflinePatientSnapshot> = {},
): OfflinePatientSnapshot {
  return {
    key: `${doctorId}::${practiceId}::${patientId}`,
    doctorId,
    practiceId,
    patientId,
    patient: makePatient(patientId, `Patient ${patientId}`),
    appointments: [],
    clinicalMetrics: null,
    syncedAt: 1_700_000_000_000,
    revision: '1',
    pinned: false,
    lastOpenedAt: 1_700_000_000_000,
    ...overrides,
  };
}

describe('offlinePatientStore', () => {
  it('saves and loads a patient snapshot for the doctor scope', async () => {
    const store = createOfflinePatientStore(createMemoryOfflinePatientBackend());
    await store.putSnapshot(makeSnapshot('p1'));
    const loaded = await store.getSnapshot(doctorId, practiceId, 'p1');
    expect(loaded?.patient.displayName).toBe('Patient p1');
    expect(loaded?.syncedAt).toBe(1_700_000_000_000);
  });

  it('does not return another doctor\'s snapshot', async () => {
    const store = createOfflinePatientStore(createMemoryOfflinePatientBackend());
    await store.putSnapshot(makeSnapshot('p1'));
    const loaded = await store.getSnapshot('other-doc', practiceId, 'p1');
    expect(loaded).toBeNull();
  });

  it('pins and unpins without losing the chart payload', async () => {
    const store = createOfflinePatientStore(createMemoryOfflinePatientBackend());
    await store.putSnapshot(makeSnapshot('p1'));
    await store.setPinned(doctorId, practiceId, 'p1', true);
    expect((await store.getSnapshot(doctorId, practiceId, 'p1'))?.pinned).toBe(true);
    await store.setPinned(doctorId, practiceId, 'p1', false);
    expect((await store.getSnapshot(doctorId, practiceId, 'p1'))?.pinned).toBe(false);
    expect((await store.getSnapshot(doctorId, practiceId, 'p1'))?.patient.displayName).toBe(
      'Patient p1',
    );
  });

  it('purges all snapshots for a doctor scope on logout', async () => {
    const store = createOfflinePatientStore(createMemoryOfflinePatientBackend());
    await store.putSnapshot(makeSnapshot('p1'));
    await store.putSnapshot(makeSnapshot('p2', { patientId: 'p2', key: `${doctorId}::${practiceId}::p2` }));
    await store.putSnapshot(
      makeSnapshot('p3', {
        doctorId: 'doc-2',
        key: 'doc-2::prac-1::p3',
        patientId: 'p3',
      }),
    );
    await store.purgeDoctorScope(doctorId, practiceId);
    expect(await store.getSnapshot(doctorId, practiceId, 'p1')).toBeNull();
    expect(await store.getSnapshot(doctorId, practiceId, 'p2')).toBeNull();
    expect(await store.getSnapshot('doc-2', practiceId, 'p3')).not.toBeNull();
  });

  it('removes a single patient when access is revoked', async () => {
    const store = createOfflinePatientStore(createMemoryOfflinePatientBackend());
    await store.putSnapshot(makeSnapshot('p1'));
    await store.removeSnapshot(doctorId, practiceId, 'p1');
    expect(await store.getSnapshot(doctorId, practiceId, 'p1')).toBeNull();
  });

  it('lists pinned and recent patients for the doctor', async () => {
    const store = createOfflinePatientStore(createMemoryOfflinePatientBackend());
    await store.putSnapshot(makeSnapshot('p1', { lastOpenedAt: 100, pinned: true }));
    await store.putSnapshot(
      makeSnapshot('p2', {
        patientId: 'p2',
        key: `${doctorId}::${practiceId}::p2`,
        lastOpenedAt: 200,
        pinned: false,
      }),
    );
    const list = await store.listSnapshots(doctorId, practiceId);
    expect(list.map((s) => s.patientId)).toEqual(['p2', 'p1']);
  });
});

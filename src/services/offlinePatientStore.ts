import type { Appointment, Patient } from '../types';
import type { PatientClinicalMetrics } from './clinicalMetricsService';
import {
  OFFLINE_PATIENT_HARD_CAP,
  OFFLINE_PATIENT_RECENT_LIMIT,
  buildOfflinePatientKey,
  buildOfflineScopeKey,
  nextOfflineEntriesAfterTouch,
} from '../lib/offlinePatientCachePolicy';

const DB_NAME = 'anixi-offline-patient-v1';
const STORE_NAME = 'patientSnapshots';
const DB_VERSION = 1;

export type OfflinePatientSnapshot = {
  key: string;
  doctorId: string;
  practiceId: string | null;
  patientId: string;
  patient: Patient;
  appointments: Appointment[];
  clinicalMetrics: PatientClinicalMetrics | null;
  syncedAt: number;
  revision: string;
  pinned: boolean;
  lastOpenedAt: number;
};

export type OfflinePatientBackend = {
  get(key: string): Promise<OfflinePatientSnapshot | undefined>;
  put(snapshot: OfflinePatientSnapshot): Promise<void>;
  delete(key: string): Promise<void>;
  getAll(): Promise<OfflinePatientSnapshot[]>;
};

export type OfflinePatientStore = {
  putSnapshot: (snapshot: OfflinePatientSnapshot) => Promise<void>;
  getSnapshot: (
    doctorId: string,
    practiceId: string | null | undefined,
    patientId: string,
  ) => Promise<OfflinePatientSnapshot | null>;
  setPinned: (
    doctorId: string,
    practiceId: string | null | undefined,
    patientId: string,
    pinned: boolean,
  ) => Promise<void>;
  removeSnapshot: (
    doctorId: string,
    practiceId: string | null | undefined,
    patientId: string,
  ) => Promise<void>;
  purgeDoctorScope: (doctorId: string, practiceId: string | null | undefined) => Promise<void>;
  listSnapshots: (
    doctorId: string,
    practiceId: string | null | undefined,
  ) => Promise<OfflinePatientSnapshot[]>;
};

export function createMemoryOfflinePatientBackend(): OfflinePatientBackend {
  const map = new Map<string, OfflinePatientSnapshot>();
  return {
    async get(key) {
      return map.get(key);
    },
    async put(snapshot) {
      map.set(snapshot.key, snapshot);
    },
    async delete(key) {
      map.delete(key);
    },
    async getAll() {
      return Array.from(map.values());
    },
  };
}

function openIndexedDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'key' });
        store.createIndex('scope', ['doctorId', 'practiceId'], { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open offline cache'));
  });
}

export function createIndexedDbOfflinePatientBackend(): OfflinePatientBackend {
  const runRequest = <T,>(
    mode: IDBTransactionMode,
    execute: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> =>
    openIndexedDb().then(
      (db) =>
        new Promise<T>((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, mode);
          const request = execute(tx.objectStore(STORE_NAME));
          request.onsuccess = () => resolve(request.result);
          request.onerror = () =>
            reject(request.error ?? new Error('Offline cache request failed'));
          tx.onabort = () => reject(tx.error ?? new Error('Offline cache transaction aborted'));
          tx.oncomplete = () => db.close();
        }),
    );

  return {
    get(key) {
      return runRequest('readonly', (store) => store.get(key));
    },
    async put(snapshot) {
      await runRequest('readwrite', (store) => store.put(snapshot));
    },
    async delete(key) {
      await runRequest('readwrite', (store) => store.delete(key));
    },
    getAll() {
      return runRequest('readonly', (store) => store.getAll());
    },
  };
}

function scopePracticeId(practiceId: string | null | undefined): string | null {
  const trimmed = practiceId?.trim();
  return trimmed ? trimmed : null;
}

export function createOfflinePatientStore(backend: OfflinePatientBackend): OfflinePatientStore {
  const matchesScope = (
    snapshot: OfflinePatientSnapshot,
    doctorId: string,
    practiceId: string | null | undefined,
  ) =>
    snapshot.doctorId === doctorId &&
    (snapshot.practiceId || null) === scopePracticeId(practiceId);

  return {
    async putSnapshot(snapshot) {
      const practiceId = scopePracticeId(snapshot.practiceId);
      const key = buildOfflinePatientKey(snapshot.doctorId, practiceId, snapshot.patientId);
      const existing = await backend.getAll();
      const scoped = existing.filter((row) => matchesScope(row, snapshot.doctorId, practiceId));
      const index = nextOfflineEntriesAfterTouch(
        scoped.map((row) => ({
          patientId: row.patientId,
          pinned: row.pinned,
          lastOpenedAt: row.lastOpenedAt,
        })),
        {
          patientId: snapshot.patientId,
          pinned: snapshot.pinned,
          lastOpenedAt: snapshot.lastOpenedAt,
        },
        {
          recentLimit: OFFLINE_PATIENT_RECENT_LIMIT,
          hardCap: OFFLINE_PATIENT_HARD_CAP,
          now: snapshot.lastOpenedAt,
        },
      );
      const keepIds = new Set(index.map((e) => e.patientId));
      for (const row of scoped) {
        if (!keepIds.has(row.patientId)) {
          await backend.delete(row.key);
        }
      }
      const pinFromIndex = index.find((e) => e.patientId === snapshot.patientId)?.pinned ?? false;
      await backend.put({
        ...snapshot,
        key,
        practiceId,
        pinned: snapshot.pinned || pinFromIndex,
      });
    },

    async getSnapshot(doctorId, practiceId, patientId) {
      const key = buildOfflinePatientKey(doctorId, practiceId, patientId);
      const row = await backend.get(key);
      if (!row || !matchesScope(row, doctorId, practiceId)) return null;
      return row;
    },

    async setPinned(doctorId, practiceId, patientId, pinned) {
      const existing = await this.getSnapshot(doctorId, practiceId, patientId);
      if (!existing) return;
      await backend.put({ ...existing, pinned });
    },

    async removeSnapshot(doctorId, practiceId, patientId) {
      const key = buildOfflinePatientKey(doctorId, practiceId, patientId);
      await backend.delete(key);
    },

    async purgeDoctorScope(doctorId, practiceId) {
      const prefix = buildOfflineScopeKey(doctorId, practiceId);
      const all = await backend.getAll();
      await Promise.all(
        all
          .filter((row) => row.key.startsWith(`${prefix}::`) || matchesScope(row, doctorId, practiceId))
          .map((row) => backend.delete(row.key)),
      );
    },

    async listSnapshots(doctorId, practiceId) {
      const all = await backend.getAll();
      return all
        .filter((row) => matchesScope(row, doctorId, practiceId))
        .sort((a, b) => b.lastOpenedAt - a.lastOpenedAt);
    },
  };
}

let defaultStore: OfflinePatientStore | null = null;

export function getOfflinePatientStore(): OfflinePatientStore {
  if (!defaultStore) {
    const backend =
      typeof indexedDB !== 'undefined'
        ? createIndexedDbOfflinePatientBackend()
        : createMemoryOfflinePatientBackend();
    defaultStore = createOfflinePatientStore(backend);
  }
  return defaultStore;
}

/** Test helper — reset singleton between suites if needed. */
export function __resetOfflinePatientStoreForTests(store?: OfflinePatientStore): void {
  defaultStore = store ?? null;
}

export function formatOfflineSyncedLabel(syncedAt: number, now: number = Date.now()): string {
  const delta = Math.max(0, now - syncedAt);
  const minutes = Math.floor(delta / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

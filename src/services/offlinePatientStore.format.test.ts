import { formatOfflineSyncedLabel } from './offlinePatientStore';

describe('formatOfflineSyncedLabel', () => {
  const now = 1_700_000_000_000;

  it('formats recent sync times', () => {
    expect(formatOfflineSyncedLabel(now - 30_000, now)).toBe('just now');
    expect(formatOfflineSyncedLabel(now - 5 * 60_000, now)).toBe('5m ago');
    expect(formatOfflineSyncedLabel(now - 2 * 60 * 60_000, now)).toBe('2h ago');
    expect(formatOfflineSyncedLabel(now - 3 * 24 * 60 * 60_000, now)).toBe('3d ago');
  });
});

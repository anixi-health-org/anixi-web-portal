import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as api from '../services/djangoApiService';
import { HANDOFF_POLL_MS, sortHandoffs, useAyahHandoffs } from './useAyahHandoffs';

jest.mock('./useAuth', () => ({ useAuth: () => ({ user: { id: 'doc-1' } }) }));
jest.mock('../services/djangoApiService', () => ({
  djangoListPracticeHandoffs: jest.fn(),
  djangoResolvePracticeHandoff: jest.fn(),
}));

const mocked = api as jest.Mocked<typeof api>;

function handoff(overrides: Partial<api.PracticeHandoff> = {}): api.PracticeHandoff {
  return {
    handoffId: 'h1',
    status: 'open',
    urgency: 'routine',
    routedTo: 'practice',
    createdAt: '2026-12-04T10:00:00+02:00',
    patientId: 'p1',
    patientName: 'Thandi M',
    summary: 'Asked for a person.',
    source: 'patient_request',
    channel: 'app',
    acknowledgedAt: null,
    ...overrides,
  };
}

describe('sortHandoffs', () => {
  it('puts emergencies first, then urgent, newest first in each group', () => {
    const rows = [
      handoff({ handoffId: 'a', urgency: 'routine', createdAt: '2026-12-04T09:00:00Z' }),
      handoff({ handoffId: 'b', urgency: 'emergency', createdAt: '2026-12-04T08:00:00Z' }),
      handoff({ handoffId: 'c', urgency: 'urgent', createdAt: '2026-12-04T07:00:00Z' }),
      handoff({ handoffId: 'd', urgency: 'emergency', createdAt: '2026-12-04T09:30:00Z' }),
    ];
    expect(sortHandoffs(rows).map((r) => r.handoffId)).toEqual(['d', 'b', 'c', 'a']);
    expect(rows[0].handoffId).toBe('a');
  });
});

describe('useAyahHandoffs', () => {
  let client: QueryClient;
  const wrap = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );

  beforeEach(() => {
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    mocked.djangoListPracticeHandoffs.mockReset();
  });

  it('polls every 30 seconds while signed in and pauses while the tab is hidden', async () => {
    mocked.djangoListPracticeHandoffs.mockResolvedValue([]);
    renderHook(() => useAyahHandoffs(), { wrapper: wrap });
    await waitFor(() => expect(mocked.djangoListPracticeHandoffs).toHaveBeenCalledTimes(1));
    const query = client.getQueryCache().find({ queryKey: ['ayah-handoffs', 'doc-1'] });
    const options = query?.observers[0]?.options;
    expect(options?.refetchInterval).toBe(HANDOFF_POLL_MS);
    expect(HANDOFF_POLL_MS).toBe(30_000);
    expect(options?.refetchIntervalInBackground).toBe(false);
    expect(options?.refetchOnWindowFocus).toBe(true);
  });

  it('picks up a new emergency on the next check and shares it with every reader', async () => {
    mocked.djangoListPracticeHandoffs
      .mockResolvedValueOnce([])
      .mockResolvedValue([handoff({ handoffId: 'e1', urgency: 'emergency' })]);
    const bell = renderHook(() => useAyahHandoffs(), { wrapper: wrap });
    const badge = renderHook(() => useAyahHandoffs(), { wrapper: wrap });
    await waitFor(() => expect(bell.result.current.loading).toBe(false));
    expect(bell.result.current.emergencyCount).toBe(0);

    await act(async () => {
      await bell.result.current.refresh();
    });
    await waitFor(() => expect(badge.result.current.emergencyCount).toBe(1));
    expect(bell.result.current.openCount).toBe(1);
  });

  it('updates the shared list when a request is acknowledged or closed', async () => {
    mocked.djangoListPracticeHandoffs.mockResolvedValue([
      handoff({ handoffId: 'a' }),
      handoff({ handoffId: 'b', urgency: 'emergency' }),
    ]);
    const { result } = renderHook(() => useAyahHandoffs(), { wrapper: wrap });
    await waitFor(() => expect(result.current.handoffs).toHaveLength(2));

    mocked.djangoResolvePracticeHandoff.mockResolvedValueOnce(handoff({ handoffId: 'b', urgency: 'emergency', status: 'acknowledged' }));
    await act(async () => {
      await result.current.resolve('b', 'acknowledge');
    });
    await waitFor(() => expect(result.current.emergencyCount).toBe(0));
    expect(result.current.openCount).toBe(1);

    mocked.djangoResolvePracticeHandoff.mockResolvedValueOnce(handoff({ handoffId: 'a', status: 'closed' }));
    await act(async () => {
      await result.current.resolve('a', 'close');
    });
    await waitFor(() => expect(result.current.handoffs.map((h) => h.handoffId)).toEqual(['b']));
  });

  it('does nothing when disabled', async () => {
    const { result } = renderHook(() => useAyahHandoffs(false), { wrapper: wrap });
    await act(async () => {
      await Promise.resolve();
    });
    expect(mocked.djangoListPracticeHandoffs).not.toHaveBeenCalled();
    expect(result.current.handoffs).toEqual([]);
  });
});

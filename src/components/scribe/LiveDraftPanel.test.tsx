import '@testing-library/jest-dom';
import React from 'react';
import { act, render, screen } from '@testing-library/react';
import { scribeApi } from '../../services/scribeService';
import { LiveDraftPanel } from './LiveDraftPanel';
import { LIVE_DRAFT_POLL_MS } from '../../hooks/useLiveDraft';

jest.mock('../../services/scribeService', () => ({ scribeApi: { liveDraft: jest.fn() } }));
const liveDraft = scribeApi.liveDraft as jest.Mock;

describe('LiveDraftPanel', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    liveDraft.mockReset();
  });
  afterEach(() => jest.useRealTimers());

  it('shows the draft while consent stands', async () => {
    liveDraft.mockResolvedValue({ keyPoints: ['Headache for 3 days'], stillToAsk: [], planSoFar: [], lines: 6, updated: true });
    render(<LiveDraftPanel sessionId="s1" active />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByText('Headache for 3 days')).toBeInTheDocument();
  });

  it('stops polling and says so when the patient withdraws', async () => {
    liveDraft.mockResolvedValue({ keyPoints: [], stillToAsk: [], planSoFar: [], lines: 0, updated: false, consentWithdrawn: true });
    render(<LiveDraftPanel sessionId="s1" active />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByRole('status')).toHaveTextContent("The patient stopped Ayah's notes");
    await act(async () => {
      jest.advanceTimersByTime(LIVE_DRAFT_POLL_MS * 2);
    });
    expect(liveDraft).toHaveBeenCalledTimes(1);
  });

  it('skips a tick while the tab is hidden', async () => {
    liveDraft.mockResolvedValue({ keyPoints: [], stillToAsk: [], planSoFar: [], lines: 0, updated: false });
    render(<LiveDraftPanel sessionId="s1" active />);
    await act(async () => {
      await Promise.resolve();
    });
    const spy = jest.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    await act(async () => {
      jest.advanceTimersByTime(LIVE_DRAFT_POLL_MS);
    });
    expect(liveDraft).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });
});

import '@testing-library/jest-dom';
import React from 'react';
import { act, render, screen } from '@testing-library/react';
import { scribeApi, type LiveDraft } from '../../services/scribeService';
import { AyahListenerPanel } from './AyahListenerPanel';
import { LIVE_DRAFT_POLL_MS } from '../../hooks/useLiveDraft';

const mockParticipants: { kind?: number; identity: string }[] = [];
const mockRoom = { on: jest.fn(), off: jest.fn() };
jest.mock(
  '@livekit/components-react',
  () => ({ useRoomContext: () => mockRoom, useRemoteParticipants: () => mockParticipants }),
  { virtual: true },
);
jest.mock('livekit-client', () => ({ RoomEvent: { DataReceived: 'dataReceived' } }), { virtual: true });
jest.mock('../../services/scribeService', () => ({ scribeApi: { liveDraft: jest.fn() } }));

const liveDraft = scribeApi.liveDraft as jest.Mock;
const draft = (overrides: Partial<LiveDraft> = {}): LiveDraft => ({
  keyPoints: [],
  stillToAsk: [],
  planSoFar: [],
  lines: 0,
  updated: false,
  ...overrides,
});

beforeAll(() => {
  Element.prototype.scrollIntoView = jest.fn();
});

describe('AyahListenerPanel', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    liveDraft.mockReset();
    mockParticipants.length = 0;
    mockRoom.on.mockReset();
    mockRoom.off.mockReset();
  });
  afterEach(() => jest.useRealTimers());

  it('shows Ayah taking notes once the ayah- listener is in the room', async () => {
    liveDraft.mockResolvedValue(draft());
    mockParticipants.push({ kind: 0, identity: 'ayah-3f2c9a10' });
    render(<AyahListenerPanel sessionId="s1" />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByRole('heading')).toHaveTextContent('Ayah is taking notes');
  });

  it('says the patient stopped the notes instead of "Ayah is joining", and stops polling', async () => {
    liveDraft.mockResolvedValue(draft({ consentWithdrawn: true }));
    const onWithdrawn = jest.fn();
    render(<AyahListenerPanel sessionId="s1" onConsentWithdrawn={onWithdrawn} />);
    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.getByRole('heading')).toHaveTextContent("The patient stopped Ayah's notes");
    expect(screen.queryByText('Ayah is joining')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('no longer listening');
    expect(onWithdrawn).toHaveBeenCalledTimes(1);
    expect(liveDraft).toHaveBeenCalledTimes(1);

    await act(async () => {
      jest.advanceTimersByTime(LIVE_DRAFT_POLL_MS * 3);
    });
    expect(liveDraft).toHaveBeenCalledTimes(1);
  });

  it('keeps polling while consent stands', async () => {
    liveDraft.mockResolvedValue(draft());
    render(<AyahListenerPanel sessionId="s1" />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByRole('heading')).toHaveTextContent('Ayah is joining');
    await act(async () => {
      jest.advanceTimersByTime(LIVE_DRAFT_POLL_MS);
    });
    expect(liveDraft).toHaveBeenCalledTimes(2);
  });
});

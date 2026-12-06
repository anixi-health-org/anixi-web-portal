import '@testing-library/jest-dom';
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AyahDraftReview } from './AyahDraftReview';
import type { DoctorAgentDraft } from '../../services/askAnixiService';

const draft: DoctorAgentDraft = {
  id: 'd1',
  type: 'bp_review',
  status: 'pending',
  preview: 'Please book a visit next week.',
  payload: { copy: { title: 'Blood pressure above target: Test Patient', action: 'Approve & send' } },
  editable: true,
};

describe('AyahDraftReview', () => {
  it('sends the clinician wording when they edit before approving', async () => {
    const onResolve = jest.fn().mockResolvedValue(undefined);
    render(<AyahDraftReview drafts={[draft]} onResolve={onResolve} />);
    fireEvent.click(screen.getByText('Edit'));
    fireEvent.change(screen.getByLabelText("Edit Ayah's draft"), { target: { value: 'Come in on Thursday.' } });
    fireEvent.click(screen.getByText('Approve & send'));
    await waitFor(() => expect(onResolve).toHaveBeenCalledWith(draft, 'approved', { content: 'Come in on Thursday.' }));
  });

  it('asks why, optionally, before discarding', async () => {
    const onResolve = jest.fn().mockResolvedValue(undefined);
    render(<AyahDraftReview drafts={[draft]} onResolve={onResolve} />);
    fireEvent.click(screen.getByText('Discard'));
    fireEvent.change(screen.getByLabelText('Reason for discarding'), { target: { value: 'Already seen today' } });
    fireEvent.click(screen.getByText('Discard draft'));
    await waitFor(() => expect(onResolve).toHaveBeenCalledWith(draft, 'rejected', { reason: 'Already seen today' }));
  });

  it('action drafts cannot be edited', () => {
    render(<AyahDraftReview drafts={[{ ...draft, editable: false }]} onResolve={jest.fn()} />);
    expect(screen.queryByText('Edit')).not.toBeInTheDocument();
  });
});

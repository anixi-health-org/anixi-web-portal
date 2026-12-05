import { CheckCircleIcon, ExclamationTriangleIcon } from '@heroicons/react/24/outline';
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  scribeApi,
  type ScribeActionKind,
  type ScribeActionResult,
  type ScribeSession,
  type StructuredNote,
} from '../../services/scribeService';
import { CreateAppointmentModal } from '../appointments/CreateAppointmentModal';
import { SourceButton } from './WhatWasSaid';

type Props = {
  session: ScribeSession;
  structured: StructuredNote;
  onOpenSources: (sources: string[]) => void;
  onChanged: () => void;
};

function Row({
  title,
  done,
  children,
  action,
}: {
  title: string;
  done?: string | null;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <section className="border-b border-[#e1e7ef] py-3 last:border-b-0">
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-sm font-semibold text-[#344256]">{title}</h3>
        {done ? (
          <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#427160]">
            <CheckCircleIcon className="h-4 w-4" /> {done}
          </span>
        ) : (
          action
        )}
      </div>
      <div className="mt-1.5 text-sm text-[#344256]">{children}</div>
    </section>
  );
}

/**
 * Everything to act on after the visit, from Ayah's note. Nothing happens until the doctor approves
 * each one: a draft prescription to review and issue, tests, record updates, tasks, the next visit
 * and the summary for the patient.
 */
export function AfterVisitTray({ session, structured, onOpenSources, onChanged }: Props) {
  const navigate = useNavigate();
  const actions = session.note?.actions ?? {};
  const [busy, setBusy] = useState<ScribeActionKind | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [booking, setBooking] = useState<ScribeActionResult['booking'] | null>(null);
  const [summaryText, setSummaryText] = useState(structured.patientSummary.text);
  const locked = !session.patientId;

  const approve = async (kind: ScribeActionKind, body: Record<string, unknown> = {}) => {
    setBusy(kind);
    setError(null);
    try {
      const result = await scribeApi.action(session.id, kind, body);
      if (kind === 'follow_up' && result.booking) setBooking(result.booking);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That did not go through.');
    } finally {
      setBusy(null);
    }
  };

  const button = (kind: ScribeActionKind, label: string, body?: Record<string, unknown>) => (
    <button
      type="button"
      disabled={busy !== null || locked}
      title={locked ? 'Link the patient first' : undefined}
      onClick={() => void approve(kind, body)}
      className="shrink-0 rounded-lg bg-[#425950] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#344256] disabled:opacity-50"
    >
      {busy === kind ? 'Working...' : label}
    </button>
  );

  const prescribed = structured.prescription.filter((item) => item.change !== 'stop');
  const stopped = structured.prescription.filter((item) => item.change === 'stop');
  const rx = actions.prescription;

  return (
    <div>
      <h2 className="text-base font-semibold text-[#344256]">After this visit</h2>
      <p className="text-xs text-[#65758b]">Ayah drafted these from the consultation. Nothing is sent or saved until you approve it.</p>
      {error ? <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null}

      {structured.redFlags.length ? (
        <div className="mt-3 rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-900">
          <p className="flex items-center gap-1.5 font-semibold">
            <ExclamationTriangleIcon className="h-4 w-4" /> Safety concerns
          </p>
          <ul className="mt-1 space-y-1">
            {structured.redFlags.map((flag, index) => (
              <li key={index}>
                {flag.text} <SourceButton sources={flag.sources} onOpen={onOpenSources} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="mt-2">
        {prescribed.length || stopped.length ? (
          <Row
            title="Prescription"
            done={rx ? 'Draft created' : null}
            action={prescribed.length ? button('prescription', 'Create draft prescription') : null}
          >
            <ul className="space-y-2">
              {prescribed.map((item, index) => (
                <li key={index}>
                  <span className="font-medium">{item.name}</span>
                  {[item.strength, item.dose, item.frequency, item.duration].filter(Boolean).length
                    ? `, ${[item.strength, item.dose, item.frequency, item.duration].filter(Boolean).join(', ')}`
                    : ''}
                  {item.change !== 'new' ? <span className="ml-1 text-xs text-[#65758b]">({item.change})</span> : null}
                  {item.warnings?.map((warning) => (
                    <span key={warning} className="mt-0.5 block text-xs font-semibold text-red-700">
                      {warning}
                    </span>
                  ))}
                  <SourceButton sources={item.sources} onOpen={onOpenSources} />
                </li>
              ))}
              {stopped.map((item, index) => (
                <li key={`stop-${index}`} className="text-[#65758b]">
                  Stop {item.name} <SourceButton sources={item.sources} onOpen={onOpenSources} />
                </li>
              ))}
            </ul>
            {rx?.prescriptionId && session.patientId ? (
              <button
                type="button"
                onClick={() => navigate(`/patient-profile/${session.patientId}/prescriptions`)}
                className="mt-2 text-xs font-semibold text-[#427160] underline"
              >
                Review and issue the prescription
              </button>
            ) : null}
          </Row>
        ) : null}

        {structured.orders.length ? (
          <Row title="Tests" done={actions.orders ? 'Ordered' : null} action={button('orders', 'Order tests')}>
            <ul className="space-y-1">
              {structured.orders.map((order, index) => (
                <li key={index}>
                  {order.tests.join(', ')}
                  {order.reason ? <span className="text-[#65758b]">, {order.reason}</span> : null}
                  {order.urgency === 'urgent' ? <span className="ml-1 text-xs font-semibold text-red-700">urgent</span> : null}
                  <SourceButton sources={order.sources} onOpen={onOpenSources} />
                </li>
              ))}
            </ul>
          </Row>
        ) : null}

        {structured.followUp ? (
          <Row
            title="Next visit"
            done={actions.follow_up && !booking ? 'Planned' : null}
            action={button('follow_up', 'Book it')}
          >
            {structured.followUp.when || (structured.followUp.inDays ? `In ${structured.followUp.inDays} days` : 'When needed')}
            {structured.followUp.visitType === 'video' ? ', by video' : ', in person'}
            {structured.followUp.before.length ? <span className="text-[#65758b]">. Before then: {structured.followUp.before.join(', ')}</span> : null}
            <SourceButton sources={structured.followUp.sources} onOpen={onOpenSources} />
          </Row>
        ) : null}

        {structured.referral ? (
          <Row title="Referral" action={null}>
            To {structured.referral.to}: {structured.referral.reason}
            <SourceButton sources={structured.referral.sources} onOpen={onOpenSources} />
            <span className="mt-1 block text-xs text-[#65758b]">Draft the letter under Documents below.</span>
          </Row>
        ) : null}

        {structured.recordUpdates.length ? (
          <Row
            title="Add to the record"
            done={actions.record_updates ? 'Added' : null}
            action={button('record_updates', 'Add as verified')}
          >
            <ul className="space-y-1">
              {structured.recordUpdates.map((update, index) => (
                <li key={index}>
                  {update.kind === 'allergy' ? 'Allergy: ' : ''}
                  {update.text}
                  {update.icd10 ? <span className="ml-1 text-xs text-[#65758b]">{update.icd10}</span> : null}
                  {update.reaction ? <span className="text-[#65758b]">, {update.reaction}</span> : null}
                  <SourceButton sources={update.sources} onOpen={onOpenSources} />
                </li>
              ))}
            </ul>
          </Row>
        ) : null}

        {structured.tasks.length ? (
          <Row title="Your tasks" done={actions.tasks ? 'Added' : null} action={button('tasks', 'Add to my tasks')}>
            <ul className="space-y-1">
              {structured.tasks.map((task, index) => (
                <li key={index}>{task.title}</li>
              ))}
            </ul>
            {!actions.tasks ? <span className="mt-1 block text-xs text-[#65758b]">Added for you when you save the note.</span> : null}
          </Row>
        ) : null}

        {structured.codes.length ? (
          <Row title="ICD-10 codes" action={null}>
            <ul className="space-y-1">
              {structured.codes.map((code) => (
                <li key={code.code}>
                  <span className="font-medium">{code.code}</span> {code.description}
                  {code.listed === false ? (
                    <span className="ml-1 text-xs font-semibold text-amber-800">not on the code list</span>
                  ) : null}
                </li>
              ))}
            </ul>
            <span className="mt-1 block text-xs text-[#65758b]">Saved with the note for the invoice. Check before billing.</span>
          </Row>
        ) : null}

        {structured.patientSummary.text ? (
          <Row
            title="Summary for the patient"
            done={actions.patient_summary ? 'Sent' : null}
            action={button('patient_summary', 'Send to patient', { text: summaryText })}
          >
            <textarea
              value={summaryText}
              disabled={Boolean(actions.patient_summary)}
              onChange={(event) => setSummaryText(event.target.value)}
              rows={Math.min(8, Math.max(3, summaryText.split('\n').length + 1))}
              aria-label="Summary for the patient"
              className="w-full rounded-lg border border-[#e1e7ef] px-3 py-2 text-sm text-[#344256] disabled:bg-[#f6f8f7]"
            />
          </Row>
        ) : null}
      </div>

      {booking && session.patientId ? (
        <CreateAppointmentModal
          isOpen
          onClose={() => setBooking(null)}
          onAppointmentCreated={() => setBooking(null)}
          prefillPatientId={session.patientId}
          prefillPatientName={session.patientName ?? undefined}
          prefillDate={booking.date ?? undefined}
          consultTypeDefault="follow-up"
        />
      ) : null}
    </div>
  );
}

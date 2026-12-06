import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import clsx from 'clsx';
import { PageHeader, PageShell } from '../../components/page-layout';
import { AskAyahPageButton } from '../../components/ayah/AskAyahPageButton';
import { labsAskPrompt } from '../../lib/ayahPagePrompts';
import { useAuth } from '../../hooks/AuthContext';
import {
  djangoConfirmLabReport,
  djangoCreateLabConnection,
  djangoGetLabReport,
  djangoListLabConnections,
  djangoListLabProviders,
  djangoListLabReports,
  djangoRejectLabReport,
  djangoSearchPatientPanel,
  djangoUpdateLabConnection,
  type LabConnection,
  type LabReport,
  type LabResultRow,
} from '../../services/djangoApiService';

type Tab = 'pending_review' | 'confirmed' | 'rejected';
const TABS: { id: Tab; label: string }[] = [
  { id: 'pending_review', label: 'To review' },
  { id: 'confirmed', label: 'Confirmed' },
  { id: 'rejected', label: 'Rejected' },
];
const SOURCE_LABEL: Record<LabReport['source'], string> = { pdf: 'PDF', hl7v2: 'Lab feed', fhir: 'Lab feed' };
const FLAG_LABEL: Record<string, string> = { H: 'High', L: 'Low', HH: 'Critical high', LL: 'Critical low', A: 'Abnormal' };

function day(iso: string | null): string {
  if (!iso) return 'Date not given';
  return new Date(iso).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Johannesburg' });
}

function reference(row: LabResultRow): string {
  if (row.referenceText) return row.referenceText;
  if (row.referenceLow != null && row.referenceHigh != null) return `${row.referenceLow} - ${row.referenceHigh}`;
  return '';
}

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : 'Something went wrong. Please try again.';
}

type RowEdit = { excluded?: boolean; valueNumeric?: string; unit?: string };

function ReportReview({ report, onDone }: { report: LabReport; onDone: (message: string) => void }) {
  const [edits, setEdits] = useState<Record<string, RowEdit>>({});
  const [patient, setPatient] = useState<{ id: string; name: string } | null>(null);
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState<{ patientId: string; displayName: string; fileNumber: string }[]>([]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = report.status === 'pending_review';
  const rows = report.results ?? [];
  const needsPatient = pending && !report.patientId;

  useEffect(() => {
    if (!needsPatient || query.trim().length < 2) {
      setMatches([]);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      djangoSearchPatientPanel(query.trim(), controller.signal)
        .then((found) => setMatches(found.slice(0, 6)))
        .catch(() => undefined);
    }, 250);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [needsPatient, query]);

  const edit = (id: string, change: RowEdit) => setEdits((prev) => ({ ...prev, [id]: { ...prev[id], ...change } }));

  const confirm = async () => {
    setBusy(true);
    setError('');
    try {
      await djangoConfirmLabReport(report.id, {
        patientId: patient?.id,
        note,
        edits: Object.entries(edits).map(([id, change]) => ({ id, ...change })),
      });
      onDone('Results confirmed and added to the chart.');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const reject = async () => {
    setBusy(true);
    setError('');
    try {
      await djangoRejectLabReport(report.id, note);
      onDone('Report rejected. Nothing was added to the chart.');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const details = report.patientDetails ?? {};
  const sentName = [details.given, details.family].filter(Boolean).join(' ');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-[#1c2731]">
            {report.patientName || sentName || 'Patient not matched'}
          </h2>
          <p className="mt-0.5 text-xs text-[#65758b]">
            {report.provider?.name ?? 'Laboratory not recognised'} · {SOURCE_LABEL[report.source]} · collected{' '}
            {day(report.collectedAt)}
            {report.accession ? ` · Lab no. ${report.accession}` : ''}
          </p>
        </div>
        {report.supersedes ? (
          <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
            Corrected report
          </span>
        ) : null}
      </div>

      {needsPatient ? (
        <div className="space-y-2 rounded-xl bg-amber-50/70 px-3.5 py-3 ring-1 ring-amber-100">
          <p className="text-sm text-amber-900">
            {report.matchNote ?? 'Choose who these results belong to.'}
            {sentName || details.birthDate
              ? ` The lab sent: ${[sentName, details.birthDate].filter(Boolean).join(', ')}.`
              : ''}
          </p>
          {patient ? (
            <p className="text-sm font-medium text-[#1c2731]">
              Filing for {patient.name}{' '}
              <button type="button" className="ml-1 text-xs text-[#65758b] underline" onClick={() => setPatient(null)}>
                change
              </button>
            </p>
          ) : (
            <>
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search by name, file number or ID number"
                aria-label="Search for the Patient"
                className="w-full rounded-lg bg-white px-3 py-2 text-sm ring-1 ring-amber-200 focus:outline-none focus:ring-[#427160]/50"
              />
              {matches.length ? (
                <ul className="divide-y divide-[#eef2f6] rounded-lg bg-white ring-1 ring-[#e1e7ef]">
                  {matches.map((match) => (
                    <li key={match.patientId}>
                      <button
                        type="button"
                        onClick={() => setPatient({ id: match.patientId, name: match.displayName })}
                        className="w-full px-3 py-2 text-left text-sm hover:bg-[#f7f6f3]"
                      >
                        {match.displayName}
                        {match.fileNumber ? <span className="ml-2 text-xs text-[#65758b]">{match.fileNumber}</span> : null}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </>
          )}
        </div>
      ) : null}

      <div className="overflow-x-auto rounded-xl ring-1 ring-[var(--glass-edge)]">
        <table className="w-full text-sm">
          <thead className="bg-white/50 text-left text-xs text-[#65758b]">
            <tr>
              <th scope="col" className="px-3 py-2 font-semibold">Test</th>
              <th scope="col" className="px-3 py-2 font-semibold">Result</th>
              <th scope="col" className="px-3 py-2 font-semibold">Range</th>
              <th scope="col" className="px-3 py-2 font-semibold">Flag</th>
              {pending ? <th scope="col" className="px-3 py-2 font-semibold">Keep</th> : null}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const change = edits[row.id] ?? {};
              const excluded = change.excluded ?? row.excluded;
              const abnormal = row.flag && row.flag !== 'N';
              return (
                <tr key={row.id} className={clsx('border-t border-[var(--glass-edge)]', excluded && 'opacity-45')}>
                  <td className="px-3 py-2">
                    <p className="font-medium text-[#1c2731]">{row.name}</p>
                    {!row.analyte ? <p className="text-[11px] text-[#65758b]">Not a test Ayah tracks yet</p> : null}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 tabular-nums">
                    {pending && row.valueNumeric != null ? (
                      <span className="inline-flex items-center gap-1.5">
                        {row.valueComparator ?? ''}
                        <input
                          value={change.valueNumeric ?? String(row.valueNumeric)}
                          onChange={(event) => edit(row.id, { valueNumeric: event.target.value })}
                          aria-label={`${row.name} value`}
                          inputMode="decimal"
                          className="w-20 rounded-md bg-white px-2 py-1 text-sm ring-1 ring-[#e1e7ef] focus:outline-none focus:ring-[#427160]/50"
                        />
                        <span className="text-xs text-[#65758b]">{row.unit}</span>
                      </span>
                    ) : (
                      <span className="text-[#1c2731]">
                        {row.valueNumeric != null ? `${row.valueComparator ?? ''}${row.valueNumeric}` : row.valueText}{' '}
                        <span className="text-xs text-[#65758b]">{row.unit}</span>
                        {row.edited ? <span className="ml-1 text-[11px] text-[#65758b]">(edited)</span> : null}
                      </span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-xs text-[#475569]">{reference(row)}</td>
                  <td className="px-3 py-2">
                    {abnormal ? (
                      <span
                        className={clsx(
                          'rounded-full px-2 py-0.5 text-[11px] font-semibold',
                          row.flag === 'HH' || row.flag === 'LL' ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-800',
                        )}
                      >
                        {FLAG_LABEL[row.flag ?? ''] ?? row.flag}
                      </span>
                    ) : (
                      <span className="text-xs text-[#94a3b8]">{row.flag === 'N' ? 'In range' : ''}</span>
                    )}
                  </td>
                  {pending ? (
                    <td className="px-3 py-2">
                      <input
                        type="checkbox"
                        checked={!excluded}
                        onChange={(event) => edit(row.id, { excluded: !event.target.checked })}
                        aria-label={`Keep ${row.name}`}
                        className="h-4 w-4 accent-[#427160]"
                      />
                    </td>
                  ) : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {pending ? (
        <div className="space-y-3">
          <p className="text-xs text-[#65758b]">
            Check each value against the lab report{report.source === 'pdf' ? ' PDF' : ''}. Untick a row that was read
            wrongly. Results reach the chart, the Patient and Ayah only after you confirm.
          </p>
          <input
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Note (optional)"
            aria-label="Review note"
            maxLength={500}
            className="w-full rounded-lg bg-white px-3 py-2 text-sm ring-1 ring-[#e1e7ef] focus:outline-none focus:ring-[#427160]/50"
          />
          {error ? <p className="text-sm text-rose-700">{error}</p> : null}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy || (needsPatient && !patient)}
              onClick={() => void confirm()}
              className="rounded-lg bg-[#427160] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              Confirm results
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void reject()}
              className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-[#65758b] ring-1 ring-[#e1e7ef] disabled:opacity-50"
            >
              Reject report
            </button>
          </div>
        </div>
      ) : (
        <p className="text-xs text-[#65758b]">
          {report.status === 'confirmed' ? 'Confirmed' : 'Rejected'} {day(report.reviewedAt)}.
        </p>
      )}
    </div>
  );
}

function Connections({ practiceId }: { practiceId: string }) {
  const [rows, setRows] = useState<LabConnection[] | null>(null);
  const [providers, setProviders] = useState<{ code: string; name: string }[]>([]);
  const [provider, setProvider] = useState('lancet');
  const [channel, setChannel] = useState<LabConnection['channel']>('pdf');
  const [code, setCode] = useState('');
  const [secret, setSecret] = useState<{ id: string; value: string } | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    djangoListLabConnections(practiceId)
      .then(setRows)
      .catch(() => setRows(null));
  }, [practiceId]);

  useEffect(() => {
    load();
    djangoListLabProviders()
      .then(setProviders)
      .catch(() => setProviders([]));
  }, [load]);

  if (rows == null) return null; // Owners and practice managers only.

  const add = async () => {
    setError('');
    try {
      const created = await djangoCreateLabConnection({ practiceId, provider, channel, practitionerCode: code });
      if (created.signingSecret) setSecret({ id: created.id, value: created.signingSecret });
      setCode('');
      load();
    } catch (err) {
      setError(errorText(err));
    }
  };

  const toggle = async (row: LabConnection) => {
    await djangoUpdateLabConnection(row.id, { enabled: !row.enabled }).catch((err) => setError(errorText(err)));
    load();
  };

  return (
    <section className="clinic-panel space-y-4 px-5 py-5 sm:px-6">
      <div>
        <h2 className="text-sm font-semibold text-[#1c2731]">Connect a laboratory</h2>
        <p className="mt-1 text-xs leading-relaxed text-[#65758b]">
          PDF works today. A live feed needs the lab’s agreement. After you add it, give them the address and the
          secret shown once.
        </p>
      </div>
      {rows.length ? (
        <ul className="divide-y divide-[var(--glass-edge)] rounded-xl ring-1 ring-[var(--glass-edge)]">
          {rows.map((row) => (
            <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
              <div className="min-w-0">
                <p className="font-medium text-[#1c2731]">
                  {row.provider.name} · {row.channel === 'pdf' ? 'PDF' : row.channel === 'hl7v2' ? 'HL7 v2 feed' : 'FHIR feed'}
                </p>
                <p className="text-xs text-[#65758b]">
                  {row.practitionerCode ? `Account ${row.practitionerCode} · ` : ''}
                  {row.lastReceivedAt ? `Last result ${day(row.lastReceivedAt)}` : 'Nothing received yet'}
                  {row.lastError ? ` · Last error: ${row.lastError}` : ''}
                </p>
                {row.inboundPath ? (
                  <p className="mt-0.5 break-all font-mono text-[11px] text-[#475569]">{row.inboundPath}</p>
                ) : null}
                {secret?.id === row.id ? (
                  <p className="mt-1 break-all rounded-md bg-amber-50 px-2 py-1 font-mono text-[11px] text-amber-900">
                    Signing secret (shown once): {secret.value}
                  </p>
                ) : null}
              </div>
              {row.channel !== 'pdf' ? (
                <button
                  type="button"
                  onClick={() => void toggle(row)}
                  className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-[#1c2731] ring-1 ring-[#e1e7ef]"
                >
                  {row.enabled ? 'Turn off' : 'Turn on'}
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
        <label className="text-xs font-medium text-[#475569]">
          Lab
          <select
            value={provider}
            onChange={(event) => setProvider(event.target.value)}
            className="mt-1 block w-full rounded-lg bg-white px-2.5 py-2 text-sm ring-1 ring-[#e1e7ef]"
          >
            {providers.map((item) => (
              <option key={item.code} value={item.code}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-[#475569]">
          Results arrive as
          <select
            value={channel}
            onChange={(event) => setChannel(event.target.value as LabConnection['channel'])}
            className="mt-1 block w-full rounded-lg bg-white px-2.5 py-2 text-sm ring-1 ring-[#e1e7ef]"
          >
            <option value="pdf">PDF</option>
            <option value="hl7v2">HL7 v2 feed</option>
            <option value="fhir">FHIR feed</option>
          </select>
        </label>
        <label className="text-xs font-medium text-[#475569]">
          Account or path code
          <input
            value={code}
            onChange={(event) => setCode(event.target.value)}
            placeholder="Optional"
            className="mt-1 block w-full rounded-lg bg-white px-2.5 py-2 text-sm ring-1 ring-[#e1e7ef]"
          />
        </label>
        <button
          type="button"
          onClick={() => void add()}
          className="rounded-lg bg-[#1c2731] px-4 py-2 text-sm font-semibold text-white"
        >
          Add connection
        </button>
      </div>
      {error ? <p className="text-sm text-rose-700">{error}</p> : null}
    </section>
  );
}

export default function LabResultsPage() {
  const { practiceSession } = useAuth();
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState<Tab>('pending_review');
  const [reports, setReports] = useState<LabReport[]>([]);
  const [pending, setPending] = useState(0);
  const [selected, setSelected] = useState<LabReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const selectedId = params.get('report');

  const load = useCallback(() => {
    setLoading(true);
    djangoListLabReports(tab)
      .then((data) => {
        setReports(data.reports);
        setPending(data.pending);
        setError('');
      })
      .catch((err) => setError(errorText(err)))
      .finally(() => setLoading(false));
  }, [tab]);

  useEffect(load, [load]);

  useEffect(() => {
    if (!selectedId) {
      setSelected(null);
      return;
    }
    djangoGetLabReport(selectedId)
      .then(setSelected)
      .catch(() => setSelected(null));
  }, [selectedId]);

  const open = (id: string | null) => {
    const next = new URLSearchParams(params);
    if (id) next.set('report', id);
    else next.delete('report');
    setParams(next, { replace: true });
  };

  const counts = useMemo(() => ({ pending }), [pending]);

  return (
    <PageShell maxWidth="full" className="py-6 sm:py-8">
      <PageHeader
        title="Lab results"
        description="A clinician checks each report before it reaches the chart."
        actions={
          <AskAyahPageButton
            prompt={labsAskPrompt(selected)}
            context={selected?.patientId ? { patientId: selected.patientId, patientName: selected.patientName ?? undefined } : undefined}
            ids={
              selected
                ? { patientId: selected.patientId ?? undefined, documentId: selected.documentId ?? undefined }
                : undefined
            }
          />
        }
      />
      {message ? (
        <p className="mb-4 rounded-xl bg-[#eef4f1] px-4 py-2.5 text-sm text-[#2f5a4b]" role="status">
          {message}
        </p>
      ) : null}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(260px,340px)_minmax(0,1fr)]">
        <section className="clinic-panel overflow-hidden">
          <div className="flex gap-1 border-b border-[var(--glass-edge)] bg-white/40 p-2">
            {TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={clsx(
                  'inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold',
                  tab === item.id ? 'bg-white text-[#1c2731] shadow-sm ring-1 ring-[#e1e7ef]' : 'text-[#65758b] hover:text-[#1c2731]',
                )}
              >
                {item.label}
                {item.id === 'pending_review' && counts.pending ? (
                  <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                    {counts.pending}
                  </span>
                ) : null}
              </button>
            ))}
          </div>
          {loading ? (
            <div className="h-40 animate-pulse" aria-busy="true" />
          ) : error ? (
            <p className="px-5 py-6 text-sm text-[#475569]">{error}</p>
          ) : reports.length === 0 ? (
            <div className="px-5 py-8 text-center">
              <p className="text-sm font-semibold text-[#1c2731]">
                {tab === 'pending_review' ? 'Nothing to review' : 'No reports here yet'}
              </p>
              <p className="mx-auto mt-1 max-w-[16rem] text-xs leading-relaxed text-[#65758b]">
                {tab === 'pending_review'
                  ? 'Read a lab PDF from a patient’s documents, or connect a laboratory.'
                  : 'Confirmed and rejected reports stay here for the record.'}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[var(--glass-edge)]">
              {reports.map((report) => (
                <li key={report.id}>
                  <button
                    type="button"
                    onClick={() => open(report.id)}
                    className={clsx(
                      'flex w-full items-start justify-between gap-3 px-4 py-3.5 text-left hover:bg-white/50',
                      selectedId === report.id && 'bg-[#eef4f1]',
                    )}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-[#1c2731]">
                        {report.patientName ?? 'Patient not matched'}
                      </span>
                      <span className="block text-xs text-[#65758b]">
                        {report.provider?.name ?? 'Laboratory'} · {day(report.collectedAt ?? report.createdAt)}
                      </span>
                    </span>
                    {report.abnormal ? (
                      <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                        {report.abnormal} abnormal
                      </span>
                    ) : (
                      <span className="shrink-0 text-xs text-[#94a3b8]">Open</span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
        <div className="space-y-5">
          <section className="clinic-panel px-5 py-5 sm:px-6">
            {selected ? (
              <ReportReview
                key={selected.id}
                report={selected}
                onDone={(text) => {
                  setMessage(text);
                  open(null);
                  load();
                }}
              />
            ) : (
              <div>
                <h2 className="text-sm font-semibold text-[#1c2731]">How a result gets onto the chart</h2>
                <ol className="mt-3 space-y-2.5 text-sm text-[#475569]">
                  <li className="flex gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#eef4f1] text-xs font-semibold text-[#427160]">1</span>
                    <span>A lab PDF is read from the patient’s documents, or a connected lab sends the report.</span>
                  </li>
                  <li className="flex gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#eef4f1] text-xs font-semibold text-[#427160]">2</span>
                    <span>It appears under To review. Match the Patient if the name did not match on its own.</span>
                  </li>
                  <li className="flex gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#eef4f1] text-xs font-semibold text-[#427160]">3</span>
                    <span>Check the values, then confirm. Nothing reaches the chart until you do.</span>
                  </li>
                </ol>
              </div>
            )}
          </section>
          {!selected && practiceSession?.practice?.id ? (
            <Connections practiceId={practiceSession.practice.id} />
          ) : null}
        </div>
      </div>
      {selected && practiceSession?.practice?.id ? (
        <div className="mt-5">
          <Connections practiceId={practiceSession.practice.id} />
        </div>
      ) : null}
    </PageShell>
  );
}

import React from 'react';
import { PageHeader, PageShell } from '../../components/page-layout';
import { useAuth } from '../../hooks/AuthContext';
import { facilityRequest } from '../../services/modules/facilityApi';

type Row = Record<string, unknown>;

function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <PageShell maxWidth="full" className="py-6 sm:py-8">
      <PageHeader title={title} />
      <div className="mt-6 space-y-4">{children}</div>
    </PageShell>
  );
}

function usePracticeId() {
  return useAuth().practiceSession?.practice?.id || '';
}

function useRows(path: string) {
  const practiceId = usePracticeId();
  const [rows, setRows] = React.useState<Row[]>([]);
  const [error, setError] = React.useState('');
  const [payload, setPayload] = React.useState<Row | null>(null);
  const load = React.useCallback(async () => {
    if (!practiceId) return;
    try {
      const data = await facilityRequest<Row[] | Row>(practiceId, path);
      if (Array.isArray(data)) setRows(data);
      else {
        setPayload(data);
        const list = (data.beds || data.tickets || data.overdue || data.registries || data.members) as Row[] | undefined;
        setRows(Array.isArray(list) ? list : []);
      }
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load this.');
    }
  }, [path, practiceId]);
  React.useEffect(() => {
    void load();
  }, [load]);
  return { practiceId, rows, payload, error, reload: load };
}

function Notice({ error }: { error: string }) {
  if (!error) return null;
  return <p className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>;
}

function Table({ columns, rows }: { columns: { key: string; label: string }[]; rows: Row[] }) {
  if (rows.length === 0) return <p className="text-sm text-[#65758b]">Nothing here yet.</p>;
  return (
    <div className="overflow-hidden clinic-panel-pad">
      <table className="min-w-full text-left text-sm">
        <thead className="bg-[#fafcfb] text-xs font-semibold uppercase tracking-wide text-[#65758b]">
          <tr>{columns.map((column) => <th key={column.key} className="px-4 py-3">{column.label}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-[#eef2f6]">
          {rows.map((row, index) => (
            <tr key={String(row.id || index)}>
              {columns.map((column) => <td key={column.key} className="px-4 py-3">{String(row[column.key] ?? '')}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function DebtorsPage() {
  const { practiceId, rows, error, reload } = useRows('/debtors/');
  const [remittanceId, setRemittanceId] = React.useState('');
  const [invoiceId, setInvoiceId] = React.useState('');
  const [amountCents, setAmountCents] = React.useState('');
  const money = rows.map((row) => ({ ...row, balance: `R ${(Number(row.balanceCents) / 100).toFixed(2)}` }));
  return (
    <Shell title="Debtors and remittances">
      <Notice error={error} />
      <Table columns={[{ key: 'patientName', label: 'Patient' }, { key: 'balance', label: 'Balance' }, { key: 'ageing', label: 'Age' }]} rows={money} />
      <form className="flex flex-wrap gap-2" onSubmit={(event) => {
        event.preventDefault();
        void facilityRequest(practiceId, '/debtors/remittances/allocations/', {
          method: 'POST',
          body: JSON.stringify({ remittanceId, invoiceId, amountCents: Number(amountCents) }),
        }).then(() => reload());
      }}>
        <input className="rounded-lg border px-3 py-2 text-sm" placeholder="Remittance id" value={remittanceId} onChange={(event) => setRemittanceId(event.target.value)} />
        <input className="rounded-lg border px-3 py-2 text-sm" placeholder="Invoice id" value={invoiceId} onChange={(event) => setInvoiceId(event.target.value)} />
        <input className="rounded-lg border px-3 py-2 text-sm" placeholder="Cents" value={amountCents} onChange={(event) => setAmountCents(event.target.value)} />
        <button className="btn-primary !px-3" type="submit">Allocate</button>
      </form>
      {rows[0] ? (
        <button type="button" className="btn-secondary !px-3" onClick={() => {
          void facilityRequest<Blob>(practiceId, `/debtors/${rows[0].id}/statement/`).then((blob) => {
            const url = URL.createObjectURL(blob);
            window.open(url, '_blank');
          });
        }}>Download first statement</button>
      ) : null}
    </Shell>
  );
}

export function BedsPage() {
  const { practiceId, payload, error, reload } = useRows('/adt/beds/');
  const beds = ((payload?.beds as Row[]) || []).map((bed) => bed);
  const [label, setLabel] = React.useState('');
  const [ward, setWard] = React.useState('');
  const [patientId, setPatientId] = React.useState('');
  return (
    <Shell title="Admissions and beds">
      <Notice error={error} />
      <p className="text-sm text-[#344256]">{String(payload?.occupied ?? 0)} occupied, {String(payload?.free ?? 0)} free</p>
      <div className="grid gap-2 sm:grid-cols-4">
        {beds.map((bed) => (
          <div key={String(bed.id)} className={`rounded-xl border p-3 text-sm ${bed.status === 'occupied' ? 'border-[#c5d9cc] bg-[#f3f7ef]' : 'border-[#e1e7ef] bg-white'}`}>
            <p className="font-semibold">{String(bed.ward || 'Ward')} · {String(bed.label)}</p>
            <p className="capitalize text-[#65758b]">{String(bed.status)}</p>
          </div>
        ))}
      </div>
      <form className="flex flex-wrap gap-2" onSubmit={(event) => {
        event.preventDefault();
        void facilityRequest(practiceId, '/adt/beds/', { method: 'POST', body: JSON.stringify({ label, ward }) }).then(() => { setLabel(''); reload(); });
      }}>
        <input className="rounded-lg border px-3 py-2 text-sm" placeholder="Bed label" value={label} onChange={(event) => setLabel(event.target.value)} />
        <input className="rounded-lg border px-3 py-2 text-sm" placeholder="Ward" value={ward} onChange={(event) => setWard(event.target.value)} />
        <button className="btn-primary !px-3" type="submit">Add bed</button>
      </form>
      <form className="flex flex-wrap gap-2" onSubmit={(event) => {
        event.preventDefault();
        const free = beds.find((bed) => bed.status === 'free');
        void facilityRequest(practiceId, '/adt/admissions/', { method: 'POST', body: JSON.stringify({ patientId, bedId: free?.id, reason: 'Admission' }) }).then(() => reload());
      }}>
        <input className="rounded-lg border px-3 py-2 text-sm" placeholder="Patient id" value={patientId} onChange={(event) => setPatientId(event.target.value)} />
        <button className="btn-primary !px-3" type="submit">Admit to a free bed</button>
      </form>
    </Shell>
  );
}

export function WardPage() {
  const { practiceId, rows, error, reload } = useRows('/adt/admissions/open/?open=1');
  const [chart, setChart] = React.useState<Row | null>(null);
  const [admissionId, setAdmissionId] = React.useState('');
  async function openChart(id: string) {
    setAdmissionId(id);
    setChart(await facilityRequest<Row>(practiceId, `/wards/${id}/chart/`));
  }
  return (
    <Shell title="Wards and nursing">
      <Notice error={error} />
      <Table columns={[{ key: 'patientName', label: 'Patient' }, { key: 'ward', label: 'Ward' }, { key: 'bed', label: 'Bed' }, { key: 'reason', label: 'Reason' }]} rows={rows} />
      <div className="flex flex-wrap gap-2">
        {rows.map((row) => (
          <button key={String(row.id)} type="button" className="btn-secondary !px-3" onClick={() => void openChart(String(row.id))}>{String(row.patientName)}</button>
        ))}
      </div>
      {chart ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <section><h2 className="font-semibold">Tasks</h2><Table columns={[{ key: 'title', label: 'Task' }, { key: 'doneAt', label: 'Done' }]} rows={(chart.tasks as Row[]) || []} /></section>
          <section><h2 className="font-semibold">Observations</h2><Table columns={[{ key: 'news2', label: 'NEWS2' }, { key: 'alert', label: 'Alert' }]} rows={(chart.observations as Row[]) || []} /></section>
          <section><h2 className="font-semibold">Medication record</h2><Table columns={[{ key: 'medicine', label: 'Medicine' }, { key: 'dose', label: 'Dose' }]} rows={(chart.mar as Row[]) || []} /></section>
        </div>
      ) : null}
      {admissionId ? (
        <button type="button" className="btn-secondary !px-3" onClick={() => {
          void facilityRequest(practiceId, `/adt/admissions/${admissionId}/`, { method: 'POST', body: JSON.stringify({ action: 'discharge' }) }).then(() => reload());
        }}>Discharge this patient</button>
      ) : null}
    </Shell>
  );
}

const SATS_TARGET: Record<string, number> = { red: 0, orange: 10, yellow: 60, green: 240, blue: 240 };

export function EmergencyPage() {
  const { practiceId, payload, error, reload } = useRows('/emergency/');
  const tickets = ((payload?.tickets as Row[]) || []);
  return (
    <Shell title="Emergency department">
      <Notice error={error} />
      <div className="grid gap-3 sm:grid-cols-3">
        {['red', 'orange', 'yellow'].map((colour) => (
          <section key={colour} className="rounded-xl border border-[#e1e7ef] p-3">
            <h2 className="mb-2 font-semibold capitalize">{colour}</h2>
            {tickets.filter((ticket) => ticket.sats === colour).map((ticket) => {
              const wait = Number(ticket.waitMinutes || 0);
              const target = SATS_TARGET[colour] ?? 240;
              return (
                <div key={String(ticket.id)} className="mb-2 rounded-lg bg-[#f7faf6] p-2 text-sm">
                  <p>{String(ticket.complaint || 'Waiting')}</p>
                  <p className={wait > target ? 'text-red-700' : 'text-[#65758b]'}>{wait} min / target {target}</p>
                  <button type="button" className="mr-2 text-xs font-semibold" onClick={() => void facilityRequest(practiceId, `/emergency/${ticket.id}/`, { method: 'POST', body: JSON.stringify({ action: 'discharge' }) }).then(() => reload())}>Discharge home</button>
                  <button type="button" className="text-xs font-semibold" onClick={() => void facilityRequest(practiceId, `/emergency/${ticket.id}/`, { method: 'POST', body: JSON.stringify({ action: 'admit' }) }).then(() => reload())}>Admit</button>
                </div>
              );
            })}
          </section>
        ))}
      </div>
    </Shell>
  );
}

export function TheatrePage() {
  const { practiceId, rows, error, reload } = useRows('/theatre/list/');
  const [patientId, setPatientId] = React.useState('');
  const [procedure, setProcedure] = React.useState('');
  return (
    <Shell title="Theatre">
      <Notice error={error} />
      <Table columns={[{ key: 'patientName', label: 'Patient' }, { key: 'procedure', label: 'Procedure' }, { key: 'theatre', label: 'Room' }, { key: 'checklistComplete', label: 'Checklist' }]} rows={rows} />
      <form className="flex flex-wrap gap-2" onSubmit={(event) => {
        event.preventDefault();
        void facilityRequest(practiceId, '/theatre/', { method: 'POST', body: JSON.stringify({ patientId, procedure, checklist: { signIn: true, timeOut: true, signOut: true } }) }).then(() => reload());
      }}>
        <input className="rounded-lg border px-3 py-2 text-sm" placeholder="Patient id" value={patientId} onChange={(event) => setPatientId(event.target.value)} />
        <input className="rounded-lg border px-3 py-2 text-sm" placeholder="Procedure" value={procedure} onChange={(event) => setProcedure(event.target.value)} />
        <button className="btn-primary !px-3" type="submit">Book with checklist</button>
      </form>
    </Shell>
  );
}

export function PharmacyQueuePage() {
  const { rows, error } = useRows('/inpatient-pharmacy/');
  return (
    <Shell title="Inpatient pharmacy">
      <Notice error={error} />
      <Table columns={[{ key: 'medicine', label: 'Medicine' }, { key: 'dose', label: 'Dose' }, { key: 'status', label: 'Status' }]} rows={rows} />
    </Shell>
  );
}

export function DischargePage() {
  const { practiceId, rows, error } = useRows('/discharge/');
  return (
    <Shell title="Discharge summaries">
      <Notice error={error} />
      <Table columns={[{ key: 'patientName', label: 'Patient' }, { key: 'status', label: 'Status' }, { key: 'shared', label: 'Shared' }]} rows={rows} />
      {rows[0] ? (
        <button type="button" className="btn-secondary !px-3" onClick={() => {
          void facilityRequest<Blob>(practiceId, `/discharge/${rows[0].admissionId}/pdf/`).then((blob) => window.open(URL.createObjectURL(blob), '_blank'));
        }}>Open approved PDF</button>
      ) : null}
    </Shell>
  );
}

export function DepartmentDashboardPage() {
  const { rows, error } = useRows('/dashboard/departments/');
  const boards = rows;
  return (
    <Shell title="Department dashboards">
      <Notice error={error} />
      <div className="grid gap-3 sm:grid-cols-2">
        {boards.map((board) => (
          <article key={String(board.departmentId || board.name)} className="rounded-xl border border-[#e1e7ef] p-4 text-sm">
            <h2 className="font-semibold">{String(board.name)}</h2>
            <p>{String(board.occupied)} of {String(board.beds)} beds occupied</p>
            <p>Admitted today {String(board.admittedToday)} · Discharged {String(board.dischargedToday)}</p>
            <p>NEWS2 alerts {String(board.news2Alerts)}</p>
          </article>
        ))}
      </div>
    </Shell>
  );
}

export function ImmunisationPage() {
  const { practiceId, payload, error, reload } = useRows('/immunisation/workflow/');
  const overdue = ((payload?.overdue as Row[]) || []);
  const [patientId, setPatientId] = React.useState('');
  return (
    <Shell title="Immunisation">
      <Notice error={error} />
      <p className="text-sm">Coverage {String((payload?.coverage as Row | undefined)?.coverage ?? 0)}</p>
      <Table columns={[{ key: 'patientName', label: 'Patient' }, { key: 'vaccine', label: 'Vaccine' }, { key: 'dueOn', label: 'Due' }]} rows={overdue} />
      <form className="flex gap-2" onSubmit={(event) => {
        event.preventDefault();
        void facilityRequest(practiceId, '/immunisation/workflow/', { method: 'POST', body: JSON.stringify({ action: 'schedule', patientId }) }).then(() => reload());
      }}>
        <input className="rounded-lg border px-3 py-2 text-sm" placeholder="Patient id" value={patientId} onChange={(event) => setPatientId(event.target.value)} />
        <button className="btn-primary !px-3" type="submit">Calculate schedule</button>
      </form>
      <button type="button" className="btn-secondary !px-3" onClick={() => void facilityRequest(practiceId, '/immunisation/workflow/', { method: 'POST', body: JSON.stringify({ action: 'remind' }) }).then(() => reload())}>Send overdue reminders</button>
    </Shell>
  );
}

export function NotifiablePage() {
  const { practiceId, payload, error } = useRows('/notifiable/workflow/');
  const [code, setCode] = React.useState('B05');
  const [match, setMatch] = React.useState<Row | null>(null);
  return (
    <Shell title="Notifiable conditions">
      <Notice error={error} />
      <form className="flex gap-2" onSubmit={(event) => {
        event.preventDefault();
        void facilityRequest<Row>(practiceId, `/notifiable/workflow/?code=${encodeURIComponent(code)}`).then((data) => setMatch((data.match as Row) || null));
      }}>
        <input className="rounded-lg border px-3 py-2 text-sm" value={code} onChange={(event) => setCode(event.target.value)} />
        <button className="btn-primary !px-3" type="submit">Check code</button>
      </form>
      {match ? <p className="text-sm">{String(match.prompt)}</p> : null}
      <Table columns={[{ key: 'condition', label: 'Category 1 overdue' }, { key: 'dueAt', label: 'Due' }]} rows={(payload?.overdue as Row[]) || []} />
    </Shell>
  );
}

export function RegistriesPage() {
  const { practiceId, payload, error, reload } = useRows('/registries/workflow/');
  const [name, setName] = React.useState('');
  return (
    <Shell title="Registries">
      <Notice error={error} />
      <Table columns={[{ key: 'name', label: 'Registry' }]} rows={(payload?.registries as Row[]) || []} />
      <Table columns={[{ key: 'registry', label: 'Registry' }, { key: 'label', label: 'Member' }]} rows={(payload?.members as Row[]) || []} />
      <form className="flex gap-2" onSubmit={(event) => {
        event.preventDefault();
        void facilityRequest(practiceId, '/registries/workflow/', { method: 'POST', body: JSON.stringify({ action: 'define', name, manual: true, codes: [] }) }).then(() => reload());
      }}>
        <input className="rounded-lg border px-3 py-2 text-sm" placeholder="Registry name" value={name} onChange={(event) => setName(event.target.value)} />
        <button className="btn-primary !px-3" type="submit">Create registry</button>
      </form>
    </Shell>
  );
}

export function Dhis2Page() {
  const { practiceId, payload, error, reload } = useRows('/dhis2/connection/');
  const [period, setPeriod] = React.useState('');
  return (
    <Shell title="DHIS2 reporting">
      <Notice error={error} />
      <p className="text-sm">Server {String(payload?.serverUrl || 'not set')} · {String(payload?.status || 'not_connected')}</p>
      <div className="flex gap-2">
        <button type="button" className="btn-secondary !px-3" onClick={() => void facilityRequest(practiceId, '/dhis2/connection/', { method: 'POST', body: JSON.stringify({ action: 'test' }) }).then(() => reload()).catch((err) => window.alert(err.message))}>Test connection</button>
        <input className="rounded-lg border px-3 py-2 text-sm" placeholder="Period 202601" value={period} onChange={(event) => setPeriod(event.target.value)} />
        <button type="button" className="btn-primary !px-3" onClick={() => void facilityRequest(practiceId, '/dhis2/connection/', { method: 'POST', body: JSON.stringify({ action: 'export', period }) }).then(() => reload())}>Build export</button>
      </div>
    </Shell>
  );
}

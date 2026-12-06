import React, { useState } from 'react';
import { Building2, ClipboardList, RefreshCw, ShieldCheck } from 'lucide-react';
import { PageHeader, PageShell } from '../components/page-layout';
import { useAuth } from '../hooks/AuthContext';
import { djangoRequest } from '../services/djangoApiService';

interface DueRow {
  id: string;
  employeeId: string;
  employeeNumber: string;
  displayName: string;
  plan: string;
  dueOn: string;
  status: string;
}

interface StockItem {
  id: string;
  name: string;
  unit: string;
  quantityOnHand: number;
}

interface AssetRow {
  id: string;
  name: string;
  site: string;
  nextServiceOn: string | null;
}

interface SiteRequest {
  id: string;
  organizationName: string;
  name: string;
  linkStatus: 'pending' | 'accepted' | 'declined';
}

interface SelectedWorker {
  id: string;
  name: string;
}

const inputClass =
  'w-full rounded-xl border border-[#e1e7ef] bg-white px-3 py-2 text-sm text-[#344256] outline-none focus:border-anixi-green focus:ring-2 focus:ring-anixi-green/15';

const OUTCOME_LABEL: Record<string, string> = {
  fit: 'Fit for work',
  fit_with_restrictions: 'Fit with restrictions',
  unfit: 'Unfit for work',
};

function errorText(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

function notLinked(err: unknown): boolean {
  return err instanceof Error && err.message.toLowerCase().includes('not in a corporate occupational network');
}

function formatDay(value: string): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-ZA', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Africa/Johannesburg',
  });
}

export default function OccupationalHealthPage() {
  const { practiceSession } = useAuth();
  const practiceId = practiceSession?.practice?.id;
  const [dues, setDues] = useState<DueRow[]>([]);
  const [stock, setStock] = useState<StockItem[]>([]);
  const [assets, setAssets] = useState<AssetRow[]>([]);
  const [worker, setWorker] = useState<SelectedWorker | null>(null);
  const [outcome, setOutcome] = useState('fit');
  const [restrictions, setRestrictions] = useState('');
  const [validUntil, setValidUntil] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [siteRequests, setSiteRequests] = useState<SiteRequest[] | null>(null);
  const [draftId, setDraftId] = useState<string | null>(null);
  const [linked, setLinked] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);

  const base = practiceId ? `/api/v1/occupational/practices/${practiceId}` : '';
  const pending = (siteRequests || []).filter((site) => site.linkStatus === 'pending');
  const accepted = (siteRequests || []).filter((site) => site.linkStatus === 'accepted');
  const canDecide = siteRequests !== null;

  async function loadSiteRequests() {
    if (!base) return;
    try {
      setSiteRequests(await djangoRequest<SiteRequest[]>(`${base}/site-requests/`));
    } catch {
      setSiteRequests(null);
    }
  }

  async function decideSite(siteId: string, decision: 'accept' | 'decline') {
    setError('');
    setBusy(true);
    try {
      await djangoRequest(`${base}/site-requests/${siteId}/`, { method: 'POST', body: { decision } });
      setMessage(decision === 'accept' ? 'Employer linked. Their due medicals now show here.' : 'Request declined.');
      await loadSiteRequests();
      await load();
    } catch (err) {
      setError(errorText(err, 'Could not save your decision.'));
    } finally {
      setBusy(false);
    }
  }

  async function load() {
    if (!base) return;
    setError('');
    try {
      const [duePage, stockRows, assetRows] = await Promise.all([
        djangoRequest<{ items: DueRow[] }>(`${base}/due/`),
        djangoRequest<StockItem[]>(`${base}/stock/`),
        djangoRequest<AssetRow[]>(`${base}/assets/`),
      ]);
      setDues(duePage.items);
      setStock(stockRows);
      setAssets(assetRows);
      setLinked(true);
    } catch (err) {
      if (notLinked(err)) {
        setLinked(false);
        setDues([]);
        setStock([]);
        setAssets([]);
        setWorker(null);
        return;
      }
      setError(errorText(err, 'Could not load occupational health.'));
    }
  }

  React.useEffect(() => {
    void loadSiteRequests();
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [practiceId]);

  function chooseWorker(due: DueRow) {
    setWorker({ id: due.employeeId, name: due.displayName || due.employeeNumber || 'Employee' });
    setDraftId(null);
    setMessage('');
    setError('');
  }

  async function draftAndSign(event: React.FormEvent) {
    event.preventDefault();
    if (!base || !worker) return;
    setBusy(true);
    setError('');
    let certificateId = draftId;
    try {
      if (!certificateId) {
        const drafted = await djangoRequest<{ id: string }>(`${base}/employees/${worker.id}/certificates/`, {
          method: 'POST',
          body: { outcome, restrictions, validUntil },
        });
        certificateId = drafted.id;
        setDraftId(drafted.id);
      }
      await djangoRequest(`${base}/certificates/${certificateId}/release/`, {
        method: 'POST',
        body: { outcome, restrictions, validUntil },
      });
      setDraftId(null);
      setMessage(`Certificate signed for ${worker.name}. The employer sees the fitness outcome only.`);
      await load();
    } catch (err) {
      const saved = certificateId ? ' The draft is saved. Sign and release again to retry.' : '';
      setError(`${errorText(err, 'Could not release the certificate.')}${saved}`);
    } finally {
      setBusy(false);
    }
  }

  async function addCase(kind: string) {
    if (!base || !worker) return;
    setBusy(true);
    setError('');
    try {
      await djangoRequest(`${base}/employees/${worker.id}/cases/`, { method: 'POST', body: { kind } });
      setMessage(kind === 'return_to_work' ? `Return to work opened for ${worker.name}.` : `Restricted duty opened for ${worker.name}.`);
    } catch (err) {
      setError(errorText(err, 'Could not open the case.'));
    } finally {
      setBusy(false);
    }
  }

  async function addIncident(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!base || !worker) return;
    setBusy(true);
    setError('');
    const form = new FormData(event.currentTarget);
    let created: { id: string };
    try {
      created = await djangoRequest<{ id: string }>(`${base}/employees/${worker.id}/incidents/`, {
        method: 'POST',
        body: {
          kind: form.get('kind'),
          occurredOn: form.get('occurredOn'),
          site: form.get('site'),
          narrative: form.get('narrative'),
        },
      });
    } catch (err) {
      setError(errorText(err, 'Could not record the incident.'));
      setBusy(false);
      return;
    }
    setMessage(`Incident recorded for ${worker.name}.`);
    try {
      const printable = await djangoRequest<{ report: string }>(`${base}/incidents/${created.id}/report/`);
      const popup = window.open('', '_blank');
      if (popup) {
        popup.document.title = 'Incident report';
        popup.document.body.innerText = printable.report;
        popup.print();
      }
    } catch (err) {
      setError(errorText(err, 'The incident is saved, but the printable report did not open.'));
    } finally {
      setBusy(false);
    }
  }

  if (!practiceId) {
    return (
      <PageShell>
        <PageHeader title="Occupational health" description="Join a clinic that serves a corporate occupational programme." />
      </PageShell>
    );
  }

  return (
    <PageShell>
      <PageHeader
        title="Occupational health"
        description="Medicals and fitness certificates for employees sent by a linked employer. The employer sees the fitness outcome, not the clinical notes."
        actions={
          <button
            type="button"
            onClick={() => {
              void loadSiteRequests();
              void load();
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#e1e7ef] bg-white px-3 py-1.5 text-xs font-semibold text-[#344256] hover:border-anixi-green/40"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        }
      />

      {error ? (
        <p className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>
      ) : null}
      {message ? (
        <p className="mb-3 rounded-xl border border-[#c5d9cc] bg-[#f3f7ef] px-3 py-2 text-sm text-[#1a4d4d]">{message}</p>
      ) : null}

      {linked === null ? <p className="text-sm text-[#65758b]">Loading…</p> : null}

      {linked === false ? (
        <section className="rounded-2xl border border-[#e1e7ef] bg-white p-5 shadow-sm sm:p-6">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#f1f5f3] text-[#425950]">
              <Building2 className="h-5 w-5" strokeWidth={1.75} />
            </span>
            <div>
              <h2 className="text-base font-semibold text-[#1a4d4d]">No employer is linked to this clinic</h2>
              <p className="mt-1 max-w-xl text-sm leading-relaxed text-[#65758b]">
                Occupational health starts when a company asks this clinic to do its employee medicals. Until you accept, there is nothing to sign and no stock to record.
              </p>
            </div>
          </div>
          <ol className="mt-4 grid gap-2 text-sm text-[#344256] sm:grid-cols-3">
            <li className="rounded-xl bg-[#f7faf6] px-3 py-2.5">
              <span className="block text-xs font-semibold uppercase tracking-wide text-[#65758b]">1</span>
              The employer adds this clinic in their Anixi partner account.
            </li>
            <li className="rounded-xl bg-[#f7faf6] px-3 py-2.5">
              <span className="block text-xs font-semibold uppercase tracking-wide text-[#65758b]">2</span>
              The clinic owner accepts the request on this page.
            </li>
            <li className="rounded-xl bg-[#f7faf6] px-3 py-2.5">
              <span className="block text-xs font-semibold uppercase tracking-wide text-[#65758b]">3</span>
              Due medicals appear. Open a person to sign fitness or record an incident.
            </li>
          </ol>

          {pending.length > 0 ? (
            <div className="mt-5 space-y-2">
              <h3 className="text-sm font-semibold text-[#1a4d4d]">Waiting for your decision</h3>
              {pending.map((site) => (
                <div key={site.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#c5d9cc] bg-[#f3f7ef] px-3 py-3">
                  <div>
                    <p className="text-sm font-semibold text-[#1a4d4d]">{site.organizationName}</p>
                    <p className="text-xs text-[#65758b]">{site.name || 'Workplace site'}</p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void decideSite(site.id, 'accept')}
                      className="rounded-full bg-[#425950] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void decideSite(site.id, 'decline')}
                      className="rounded-full border border-[#e1e7ef] bg-white px-3 py-1.5 text-xs font-semibold text-[#344256] disabled:opacity-60"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-4 text-sm text-[#65758b]">
              {canDecide
                ? 'No employer has asked to use this clinic yet.'
                : 'Only the clinic owner or a practice manager can accept an employer. Ask them to open this page when a request arrives.'}
            </p>
          )}
        </section>
      ) : null}

      {linked ? (
        <div className="space-y-4">
          {accepted.length > 0 ? (
            <p className="text-xs text-[#65758b]">
              Linked employers: {accepted.map((site) => site.organizationName).join(', ')}
            </p>
          ) : null}

          <section className="rounded-2xl border border-[#e1e7ef] bg-white p-4 shadow-sm">
            <div className="mb-2 flex items-center gap-2">
              <ClipboardList className="h-4 w-4 text-[#425950]" />
              <h2 className="text-sm font-semibold text-[#1a4d4d]">Due medicals</h2>
            </div>
            <p className="mb-3 text-xs text-[#65758b]">Open a person, then sign their certificate or record an incident below.</p>
            {dues.length === 0 ? (
              <p className="rounded-xl bg-[#f7faf6] px-3 py-3 text-sm text-[#65758b]">
                No medicals are due. They show up when the employer’s programme marks someone due or booked.
              </p>
            ) : (
              <ul className="divide-y divide-[#eef2f6]">
                {dues.map((due) => {
                  const selected = worker?.id === due.employeeId;
                  const name = due.displayName || due.employeeNumber || 'Employee';
                  return (
                    <li key={due.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                      <div>
                        <p className="text-sm font-medium text-[#344256]">{name}</p>
                        <p className="text-xs text-[#65758b]">
                          {due.plan || 'Medical'} · due {formatDay(due.dueOn) || due.dueOn} · {due.status === 'booked' ? 'Booked' : 'Due'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => chooseWorker(due)}
                        className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                          selected ? 'bg-[#425950] text-white' : 'border border-[#e1e7ef] text-[#344256] hover:border-anixi-green/40'
                        }`}
                      >
                        {selected ? 'Selected' : 'Open'}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {worker ? (
            <section className="grid gap-4 lg:grid-cols-2">
              <form className="space-y-2 rounded-2xl border border-[#e1e7ef] bg-white p-4 shadow-sm" onSubmit={(event) => void draftAndSign(event)}>
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-[#425950]" />
                  <h2 className="text-sm font-semibold text-[#1a4d4d]">Certificate of fitness</h2>
                </div>
                <p className="text-xs text-[#65758b]">For {worker.name}. The employer receives the outcome and any work restriction you write here.</p>
                <label className="block text-xs font-medium text-[#65758b]">
                  Outcome
                  <select className={`${inputClass} mt-1`} value={outcome} onChange={(event) => setOutcome(event.target.value)}>
                    {Object.entries(OUTCOME_LABEL).map(([value, label]) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </select>
                </label>
                <label className="block text-xs font-medium text-[#65758b]">
                  Work restriction
                  <textarea
                    className={`${inputClass} mt-1`}
                    placeholder="What they may or may not do at work"
                    value={restrictions}
                    onChange={(event) => setRestrictions(event.target.value)}
                  />
                </label>
                <label className="block text-xs font-medium text-[#65758b]">
                  Valid until
                  <input className={`${inputClass} mt-1`} type="date" value={validUntil} onChange={(event) => setValidUntil(event.target.value)} required />
                </label>
                <button className="rounded-full bg-[#425950] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60" type="submit" disabled={busy}>
                  {busy ? 'Saving…' : 'Sign and release'}
                </button>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button type="button" className="text-xs font-semibold text-[#425950] underline-offset-2 hover:underline" onClick={() => void addCase('restricted_duty')}>
                    Open restricted duty
                  </button>
                  <button type="button" className="text-xs font-semibold text-[#425950] underline-offset-2 hover:underline" onClick={() => void addCase('return_to_work')}>
                    Open return to work
                  </button>
                </div>
              </form>

              <form className="space-y-2 rounded-2xl border border-[#e1e7ef] bg-white p-4 shadow-sm" onSubmit={(event) => void addIncident(event)}>
                <h2 className="text-sm font-semibold text-[#1a4d4d]">Incident for {worker.name}</h2>
                <p className="text-xs text-[#65758b]">Saved at the clinic. The printable report is for a person to file. Anixi does not send it to a regulator.</p>
                <label className="block text-xs font-medium text-[#65758b]">
                  Kind
                  <select className={`${inputClass} mt-1`} name="kind" defaultValue="injury">
                    <option value="injury">Injury on duty</option>
                    <option value="disease">Occupational disease</option>
                  </select>
                </label>
                <label className="block text-xs font-medium text-[#65758b]">
                  Date
                  <input className={`${inputClass} mt-1`} type="date" name="occurredOn" required />
                </label>
                <label className="block text-xs font-medium text-[#65758b]">
                  Site
                  <input className={`${inputClass} mt-1`} name="site" placeholder="Where it happened" />
                </label>
                <label className="block text-xs font-medium text-[#65758b]">
                  What happened
                  <textarea className={`${inputClass} mt-1`} name="narrative" placeholder="Clinic report narrative" />
                </label>
                <button className="rounded-full border border-[#e1e7ef] px-4 py-2 text-xs font-semibold text-[#344256] disabled:opacity-60" type="submit" disabled={busy}>
                  Save and print report
                </button>
              </form>
            </section>
          ) : (
            <p className="rounded-xl border border-dashed border-[#e1e7ef] bg-white px-4 py-3 text-sm text-[#65758b]">
              Choose someone under Due medicals to sign a certificate or record an incident.
            </p>
          )}

          <section className="grid gap-4 lg:grid-cols-2">
            <StockPanel base={base} items={stock} onChanged={() => void load()} />
            <AssetPanel base={base} assets={assets} onChanged={() => void load()} />
          </section>
        </div>
      ) : null}
    </PageShell>
  );
}

function StockPanel({ base, items, onChanged }: { base: string; items: StockItem[]; onChanged: () => void }) {
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('1');

  return (
    <div className="rounded-2xl border border-[#e1e7ef] bg-white p-4 shadow-sm">
      <h3 className="text-sm font-semibold text-[#1a4d4d]">Dispensary stock</h3>
      <p className="mb-2 text-xs text-[#65758b]">Quantity on hand at this clinic. Issuing one reduces the count. This is not a purchase ledger.</p>
      {items.length === 0 ? <p className="mb-2 text-xs text-[#65758b]">Nothing in stock yet.</p> : null}
      <ul className="mb-2 text-sm">
        {items.map((item) => (
          <li key={item.id} className="flex justify-between gap-2 py-1">
            <span className="text-[#344256]">{item.name} · {item.quantityOnHand} {item.unit}</span>
            <button
              type="button"
              className="text-xs font-semibold text-[#425950] underline-offset-2 hover:underline"
              onClick={() => {
                void djangoRequest(`${base}/stock/${item.id}/issue/`, { method: 'POST', body: { quantity: 1 } }).then(onChanged);
              }}
            >
              Issue 1
            </button>
          </li>
        ))}
      </ul>
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void djangoRequest(`${base}/stock/`, { method: 'POST', body: { name, quantity: Number(quantity) } }).then(() => {
            setName('');
            onChanged();
          });
        }}
      >
        <input className={inputClass} placeholder="Item name" value={name} onChange={(event) => setName(event.target.value)} required />
        <input className="w-16 rounded-xl border border-[#e1e7ef] px-2 py-2 text-sm" value={quantity} onChange={(event) => setQuantity(event.target.value)} aria-label="Quantity" />
        <button className="shrink-0 rounded-full bg-[#425950] px-3 text-xs font-semibold text-white" type="submit">Add</button>
      </form>
    </div>
  );
}

function AssetPanel({ base, assets, onChanged }: { base: string; assets: AssetRow[]; onChanged: () => void }) {
  const [name, setName] = useState('');
  const [nextServiceOn, setNextServiceOn] = useState('');

  return (
    <div className="rounded-2xl border border-[#e1e7ef] bg-white p-4 shadow-sm">
      <h3 className="text-sm font-semibold text-[#1a4d4d]">Equipment register</h3>
      <p className="mb-2 text-xs text-[#65758b]">A list of clinic equipment and the next service date. Machines are not connected.</p>
      {assets.length === 0 ? <p className="mb-2 text-xs text-[#65758b]">No equipment listed yet.</p> : null}
      <ul className="mb-2 text-sm">
        {assets.map((asset) => (
          <li key={asset.id} className="py-1 text-[#344256]">
            {asset.name}{asset.site ? ` · ${asset.site}` : ''} · next service {asset.nextServiceOn ? formatDay(asset.nextServiceOn) : 'not set'}
          </li>
        ))}
      </ul>
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void djangoRequest(`${base}/assets/`, { method: 'POST', body: { name, nextServiceOn } }).then(() => {
            setName('');
            onChanged();
          });
        }}
      >
        <input className={`${inputClass} min-w-[8rem] flex-1`} placeholder="Equipment name" value={name} onChange={(event) => setName(event.target.value)} required />
        <input className="rounded-xl border border-[#e1e7ef] px-2 py-2 text-sm" type="date" value={nextServiceOn} onChange={(event) => setNextServiceOn(event.target.value)} aria-label="Next service date" />
        <button className="rounded-full bg-[#425950] px-3 text-xs font-semibold text-white" type="submit">Add</button>
      </form>
    </div>
  );
}

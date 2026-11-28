import React, { useState } from 'react';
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

const inputClass = 'w-full rounded-lg border border-slate-200 px-3 py-2 text-sm';

function errorText(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

export default function OccupationalHealthPage() {
  const { practiceSession } = useAuth();
  const practiceId = practiceSession?.practice?.id;
  const [dues, setDues] = useState<DueRow[]>([]);
  const [stock, setStock] = useState<StockItem[]>([]);
  const [assets, setAssets] = useState<AssetRow[]>([]);
  const [employeeId, setEmployeeId] = useState('');
  const [outcome, setOutcome] = useState('fit');
  const [restrictions, setRestrictions] = useState('');
  const [validUntil, setValidUntil] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [siteRequests, setSiteRequests] = useState<SiteRequest[] | null>(null);
  const [draftId, setDraftId] = useState<string | null>(null);

  const base = practiceId ? `/api/v1/occupational/practices/${practiceId}` : '';

  async function loadSiteRequests() {
    if (!base) return;
    try {
      setSiteRequests(await djangoRequest<SiteRequest[]>(`${base}/site-requests/`));
    } catch {
      // Only the owner or practice manager decides employer links. Others do not see this section.
      setSiteRequests(null);
    }
  }

  async function decideSite(siteId: string, decision: 'accept' | 'decline') {
    setError('');
    try {
      await djangoRequest(`${base}/site-requests/${siteId}/`, { method: 'POST', body: { decision } });
      setMessage(decision === 'accept' ? 'Employer linked. Their due medicals now show here.' : 'Request declined.');
      await loadSiteRequests();
      await load();
    } catch (err) {
      setError(errorText(err, 'Could not save your decision.'));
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
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load occupational health.');
    }
  }

  React.useEffect(() => {
    void loadSiteRequests();
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [practiceId]);

  async function draftAndSign(event: React.FormEvent) {
    event.preventDefault();
    if (!base || !employeeId) return;
    setError('');
    let certificateId = draftId;
    try {
      if (!certificateId) {
        const drafted = await djangoRequest<{ id: string }>(`${base}/employees/${employeeId}/certificates/`, {
          method: 'POST',
          body: { outcome, restrictions, validUntil },
        });
        certificateId = drafted.id;
        setDraftId(drafted.id);
      }
      // Retrying a failed release reuses the same draft instead of creating another one.
      await djangoRequest(`${base}/certificates/${certificateId}/release/`, {
        method: 'POST',
        body: { outcome, restrictions, validUntil },
      });
      setDraftId(null);
      setMessage('Certificate signed and released.');
      await load();
    } catch (err) {
      const saved = certificateId ? ' The draft is saved. Sign and release again to retry.' : '';
      setError(`${errorText(err, 'Could not release the certificate.')}${saved}`);
    }
  }

  async function addCase(kind: string) {
    if (!base || !employeeId) return;
    setError('');
    try {
      await djangoRequest(`${base}/employees/${employeeId}/cases/`, { method: 'POST', body: { kind } });
      setMessage('Case opened.');
    } catch (err) {
      setError(errorText(err, 'Could not open the case.'));
    }
  }

  async function addIncident(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!base || !employeeId) return;
    setError('');
    const form = new FormData(event.currentTarget);
    let created: { id: string };
    try {
      created = await djangoRequest<{ id: string }>(`${base}/employees/${employeeId}/incidents/`, {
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
      return;
    }
    setMessage('Incident recorded.');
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
        description="Due medicals, certificates of fitness, cases, incidents, stock, and equipment for clinics in a corporate network."
      />
      {error ? <p className="mb-3 text-sm text-red-700">{error}</p> : null}
      {message ? <p className="mb-3 text-sm text-teal-800">{message}</p> : null}
      <button type="button" className="mb-4 text-sm underline" onClick={() => void load()}>Refresh</button>

      {siteRequests && siteRequests.length > 0 ? (
        <section className="mb-8">
          <h3 className="mb-1 font-semibold">Employer links</h3>
          <p className="mb-2 text-sm text-slate-500">
            An employer can only send this clinic its employee list after you accept.
          </p>
          <ul className="divide-y text-sm">
            {siteRequests.map((site) => (
              <li key={site.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  {site.organizationName} · {site.name} ·{' '}
                  {site.linkStatus === 'pending' ? 'Waiting for you' : site.linkStatus === 'accepted' ? 'Linked' : 'Declined'}
                </span>
                {site.linkStatus === 'pending' ? (
                  <span className="flex gap-3">
                    <button type="button" className="text-teal-800 underline" onClick={() => void decideSite(site.id, 'accept')}>
                      Accept
                    </button>
                    <button type="button" className="text-red-700 underline" onClick={() => void decideSite(site.id, 'decline')}>
                      Decline
                    </button>
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="mb-8">
        <h3 className="mb-2 font-semibold">Due and booked</h3>
        <ul className="divide-y text-sm">
          {dues.map((due) => (
            <li key={due.id} className="flex items-center justify-between py-2">
              <span>{due.displayName || due.employeeNumber} · {due.plan} · {due.dueOn} · {due.status}</span>
              <button type="button" className="text-teal-800 underline" onClick={() => {
                  setEmployeeId(due.employeeId);
                  setDraftId(null);
                }}>
                Open
              </button>
            </li>
          ))}
          {dues.length === 0 ? <li className="py-2 text-slate-500">No medicals are due for this clinic.</li> : null}
        </ul>
      </section>

      <section className="mb-8 grid gap-6 lg:grid-cols-2">
        <form className="space-y-2" onSubmit={(event) => void draftAndSign(event)}>
          <h3 className="font-semibold">Certificate of fitness</h3>
          <input className={inputClass} placeholder="Employee id" value={employeeId} onChange={(event) => { setEmployeeId(event.target.value); setDraftId(null); }} />
          <select className={inputClass} value={outcome} onChange={(event) => setOutcome(event.target.value)}>
            <option value="fit">Fit</option>
            <option value="fit_with_restrictions">Fit with restrictions</option>
            <option value="unfit">Unfit</option>
          </select>
          <textarea className={inputClass} placeholder="Restrictions for work" value={restrictions} onChange={(event) => setRestrictions(event.target.value)} />
          <input className={inputClass} type="date" value={validUntil} onChange={(event) => setValidUntil(event.target.value)} required />
          <button className="rounded-lg bg-teal-800 px-3 py-2 text-sm text-white" type="submit">Sign and release</button>
          <div className="flex gap-2">
            <button type="button" className="text-sm underline" onClick={() => void addCase('restricted_duty')}>Open restricted duty</button>
            <button type="button" className="text-sm underline" onClick={() => void addCase('return_to_work')}>Open return to work</button>
          </div>
        </form>

        <form className="space-y-2" onSubmit={(event) => void addIncident(event)}>
          <h3 className="font-semibold">Incident</h3>
          <select className={inputClass} name="kind" defaultValue="injury">
            <option value="injury">Injury on duty</option>
            <option value="disease">Occupational disease</option>
          </select>
          <input className={inputClass} type="date" name="occurredOn" required />
          <input className={inputClass} name="site" placeholder="Site" />
          <textarea className={inputClass} name="narrative" placeholder="Narrative for the clinic report" />
          <button className="rounded-lg border px-3 py-2 text-sm" type="submit">Save and print report</button>
        </form>
      </section>

      <section className="mb-8 grid gap-6 lg:grid-cols-2">
        <StockPanel base={base} items={stock} onChanged={() => void load()} />
        <AssetPanel base={base} assets={assets} onChanged={() => void load()} />
      </section>
    </PageShell>
  );
}

function StockPanel({ base, items, onChanged }: { base: string; items: StockItem[]; onChanged: () => void }) {
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('1');

  return (
    <div>
      <h3 className="mb-2 font-semibold">Dispensary stock</h3>
      <ul className="mb-2 text-sm">
        {items.map((item) => (
          <li key={item.id} className="flex justify-between py-1">
            <span>{item.name} · {item.quantityOnHand} {item.unit}</span>
            <button
              type="button"
              className="underline"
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
        <input className={inputClass} placeholder="Item" value={name} onChange={(event) => setName(event.target.value)} />
        <input className="w-20 rounded-lg border px-2 py-2 text-sm" value={quantity} onChange={(event) => setQuantity(event.target.value)} />
        <button className="text-sm underline" type="submit">Add</button>
      </form>
    </div>
  );
}

function AssetPanel({ base, assets, onChanged }: { base: string; assets: AssetRow[]; onChanged: () => void }) {
  const [name, setName] = useState('');
  const [nextServiceOn, setNextServiceOn] = useState('');

  return (
    <div>
      <h3 className="mb-2 font-semibold">Equipment</h3>
      <ul className="mb-2 text-sm">
        {assets.map((asset) => (
          <li key={asset.id} className="py-1">{asset.name} · {asset.site} · next service {asset.nextServiceOn || 'not set'}</li>
        ))}
      </ul>
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void djangoRequest(`${base}/assets/`, { method: 'POST', body: { name, nextServiceOn } }).then(() => {
            setName('');
            onChanged();
          });
        }}
      >
        <input className={inputClass} placeholder="Asset" value={name} onChange={(event) => setName(event.target.value)} />
        <input className="rounded-lg border px-2 py-2 text-sm" type="date" value={nextServiceOn} onChange={(event) => setNextServiceOn(event.target.value)} />
        <button className="text-sm underline" type="submit">Add</button>
      </form>
    </div>
  );
}

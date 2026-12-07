import React from 'react';
import { Link } from 'react-router-dom';
import { Building2, Hospital, UserRound, type LucideIcon } from 'lucide-react';
import { useAuth } from '../hooks/AuthContext';
import { djangoAccessToken } from '../services/djangoApiService';
import { switchStatusLabel } from '../lib/claimSwitch';
import {
  isPracticeType,
  missingDependencies,
  moduleIsAdded,
  modulesForType,
  optionalOffCount,
  type ExplorerModule,
  type PracticeType,
} from '../lib/moduleExplorer';

type ModuleCard = ExplorerModule;

type TabId = 'optional' | 'clinic' | 'connected' | 'finance' | 'public_health' | 'hospital' | 'core';

function apiBase(): string {
  return (process.env.REACT_APP_ANIXI_API_URL || '').replace(/\/$/, '');
}

const TABS: { id: TabId; label: string }[] = [
  { id: 'optional', label: 'You can add' },
  { id: 'clinic', label: 'Clinic' },
  { id: 'connected', label: 'Ayah & video' },
  { id: 'finance', label: 'Money' },
  { id: 'public_health', label: 'Public health' },
  { id: 'hospital', label: 'Hospital' },
  { id: 'core', label: 'Always on' },
];

const PRACTICE_TYPES: { id: PracticeType; title: string; detail: string; icon: LucideIcon }[] = [
  {
    id: 'solo',
    title: 'Solo practice',
    detail: 'Front desk, labs, reports, e-prescribing, and video.',
    icon: UserRound,
  },
  {
    id: 'clinic',
    title: 'Clinic',
    detail: 'The solo set, plus claims, chronic care, and Ayah for clinicians.',
    icon: Building2,
  },
  {
    id: 'hospital',
    title: 'Hospital',
    detail: 'The clinic set, plus wards, theatre, emergency, and discharge.',
    icon: Hospital,
  },
];

function statusLabel(item: ModuleCard): string {
  if (item.required) return 'Always on';
  if (item.hasScreens === false) return 'Coming soon';
  if (item.status === 'needs_setup') return 'Needs setup';
  if (item.status === 'active') return 'On';
  return 'Not added';
}

export default function ClinicModulesPage() {
  const { practiceSession, refreshPracticeSession, isAuthenticated } = useAuth();
  const practiceId = practiceSession?.practice?.id;
  const practiceOrg = practiceSession?.practice?.orgType;
  const [modules, setModules] = React.useState<ModuleCard[]>([]);
  const [pickedType, setPickedType] = React.useState<PracticeType | null>(null);
  const viewType: PracticeType = pickedType ?? (isPracticeType(practiceOrg) ? practiceOrg : 'clinic');
  const [tab, setTab] = React.useState<TabId>('optional');
  const [query, setQuery] = React.useState('');
  const [message, setMessage] = React.useState('');
  const [messageOk, setMessageOk] = React.useState(true);
  const [busyKey, setBusyKey] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);

  const load = React.useCallback(async () => {
    const base = apiBase();
    if (!isAuthenticated || !practiceId || !base) {
      setLoading(false);
      return;
    }
    try {
      const token = await djangoAccessToken();
      const res = await fetch(`${base}/api/v1/facility/${practiceId}/modules/`, {
        headers: { Authorization: `Bearer ${token}`, 'X-Client': 'doctor-web' },
      });
      const json = await res.json();
      if (json.success) setModules(json.data.modules || []);
    } catch {
      // Canceling account deletion or going back can remount this page before tokens settle.
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, practiceId]);

  React.useEffect(() => {
    void load();
  }, [load]);

  React.useEffect(() => {
    if (viewType !== 'hospital' && tab === 'hospital') setTab('optional');
  }, [viewType, tab]);

  async function act(action: string, key?: string, settings?: Record<string, unknown>) {
    const base = apiBase();
    if (!practiceId || !base) return;
    setBusyKey(key || action);
    setMessage('');
    try {
      const token = await djangoAccessToken();
      const res = await fetch(`${base}/api/v1/facility/${practiceId}/modules/`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          'X-Client': 'doctor-web',
        },
        body: JSON.stringify({ action, key, settings }),
      });
      const json = await res.json();
      setMessageOk(Boolean(json.success));
      setMessage(
        json.success
          ? json.data?.modules
            ? 'Saved. Turning a module off keeps the records and hides it from the menu.'
            : 'Saved.'
          : json.error || 'Could not save.',
      );
      if (json.success) await Promise.all([load(), refreshPracticeSession()]);
    } finally {
      setBusyKey(null);
    }
  }

  const counts = React.useMemo(() => {
    const tally: Record<string, number> = {};
    for (const item of TABS) {
      if (item.id === 'optional') {
        tally.optional = optionalOffCount(modules, viewType);
        continue;
      }
      const groups = modulesForType(modules, viewType, item.id);
      tally[item.id] = groups.suggested.length + groups.more.length;
    }
    return tally;
  }, [modules, viewType]);

  const searched = modules.filter((item) => {
    const needle = query.trim().toLowerCase();
    if (!needle) return true;
    return `${item.name} ${item.summary ?? ''}`.toLowerCase().includes(needle);
  });
  const groups = modulesForType(searched, viewType, tab);
  const visible = [
    { title: `Suggested for ${PRACTICE_TYPES.find((item) => item.id === viewType)?.title.toLowerCase()}`, items: groups.suggested },
    { title: tab === 'core' ? '' : 'More you can add', items: groups.more },
  ].filter((group) => group.items.length > 0);
  const tabs = TABS.filter((item) => item.id !== 'hospital' || viewType === 'hospital');

  return (
    <div className="mx-auto max-w-6xl space-y-4 px-4 py-5 pb-12 sm:px-6 lg:px-8">
      <section className="rounded-xl border border-[#e1e7ef] bg-white p-3 shadow-sm sm:p-3.5">
        <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3">
          <h2 className="text-xs font-semibold text-[#1a4d4d]">Browse by practice type</h2>
          <p className="text-[11px] leading-snug text-[#65758b] sm:max-w-md sm:text-right">
            Switching type only changes this list. A module is added when you click Add to clinic.
          </p>
        </div>
        <div className="mt-2 grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Practice type">
          {PRACTICE_TYPES.map((type) => {
            const Icon = type.icon;
            const selected = viewType === type.id;
            return (
              <label
                key={type.id}
                className={`group relative cursor-pointer overflow-hidden rounded-xl border p-2.5 text-left transition duration-200 ease-out hover:-translate-y-0.5 hover:shadow-md hover:shadow-[#425950]/8 ${
                  selected ? 'border-anixi-green bg-[#f3f7ef]' : 'border-[#e1e7ef] bg-white hover:border-anixi-green'
                }`}
              >
                <input
                  type="radio"
                  name="practiceTypeView"
                  className="sr-only"
                  checked={selected}
                  onChange={() => setPickedType(type.id)}
                />
                <span className="relative flex items-start gap-2">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#f1f5f3] text-[#65758b] transition duration-200 group-hover:bg-anixi-green/15 group-hover:text-anixi-green">
                    <Icon className="h-4 w-4" strokeWidth={1.75} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-semibold text-[#1a4d4d]">{type.title}</span>
                    <span className="mt-0.5 block text-[11px] leading-snug text-[#65758b] line-clamp-2">
                      {type.detail}
                    </span>
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </section>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div role="tablist" aria-label="Module groups" className="flex gap-1 overflow-x-auto pb-1">
          {tabs.map((item) => {
            const selected = tab === item.id;
            const count = counts[item.id] || 0;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setTab(item.id)}
                className={`shrink-0 rounded-full px-3.5 py-2 text-sm font-medium transition ${
                  selected
                    ? 'bg-[#425950] text-white shadow-sm'
                    : 'bg-white text-[#344256] ring-1 ring-[#e1e7ef] hover:bg-[#f7faf6]'
                }`}
              >
                {item.label}
                <span className={`ml-1.5 text-xs ${selected ? 'text-white/80' : 'text-[#65758b]'}`}>{count}</span>
              </button>
            );
          })}
        </div>
        <label className="relative block w-full sm:w-64">
          <span className="sr-only">Search modules</span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search modules"
            className="w-full rounded-xl border border-[#e1e7ef] bg-white px-3 py-2 text-sm text-[#344256] outline-none ring-[#425950] placeholder:text-[#94a3b8] focus:ring-2"
          />
        </label>
      </div>

      {message ? (
        <p
          role="status"
          className={`rounded-xl border px-4 py-3 text-sm ${
            messageOk
              ? 'border-[#c5d9cc] bg-[#f3f7ef] text-[#1a4d4d]'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          {message}
        </p>
      ) : null}

      {loading ? (
        <p className="text-sm text-[#65758b]">Loading modules…</p>
      ) : visible.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-[#e1e7ef] bg-white px-4 py-10 text-center text-sm text-[#65758b]">
          Nothing in this group matches that search.
        </p>
      ) : (
        <div className="space-y-5">
          {visible.map((group) => (
            <section key={group.title || 'modules'} className="space-y-2">
              {group.title ? (
                <h2 className="text-xs font-semibold text-[#1a4d4d]">{group.title}</h2>
              ) : null}
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {group.items.map((item) => {
                  const on = moduleIsAdded(item);
                  const pending = busyKey === item.key;
                  const soon = item.hasScreens === false;
                  const alsoAdds = on ? [] : missingDependencies(modules, item.key);
                  return (
                    <article
                      key={item.key}
                      aria-label={item.name}
                      className={`flex flex-col rounded-xl border bg-white p-3 shadow-sm transition duration-200 ease-out hover:-translate-y-0.5 hover:shadow-md hover:shadow-[#425950]/5 ${
                        on && !item.required ? 'border-[#c5d9cc] hover:border-[#9fbfaa]' : 'border-[#e1e7ef] hover:border-[#c5d4cc]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-semibold leading-snug text-[#1a4d4d]">{item.name}</h3>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                            item.required
                              ? 'bg-[#f3f7ef] text-[#425950]'
                              : on
                                ? 'bg-[#425950] text-white'
                                : 'bg-[#f1f5f9] text-[#65758b]'
                          }`}
                        >
                          {statusLabel(item)}
                        </span>
                      </div>
                      <p className="mt-1.5 flex-1 text-xs leading-snug text-[#65758b] line-clamp-3">{item.summary}</p>
                      {on && item.key === 'claims' ? (
                        <ClaimsSwitch
                          item={item}
                          busy={busyKey !== null}
                          onSave={(settings) => void act('switch', item.key, settings)}
                        />
                      ) : null}
                      {on && item.status === 'needs_setup' && item.key !== 'claims' ? (
                        <ModuleSetup
                          practiceId={practiceId}
                          item={item}
                          busy={busyKey !== null}
                          onSave={(settings) => void act(item.key === 'dhis2' ? 'dhis2' : 'ready', item.key, settings)}
                          onTest={() => void act('test', item.key)}
                        />
                      ) : null}
                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        {item.required ? (
                          <p className="text-[11px] font-medium text-[#425950]">Included with every clinic</p>
                        ) : soon && !on ? (
                          <p className="text-[11px] font-medium text-[#65758b]">Coming soon</p>
                        ) : (
                          <>
                            {on && item.key === 'nursing_agency' ? (
                              <Link
                                to="/clinic/nursing"
                                className="text-xs font-semibold text-[#425950] underline-offset-2 hover:underline"
                              >
                                Open nursing
                              </Link>
                            ) : null}
                            <button
                              type="button"
                              disabled={busyKey !== null}
                              onClick={() => void act(on ? 'disable' : 'enable', item.key)}
                              className={
                                on
                                  ? 'btn-secondary !px-3 !py-1.5 !text-xs disabled:opacity-60'
                                  : 'btn-primary !px-3 !py-1.5 !text-xs disabled:opacity-60'
                              }
                            >
                              {pending ? 'Saving…' : on ? 'Remove from clinic' : 'Add to clinic'}
                            </button>
                            {alsoAdds.length > 0 ? (
                              <p className="w-full text-[11px] text-[#65758b]">
                                Also adds: {alsoAdds.map((dependency) => dependency.name).join(', ')}
                              </p>
                            ) : null}
                          </>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

function ModuleSetup({
  practiceId,
  item,
  busy,
  onSave,
  onTest,
}: {
  practiceId?: string;
  item: ModuleCard;
  busy: boolean;
  onSave: (settings: Record<string, unknown>) => void;
  onTest: () => void;
}) {
  const [consent, setConsent] = React.useState(false);
  const [counts, setCounts] = React.useState<{ optedIn?: number; messagesLast7Days?: number; serverConfigured?: boolean } | null>(null);
  React.useEffect(() => {
    if (item.key !== 'whatsapp_ayah' || !practiceId) return;
    let cancelled = false;
    void (async () => {
      try {
        const token = await djangoAccessToken();
        const res = await fetch(`${apiBase()}/api/v1/facility/${practiceId}/modules/`, {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'X-Client': 'doctor-web' },
          body: JSON.stringify({ action: 'inspect', key: 'whatsapp_ayah' }),
        });
        const json = await res.json();
        if (!cancelled && json.success) setCounts(json.data);
      } catch {
        // Session may be unavailable during navigation; setup counts are optional.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [item.key, practiceId]);
  const [pacsUrl, setPacsUrl] = React.useState(String(item.settings?.pacsUrl || ''));
  const [dhisUrl, setDhisUrl] = React.useState(String(item.settings?.serverUrl || ''));
  const [dhisUser, setDhisUser] = React.useState(String(item.settings?.username || ''));
  const [dhisSecret, setDhisSecret] = React.useState('');
  const field = 'mt-1 w-full rounded-lg border border-[#e1e7ef] px-3 py-2 text-sm';

  if (item.key === 'whatsapp_ayah') {
    return (
      <div className="mt-3 space-y-2 rounded-xl bg-[#f7faf6] p-3 text-sm text-[#344256]">
        <p>Finish setup once the clinic agrees to the consent message Ayah sends on WhatsApp.</p>
        {counts ? (
          <p className="text-xs text-[#65758b]">
            {counts.serverConfigured ? 'Server is configured.' : 'Server WhatsApp settings are missing.'}
            {typeof counts.optedIn === 'number' ? ` ${counts.optedIn} Patients have opted in.` : ''}
            {typeof counts.messagesLast7Days === 'number' ? ` ${counts.messagesLast7Days} messages in the last 7 days.` : ''}
          </p>
        ) : null}
        <label className="flex items-start gap-2">
          <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} />
          <span>The clinic confirms the consent wording.</span>
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy || !consent} className="btn-primary !px-3 disabled:opacity-60" onClick={() => onSave({ consentConfirmed: true })}>
            Finish setup
          </button>
          <button type="button" disabled={busy} className="btn-secondary !px-3 disabled:opacity-60" onClick={onTest}>
            Send a test to my phone
          </button>
        </div>
      </div>
    );
  }
  if (item.key === 'imaging') {
    return (
      <form className="mt-3 space-y-2" onSubmit={(event) => { event.preventDefault(); onSave({ pacsUrl }); }}>
        <label className="block text-xs font-medium text-[#65758b]">Picture archive address
          <input className={field} value={pacsUrl} onChange={(event) => setPacsUrl(event.target.value)} placeholder="https://pacs.example" />
        </label>
        <button type="submit" disabled={busy || !pacsUrl.trim()} className="btn-primary !px-3 disabled:opacity-60">Finish setup</button>
      </form>
    );
  }
  if (item.key === 'dhis2') {
    return (
      <form className="mt-3 space-y-2" onSubmit={(event) => { event.preventDefault(); onSave({ serverUrl: dhisUrl, username: dhisUser, secret: dhisSecret }); }}>
        <label className="block text-xs font-medium text-[#65758b]">DHIS2 server
          <input className={field} value={dhisUrl} onChange={(event) => setDhisUrl(event.target.value)} placeholder="https://dhis.example" />
        </label>
        <label className="block text-xs font-medium text-[#65758b]">Username
          <input className={field} value={dhisUser} onChange={(event) => setDhisUser(event.target.value)} />
        </label>
        <label className="block text-xs font-medium text-[#65758b]">Password
          <input className={field} type="password" value={dhisSecret} onChange={(event) => setDhisSecret(event.target.value)} autoComplete="new-password" />
        </label>
        <button type="submit" disabled={busy || !dhisUrl.trim()} className="btn-primary !px-3 disabled:opacity-60">Save server</button>
      </form>
    );
  }
  return null;
}

const SWITCH_PROVIDERS = [
  { id: 'healthbridge', label: 'Healthbridge' },
  { id: 'medikredit', label: 'MediKredit' },
  { id: 'switchon', label: 'SwitchOn' },
];

function ClaimsSwitch({
  item,
  busy,
  onSave,
}: {
  item: ModuleCard;
  busy: boolean;
  onSave: (settings: Record<string, unknown>) => void;
}) {
  const [provider, setProvider] = React.useState(String(item.settings?.provider || 'healthbridge'));
  const [bhfNumber, setBhfNumber] = React.useState(String(item.settings?.bhfNumber || ''));
  const [accountNumber, setAccountNumber] = React.useState(String(item.settings?.accountNumber || ''));
  const [secret, setSecret] = React.useState('');
  const status = String(item.settings?.status || 'not_connected');
  const field = 'mt-1 w-full rounded-lg border border-[#e1e7ef] px-3 py-2 text-sm';
  return (
    <form
      className="mt-3 space-y-2 rounded-xl bg-[#f7faf6] p-3"
      onSubmit={(event) => {
        event.preventDefault();
        onSave({ provider, bhfNumber, accountNumber, secret });
      }}
    >
      <p className="text-xs font-semibold text-[#1a4d4d]">Electronic switch</p>
      <p className="text-xs text-[#65758b]">
        Claims still go out as a pack you export. A switch sends them only after that provider's contract is connected.
      </p>
      <p className="text-xs font-medium text-[#344256]">Status: {switchStatusLabel(status)}</p>
      {item.settings?.lastError ? <p className="text-xs text-[#65758b]">{String(item.settings.lastError)}</p> : null}
      <label className="block text-xs font-medium text-[#65758b]">Provider
        <select className={field} value={provider} onChange={(event) => setProvider(event.target.value)}>
          {SWITCH_PROVIDERS.map((option) => (
            <option key={option.id} value={option.id}>{option.label}</option>
          ))}
        </select>
      </label>
      <label className="block text-xs font-medium text-[#65758b]">Practice number (BHF)
        <input className={field} value={bhfNumber} onChange={(event) => setBhfNumber(event.target.value)} />
      </label>
      <label className="block text-xs font-medium text-[#65758b]">Switch account number
        <input className={field} value={accountNumber} onChange={(event) => setAccountNumber(event.target.value)} />
      </label>
      <label className="block text-xs font-medium text-[#65758b]">Switch password
        <input className={field} type="password" value={secret} onChange={(event) => setSecret(event.target.value)} autoComplete="new-password" />
      </label>
      <button type="submit" disabled={busy || !bhfNumber.trim() || !accountNumber.trim()} className="btn-primary !px-3 disabled:opacity-60">
        Save switch
      </button>
    </form>
  );
}

import React from 'react';
import { useAuth } from '../hooks/AuthContext';
import { djangoAccessToken } from '../services/djangoApiService';

type ModuleCard = {
  key: string;
  name: string;
  summary: string;
  category: string;
  required: boolean;
  status: string;
  needsSetup: boolean;
};

const API_BASE = (process.env.REACT_APP_ANIXI_API_URL || '').replace(/\/$/, '');

export default function ClinicModulesPage() {
  const { practiceSession } = useAuth();
  const practiceId = practiceSession?.practice?.id;
  const [modules, setModules] = React.useState<ModuleCard[]>([]);
  const [message, setMessage] = React.useState('');

  const load = React.useCallback(async () => {
    if (!practiceId || !API_BASE) return;
    const token = await djangoAccessToken();
    const res = await fetch(`${API_BASE}/api/v1/facility/${practiceId}/modules/`, {
      headers: { Authorization: `Bearer ${token}`, 'X-Client': 'doctor-web' },
    });
    const json = await res.json();
    if (json.success) setModules(json.data.modules || []);
  }, [practiceId]);

  React.useEffect(() => {
    void load();
  }, [load]);

  async function act(action: string, key?: string, preset?: string) {
    if (!practiceId) return;
    const token = await djangoAccessToken();
    const res = await fetch(`${API_BASE}/api/v1/facility/${practiceId}/modules/`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'X-Client': 'doctor-web',
      },
      body: JSON.stringify({ action, key, preset }),
    });
    const json = await res.json();
    setMessage(json.success ? 'Saved. Turning a module off keeps the records and stops new entries.' : json.error || 'Could not save.');
    await load();
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Modules</h1>
        <p className="mt-1 text-sm text-slate-600">
          Choose what this clinic uses. Core modules stay on. Optional modules can wait until a partner or a credential is ready.
        </p>
      </div>
      <div className="flex gap-2">
        {['solo', 'clinic', 'hospital'].map((preset) => (
          <button
            key={preset}
            type="button"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm capitalize"
            onClick={() => void act('preset', undefined, preset)}
          >
            {preset} preset
          </button>
        ))}
      </div>
      {message ? <p className="text-sm text-slate-700">{message}</p> : null}
      <div className="grid gap-3 md:grid-cols-2">
        {modules.map((item) => (
          <article key={item.key} className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-medium text-slate-900">{item.name}</h2>
                <p className="mt-1 text-sm text-slate-600">{item.summary}</p>
              </div>
              <span className="text-xs uppercase tracking-wide text-slate-500">{item.status}</span>
            </div>
            <p className="mt-2 text-xs text-slate-500">{item.category}{item.needsSetup ? ' · needs setup' : ''}</p>
            {!item.required ? (
              <button
                type="button"
                className="mt-3 text-sm font-medium text-teal-700"
                onClick={() => void act(item.status === 'off' ? 'enable' : 'disable', item.key)}
              >
                {item.status === 'off' ? 'Turn on' : 'Turn off'}
              </button>
            ) : (
              <p className="mt-3 text-xs text-slate-500">Always on</p>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}

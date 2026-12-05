import React, { useEffect, useState } from 'react';
import { djangoRequest } from '../../services/djangoApiService';

type MfaStatus = { enabled: boolean; canEnrol: boolean; required: boolean; recoveryCodesLeft: number };

const buttonClass =
  'rounded-full bg-[#1a4d4d] px-5 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60';
const inputClass = 'mt-1 w-full max-w-xs rounded-lg border border-slate-200 px-3 py-2 text-sm';

function message(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

/** Two-step sign-in for the signed-in staff member. Hidden for accounts that cannot enrol yet. */
export default function TwoStepSignInCard() {
  const [status, setStatus] = useState<MfaStatus | null>(null);
  const [setup, setSetup] = useState<{ secret: string; otpauthUri: string } | null>(null);
  const [code, setCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    try {
      setStatus(await djangoRequest<MfaStatus>('/api/v1/auth/mfa/'));
    } catch {
      setStatus(null);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await work();
    } catch (err) {
      setError(message(err, 'That did not work. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  if (!status || !status.canEnrol) return null;

  return (
    <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6" aria-labelledby="two-step-heading">
      <h2 id="two-step-heading" className="text-base font-semibold text-slate-900">
        Two-step sign-in
      </h2>
      <p className="mt-1 text-sm text-slate-600">
        After your password, Anixi asks for a code from an authenticator app on your phone.
      </p>
      {error ? <p className="mt-3 text-sm text-red-700" role="alert">{error}</p> : null}

      {status.enabled ? (
        <div className="mt-4">
          <p className="text-sm text-slate-700">On. {status.recoveryCodesLeft} recovery codes left.</p>
          <label className="mt-3 block text-sm text-slate-700">
            To turn it off, enter a current code or a recovery code
            <input className={inputClass} autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} />
          </label>
          <button
            type="button"
            className={`${buttonClass} mt-3`}
            disabled={busy || !code.trim()}
            onClick={() =>
              void run(async () => {
                await djangoRequest('/api/v1/auth/mfa/disable/', { method: 'POST', body: { code: code.trim() } });
                setCode('');
                setRecoveryCodes([]);
                await load();
              })
            }
          >
            Turn off
          </button>
        </div>
      ) : setup ? (
        <div className="mt-4">
          <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-700">
            <li>In your authenticator app, add an account and choose to enter a setup key.</li>
            <li>
              Key (time based): <code className="font-mono">{setup.secret.replace(/(.{4})/g, '$1 ').trim()}</code>
            </li>
            <li>
              On your phone you can instead <a className="underline" href={setup.otpauthUri}>open it in the authenticator</a>.
            </li>
          </ol>
          <label className="mt-3 block text-sm text-slate-700">
            6-digit code
            <input
              className={inputClass}
              inputMode="numeric"
              autoComplete="one-time-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </label>
          <button
            type="button"
            className={`${buttonClass} mt-3`}
            disabled={busy || !code.trim()}
            onClick={() =>
              void run(async () => {
                const result = await djangoRequest<{ recoveryCodes: string[] }>('/api/v1/auth/mfa/confirm/', {
                  method: 'POST',
                  body: { code: code.trim() },
                });
                setRecoveryCodes(result.recoveryCodes);
                setSetup(null);
                setCode('');
                await load();
              })
            }
          >
            Turn on
          </button>
        </div>
      ) : (
        <div className="mt-4">
          {status.required ? <p className="mb-2 text-sm text-slate-700">Your role must use two-step sign-in.</p> : null}
          <button
            type="button"
            className={buttonClass}
            disabled={busy}
            onClick={() =>
              void run(async () => {
                setSetup(await djangoRequest<{ secret: string; otpauthUri: string }>('/api/v1/auth/mfa/setup/', { method: 'POST' }));
              })
            }
          >
            Set up
          </button>
        </div>
      )}

      {recoveryCodes.length ? (
        <div className="mt-4 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
          <p>
            <strong>Recovery codes.</strong> Each works once if you lose your phone. They are shown only now.
          </p>
          <ul className="mt-2 grid grid-cols-2 gap-1 font-mono">
            {recoveryCodes.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/AuthContext';

/**
 * A clinic or hospital admin whose clinic could not be loaded. Showing the doctor workspace
 * instead would put an admin account in front of clinical screens, so they wait here.
 */
export const ClinicSessionUnavailable: React.FC = () => {
  const { refreshPracticeSession, logout } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  const retry = async () => {
    setBusy(true);
    try {
      await refreshPracticeSession();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f8fafc] px-4">
      <div className="w-full max-w-md rounded-2xl border border-[#e1e7ef] bg-white p-6 text-center shadow-sm">
        <h1 className="text-lg font-semibold text-[#0E2340]">We could not load your clinic</h1>
        <p className="mt-2 text-sm leading-relaxed text-[#65758b]">
          Your account is a clinic or hospital admin account, so it opens your clinic workspace. Your clinic did not load
          just now. Try again in a moment. If you have not set up your clinic yet, set it up now. If this keeps happening,
          contact Anixi support.
        </p>
        <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={() => void retry()}
            disabled={busy}
            className="rounded-lg bg-anixi-green px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
          >
            {busy ? 'Trying again…' : 'Try again'}
          </button>
          <button
            type="button"
            onClick={() => navigate('/clinic-setup')}
            className="rounded-lg border border-[#e1e7ef] px-4 py-2 text-sm font-semibold text-[#344256]"
          >
            Set up my clinic
          </button>
          <button
            type="button"
            onClick={() => void logout().then(() => navigate('/login'))}
            className="rounded-lg border border-[#e1e7ef] px-4 py-2 text-sm font-semibold text-[#344256]"
          >
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
};

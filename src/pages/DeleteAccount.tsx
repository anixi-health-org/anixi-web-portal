import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useNavigate } from 'react-router-dom';
import { ClinicPanelHeader } from '../components/clinic/ClinicPanelHeader';
import { PageShell } from '../components/page-layout';
import { useNavigateWithFallback } from '../hooks/useNavigateWithFallback';
import { useAuth } from '../hooks/useAuth';
import { usesClinicAdminPortal } from '../lib/doctorAccess';
import { isDjangoAuthOnly } from '../lib/runtimeConfig';
import { djangoDeleteAccount } from '../services/djangoApiService';
import { logoutDoctor } from '../services/authService';

const DeleteAccount: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { user, practiceSession } = useAuth();
  const isClinicAdmin = usesClinicAdminPortal(practiceSession);
  const { navigateBack } = useNavigateWithFallback();
  const navigate = useNavigate();
  const homePath = isClinicAdmin
    ? '/clinic'
    : user?.role === 'caregiver'
      ? '/caregiver'
      : '/dashboard';

  const handleDelete = async () => {
    const confirmed = window.confirm(
      'Are you sure you want to permanently delete your account? Clinical invoices and appointment records may be retained for legal periods as described in our privacy notice.',
    );
    if (!confirmed) return;
    setLoading(true);
    setError(null);
    try {
      if (isDjangoAuthOnly()) {
        await djangoDeleteAccount();
        await logoutDoctor();
        navigate('/login');
        return;
      }

      setError('Firebase account deletion is no longer available. Log in via the Django portal to delete your account.');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to delete.';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <PageShell maxWidth="default">
      <div className="clinic-panel overflow-hidden">
        <ClinicPanelHeader
          eyebrow="Account"
          title="Delete account"
          description="Permanently remove your portal login and profile. This cannot be undone."
        />
        <div className="space-y-5 p-4 sm:p-6">
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
            <p className="font-semibold">POPIA &amp; clinical record retention</p>
            <p className="mt-2 leading-relaxed">
              Invoices, appointment records, and clinical documents linked to patient care may be retained for
              periods required by law, regulation, or legitimate clinical audit — even after your account is
              deleted. See our{' '}
              <Link to="/privacy" className="font-semibold text-anixi-green underline">
                privacy notice
              </Link>{' '}
              for details and how to exercise your POPIA rights.
            </p>
          </div>

          {error ? (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>
          ) : null}

          <div className="flex flex-col gap-3 border-t border-[var(--glass-edge)] pt-5 sm:flex-row sm:items-center">
            <button
              type="button"
              onClick={handleDelete}
              disabled={loading}
              className="inline-flex h-10 items-center justify-center rounded-xl bg-red-600 px-5 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-60"
            >
              {loading ? 'Deleting…' : 'Delete account'}
            </button>
            <button
              type="button"
              onClick={() => navigateBack(homePath)}
              className="inline-flex h-10 items-center justify-center rounded-xl border border-[#e1e7ef] bg-white px-5 text-sm font-semibold text-[#344256] transition hover:border-anixi-green/40 hover:text-anixi-green"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    </PageShell>
  );
};

export default DeleteAccount;

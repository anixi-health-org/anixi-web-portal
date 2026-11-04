import React from 'react';
import { Link } from 'react-router-dom';
import { usePermissions } from '../hooks/usePermissions';
import { PageShell } from './page-layout';
import { glassPanel } from '../lib/portalGlass';
import clsx from 'clsx';

type ClinicOperationalSettingsGateProps = {
  children: React.ReactNode;
};

/** Clinic settings — operational roles only (content creators use the content library). */
export const ClinicOperationalSettingsGate: React.FC<ClinicOperationalSettingsGateProps> = ({
  children,
}) => {
  const { roles, canManageOperationalSettings } = usePermissions();
  const contentCreatorOnly = roles.length === 1 && roles[0] === 'content_creator';
  const allowed = !contentCreatorOnly && canManageOperationalSettings;

  if (allowed) {
    return <>{children}</>;
  }

  return (
    <PageShell maxWidth="full">
      <div className={clsx(glassPanel, 'mx-auto max-w-lg px-6 py-10 text-center')}>
        <h1 className="font-heading text-xl font-semibold text-[#1a4d4d]">Access denied</h1>
        <p className="mt-2 text-sm leading-relaxed text-[#65758b]">
          Clinic settings are limited to owners, managers, and front-desk staff with the right
          permissions. Ask a clinic administrator if you need changes.
        </p>
        <Link
          to="/clinic"
          className="mt-6 inline-flex h-10 items-center rounded-xl bg-anixi-green px-4 text-sm font-semibold text-white transition hover:bg-[#143c3c]"
        >
          Back to overview
        </Link>
      </div>
    </PageShell>
  );
};

import React from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { usePermissions } from '../hooks/usePermissions';
import type { PracticePermissions } from '../types';
import { PageShell } from './page-layout';
import { glassPanel } from '../lib/portalGlass';

type ClinicPermissionGateProps = {
  requires: keyof PracticePermissions;
  /** Active clinic clinicians may open assigned-patient workflows (server enforces scope). */
  allowClinician?: boolean;
  children: React.ReactNode;
};

export const ClinicPermissionGate: React.FC<ClinicPermissionGateProps> = ({
  requires,
  allowClinician = false,
  children,
}) => {
  const { can, isOwner, isAdministrator, isPracticeManager, isClinician } = usePermissions();
  const allowed =
    isOwner ||
    isAdministrator ||
    isPracticeManager ||
    can(requires) ||
    (allowClinician && isClinician);

  if (allowed) {
    return <>{children}</>;
  }

  return (
    <PageShell maxWidth="full">
      <div className={clsx(glassPanel, 'mx-auto max-w-lg px-6 py-10 text-center')}>
        <h1 className="font-heading text-xl font-semibold text-[#1a4d4d]">Access denied</h1>
        <p className="mt-2 text-sm leading-relaxed text-[#65758b]">
          You do not have permission to view this clinic page. Ask a clinic owner or practice
          manager if you need access.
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

import { ArrowsRightLeftIcon } from '@heroicons/react/24/outline';
import clsx from 'clsx';
import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { canSwitchWorkspaces } from '../lib/doctorAccess';

type Workspace = 'clinical' | 'clinic';

/** Shown in the sidebar under the portal name, so the active workspace is always named. */
export const WorkspaceSwitcher: React.FC<{ className?: string }> = ({ className }) => {
  const { practiceSession } = useAuth();
  const location = useLocation();

  if (!canSwitchWorkspaces(practiceSession)) {
    return null;
  }

  const isClinic =
    location.pathname === '/clinic' || location.pathname.startsWith('/clinic/');
  const active: Workspace = isClinic ? 'clinic' : 'clinical';

  const tabs: { id: Workspace; label: string; href: string }[] = [
    { id: 'clinical', label: 'Clinical', href: '/ayah' },
    { id: 'clinic', label: 'Clinic ops', href: '/clinic' },
  ];

  return (
    <div
      className={clsx(
        'flex w-full items-center gap-1 rounded-[10px] border border-white/15 bg-white/10 p-1',
        className,
      )}
      role="group"
      aria-label="Switch workspace"
    >
      <ArrowsRightLeftIcon className="ml-1 h-4 w-4 shrink-0 text-white/70" />
      {tabs.map((tab) => (
        <Link
          key={tab.id}
          to={tab.href}
          className={clsx(
            'flex-1 rounded-[8px] px-2 py-1.5 text-center text-xs font-semibold transition-colors',
            active === tab.id ? 'bg-white text-[#1a4d4d] shadow-sm' : 'text-white/80 hover:text-white',
          )}
          aria-current={active === tab.id ? 'page' : undefined}
        >
          {tab.label}
        </Link>
      ))}
    </div>
  );
};

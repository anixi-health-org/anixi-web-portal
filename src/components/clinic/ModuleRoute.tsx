import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../hooks/AuthContext';
import { moduleScreenVisible } from '../../lib/enabledModules';

type Props = {
  moduleKey: string;
  children: React.ReactNode;
};

/** Hides a screen when this clinic has switched the module off. Reads stay available on the server. */
export function ModuleRoute({ moduleKey, children }: Props) {
  const { practiceSession } = useAuth();
  const modules = practiceSession?.practice?.enabledModules;
  if (moduleScreenVisible(Boolean(practiceSession), modules, moduleKey)) return <>{children}</>;

  return (
    <div className="mx-auto max-w-lg px-6 py-16 text-center">
      <h1 className="text-lg font-semibold text-[#1a4d4d]">This module is off</h1>
      <p className="mt-2 text-sm text-[#65758b]">
        A manager can add it under Modules. Records already saved stay where they are.
      </p>
      <Link
        to="/clinic/settings/modules"
        className="mt-4 inline-flex rounded-full bg-[#425950] px-4 py-2 text-sm font-semibold text-white"
      >
        Open Modules
      </Link>
    </div>
  );
}

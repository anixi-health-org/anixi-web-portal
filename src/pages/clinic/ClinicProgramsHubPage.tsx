import React, { useEffect, useMemo } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { PageHeader, PageShell } from '../../components/page-layout';
import { TabBar, TabPill } from '../../components/ui/TabPill';
import { usePermissions } from '../../hooks/usePermissions';
import ScreeningDaysPage from '../ScreeningDaysPage';
import ContentLibraryPage from '../ContentLibraryPage';

export type ProgramsTab = 'screenings' | 'content';

function parseTab(value: string | null): ProgramsTab | null {
  if (value === 'screenings' || value === 'content') return value;
  return null;
}

export const ClinicProgramsHubPage: React.FC = () => {
  const { can, isOwner, isPracticeManager, roles } = usePermissions();
  const [searchParams, setSearchParams] = useSearchParams();

  const contentCreatorOnly = roles.length === 1 && roles[0] === 'content_creator';

  const availableTabs = useMemo(() => {
    if (contentCreatorOnly) {
      return [{ id: 'content' as const, label: 'Content library' }];
    }
    const tabs: { id: ProgramsTab; label: string }[] = [];
    if (isOwner || isPracticeManager || can('manageAppointments')) {
      tabs.push({ id: 'screenings', label: 'Screening days' });
    }
    // Same rule as the server: owners, and anyone with the content permission (administrators have it).
    if (isOwner || can('manageContent')) {
      tabs.push({ id: 'content', label: 'Content library' });
    }
    return tabs;
  }, [can, contentCreatorOnly, isOwner, isPracticeManager]);

  const requested = parseTab(searchParams.get('tab'));
  const activeTab =
    requested && availableTabs.some((t) => t.id === requested)
      ? requested
      : (availableTabs[0]?.id ?? 'screenings');

  useEffect(() => {
    if (requested === activeTab) return;
    setSearchParams({ tab: activeTab }, { replace: true });
  }, [activeTab, requested, setSearchParams]);

  const setTab = (id: ProgramsTab) => {
    setSearchParams({ tab: id }, { replace: true });
  };

  if (availableTabs.length === 0) {
    return <Navigate to="/clinic" replace />;
  }

  return (
    <PageShell maxWidth="full" className="py-6 sm:py-8">
      <PageHeader
        title="Screening & programs"
        description="Corporate screening days and community content for patients."
      />

      <TabBar className="mb-6">
        {availableTabs.map((tab) => (
          <TabPill
            key={tab.id}
            active={activeTab === tab.id}
            onClick={() => setTab(tab.id)}
            className="rounded-[10px]"
          >
            {tab.label}
          </TabPill>
        ))}
      </TabBar>

      <div className="min-w-0">
        {activeTab === 'screenings' ? <ScreeningDaysPage embedded /> : null}
        {activeTab === 'content' ? (
          contentCreatorOnly || isOwner || can('manageContent') ? (
            <ContentLibraryPage embedded />
          ) : (
            <p className="text-sm text-[#65758b]">You do not have permission to manage community content.</p>
          )
        ) : null}
      </div>
    </PageShell>
  );
};

export default ClinicProgramsHubPage;

import React, { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PageHeader, PageShell } from '../../components/page-layout';
import { AskAyahPageButton } from '../../components/ayah/AskAyahPageButton';
import { BILLING_CODES_PROMPT } from '../../lib/ayahPagePrompts';
import { TabBar, TabPill } from '../../components/ui/TabPill';
import { ClinicAdminInvoicesPage } from './ClinicAdminInvoicesPage';
import { useAuth } from '../../hooks/AuthContext';
import { moduleIsOn } from '../../lib/enabledModules';
import { ClinicAdminClaimsPage } from './ClinicAdminClaimsPage';

export type BillingTab = 'invoices' | 'claims';

const TABS: { id: BillingTab; label: string }[] = [
  { id: 'invoices', label: 'Invoices' },
  { id: 'claims', label: 'Claims' },
];

function parseTab(value: string | null): BillingTab | null {
  if (value === 'invoices' || value === 'claims') return value;
  return null;
}

export const ClinicBillingHubPage: React.FC = () => {
  const { practiceSession } = useAuth();
  const claimsOn = moduleIsOn(practiceSession?.practice?.enabledModules, 'claims');
  const tabs = claimsOn ? TABS : TABS.filter((tab) => tab.id !== 'claims');
  const [searchParams, setSearchParams] = useSearchParams();
  const requested = parseTab(searchParams.get('tab'));
  const activeTab = requested === 'claims' && !claimsOn ? 'invoices' : requested ?? 'invoices';

  useEffect(() => {
    if (requested === activeTab) return;
    setSearchParams({ tab: activeTab }, { replace: true });
  }, [activeTab, requested, setSearchParams]);

  const setTab = (id: BillingTab) => {
    setSearchParams({ tab: id }, { replace: true });
  };

  return (
    <PageShell maxWidth="full" className="py-6 sm:py-8">
      <PageHeader
        title="Invoices & claims"
        description="Bill patients at the clinic and prepare medical aid claim packs from those invoices."
        actions={
          <AskAyahPageButton prompt={BILLING_CODES_PROMPT} />
        }
      />

      <TabBar className="mb-6">
        {tabs.map((tab) => (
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
        {activeTab === 'invoices' ? <ClinicAdminInvoicesPage embedded /> : null}
        {activeTab === 'claims' ? <ClinicAdminClaimsPage embedded /> : null}
      </div>
    </PageShell>
  );
};

export default ClinicBillingHubPage;

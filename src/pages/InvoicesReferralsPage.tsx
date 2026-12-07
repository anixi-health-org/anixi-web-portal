import React, { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ClinicPanelHeader } from '../components/clinic/ClinicPanelHeader';
import { PageShell } from '../components/page-layout';
import { TabBar, TabPill } from '../components/ui/TabPill';
import { useAuth } from '../hooks/useAuth';
import { InvoicesTab } from './InvoicesPage';
import { ReferralsTab } from './ReferralsPage';

type MainTab = 'invoices' | 'referrals';

export default function InvoicesReferralsPage() {
  const { practiceSession } = useAuth();
  const practiceId = practiceSession?.practice?.id;
  const [searchParams, setSearchParams] = useSearchParams();

  const requestedReferrals = searchParams.get('tab') === 'referrals';
  const tab: MainTab =
    requestedReferrals && practiceId ? 'referrals' : 'invoices';

  const setTab = useCallback(
    (next: MainTab) => {
      setSearchParams(
        (prev) => {
          const params = new URLSearchParams(prev);
          if (next === 'referrals') params.set('tab', 'referrals');
          else params.delete('tab');
          return params;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  return (
    <PageShell maxWidth="wide">
      <div className="clinic-panel flex min-h-0 flex-col overflow-hidden">
        <ClinicPanelHeader
          eyebrow="Practice"
          title={tab === 'invoices' ? 'Invoices' : 'Referrals'}
          description={
            tab === 'referrals'
              ? 'Follow-ups you sent a patient to. Bills stay on Invoices.'
              : undefined
          }
        />
        <div className="flex shrink-0 justify-center border-b border-[var(--glass-edge)] px-4 py-2.5 sm:px-5">
          <TabBar className="w-full max-w-md">
            <TabPill
              active={tab === 'invoices'}
              onClick={() => setTab('invoices')}
              className="min-w-[7.5rem] px-6 sm:min-w-[8.5rem] sm:px-8"
            >
              Invoices
            </TabPill>
            {practiceId ? (
              <TabPill
                active={tab === 'referrals'}
                onClick={() => setTab('referrals')}
                className="min-w-[7.5rem] px-6 sm:min-w-[8.5rem] sm:px-8"
              >
                Referrals
              </TabPill>
            ) : null}
          </TabBar>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
          {tab === 'invoices' ? <InvoicesTab /> : <ReferralsTab />}
        </div>
      </div>
    </PageShell>
  );
}

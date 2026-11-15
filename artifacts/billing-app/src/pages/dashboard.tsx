import { useState } from 'react';
import { useGetInvoiceStats, useListCompanies } from '@workspace/api-client-react';
import { Layout } from '@/components/layout';
import { DashboardView } from '@/components/dashboard/dashboard-view';

export default function Dashboard() {
  const [org, setOrg] = useState('');
  const companiesQ = useListCompanies();
  const statsQ = useGetInvoiceStats(org ? { organization: org } : undefined);
  // Cached data from an earlier deployment may not yet contain the new analytics.
  const statsReady = !!statsQ.data
    && Array.isArray(statsQ.data.monthlyBilling)
    && Array.isArray(statsQ.data.companySummaries)
    && Array.isArray(statsQ.data.topCustomers);

  return (
    <Layout>
      <DashboardView
        companies={companiesQ.data ?? []}
        companiesLoading={companiesQ.isLoading}
        companiesError={companiesQ.isError}
        onRetryCompanies={() => companiesQ.refetch()}
        org={org}
        onOrgChange={setOrg}
        stats={statsReady ? statsQ.data : undefined}
        statsLoading={statsQ.isLoading || (!statsReady && statsQ.isFetching)}
        statsError={statsQ.isError}
        onRetryStats={() => statsQ.refetch()}
      />
    </Layout>
  );
}

import './_group.css';
import { useState } from 'react';
import { DashboardView } from './dashboard-view';
import { Layout } from './_stubs';
import type { DashStats } from './dashboard-format';

// SYNTHETIC PREVIEW FIXTURE DATA - not real BillNest figures.
const companies = [
  { key: 'kaveri', name: 'Kaveri Textiles Pvt Ltd' },
  { key: 'sahyadri', name: 'Sahyadri Agro Traders' },
  { key: 'lotus', name: 'Lotus Print & Packaging' },
];
const inv = (id: number, n: string, buyer: string | null, amt: number, c: string) => ({
  id, invoiceNumber: n, dated: '12/03/2025', buyerName: buyer, totalAmount: amt, company: { name: c },
});
const stats: DashStats = {
  totalInvoices: 128, totalRevenue: 4837216.4, thisMonthInvoices: 9, thisMonthRevenue: 312480.5,
  uniqueCustomers: 41, averageInvoiceValue: 37790.75, previousMonthInvoices: 21, previousMonthRevenue: 786412.25,
  monthlyBilling: [
    { month: '2024-10', invoiceCount: 14, billedAmount: 512300.4 },
    { month: '2024-11', invoiceCount: 19, billedAmount: 698210 },
    { month: '2024-12', invoiceCount: 24, billedAmount: 903455.9 },
    { month: '2025-01', invoiceCount: 17, billedAmount: 640120.75 },
    { month: '2025-02', invoiceCount: 21, billedAmount: 786412.25 },
    { month: '2025-03', invoiceCount: 9, billedAmount: 312480.5 },
  ],
  companySummaries: [
    { key: 'kaveri', name: 'Kaveri Textiles Pvt Ltd', invoiceCount: 76, billedAmount: 2914300.1 },
    { key: 'sahyadri', name: 'Sahyadri Agro Traders', invoiceCount: 52, billedAmount: 1922916.3 },
    { key: 'lotus', name: 'Lotus Print & Packaging', invoiceCount: 0, billedAmount: 0 },
  ],
  topCustomers: [
    { name: 'Mehta Garments', invoiceCount: 18, billedAmount: 902340.5 },
    { name: 'Patil Foods LLP', invoiceCount: 11, billedAmount: 744120 },
    { name: 'Rao & Sons Wholesale Distributors Private Limited', invoiceCount: 9, billedAmount: 513880.25 },
    { name: 'Desai Exports', invoiceCount: 7, billedAmount: 301250 },
    { name: 'Nirmal Stores', invoiceCount: 6, billedAmount: 188400.9 },
  ],
  recentInvoices: [
    inv(1, 'KT/25-26/0128', 'Mehta Garments', 48250, companies[0].name),
    inv(2, 'SA/25-26/0047', 'Patil Foods LLP', 129900.75, companies[1].name),
    inv(3, 'KT/25-26/0127', null, 22400, companies[0].name),
    inv(4, 'KT/25-26/0126', 'Rao & Sons Wholesale Distributors Private Limited', 91875.5, companies[0].name),
  ],
};

export function DashboardPreview() {
  const [org, setOrg] = useState('');
  return (
    <Layout>
      <DashboardView
        companies={companies} companiesLoading={false} companiesError={false} onRetryCompanies={() => {}}
        org={org} onOrgChange={setOrg} stats={stats} statsLoading={false} statsError={false} onRetryStats={() => {}}
      />
    </Layout>
  );
}

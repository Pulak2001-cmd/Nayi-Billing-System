import './_group.css';
import { useState } from 'react';
import { Link } from './_stubs';
import { useGetInvoiceStats, useListCompanies } from './_stubs';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Layout } from './_stubs';
import { FileText, IndianRupee, TrendingUp, Calendar } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';

const inr = (n: number) =>
  `₹${(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function CompanyRow({ company }: { company: { key: string; name: string } }) {
  const { data, isLoading, isError, refetch } = useGetInvoiceStats({ organization: company.key });
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-border last:border-0" data-testid={`row-company-${company.key}`}>
      <p className="text-sm font-medium truncate">{company.name}</p>
      {isLoading ? (
        <Skeleton className="h-4 w-28" />
      ) : isError ? (
        <button onClick={() => refetch()} className="text-xs text-destructive underline">Failed. Retry</button>
      ) : (
        <p className="text-sm text-right flex-shrink-0">
          <span className="text-muted-foreground">{data?.totalInvoices ?? 0} invoices · </span>
          <span className="font-semibold">{inr(data?.totalRevenue ?? 0)}</span>
        </p>
      )}
    </div>
  );
}

export default function Dashboard() {
  const [org, setOrg] = useState('');
  const companiesQ = useListCompanies();
  const companies = companiesQ.data ?? [];
  const { data: stats, isLoading, isError, refetch } = useGetInvoiceStats(org ? { organization: org } : undefined);

  if (isLoading && !stats) {
    return (
      <Layout>
        <div className="p-4 md:p-8 space-y-6 md:space-y-8">
          <div>
            <Skeleton className="h-8 md:h-10 w-40 mb-2" />
            <Skeleton className="h-4 w-64" />
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-6">
            {[...Array(4)].map((_, i) => (
              <Skeleton key={i} className="h-28 md:h-36 rounded-lg" />
            ))}
          </div>
          <Skeleton className="h-64 md:h-96 rounded-lg" />
        </div>
      </Layout>
    );
  }

  const statCards = [
    { title: 'Total Invoices', value: stats?.totalInvoices || 0, icon: FileText, color: 'text-chart-1' },
    {
      title: 'Total billed',
      value: `₹${(stats?.totalRevenue || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      icon: IndianRupee,
      color: 'text-chart-2',
    },
    { title: 'Invoices this month', value: stats?.thisMonthInvoices || 0, icon: Calendar, color: 'text-chart-3' },
    {
      title: 'This month billed',
      value: `₹${(stats?.thisMonthRevenue || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      icon: TrendingUp,
      color: 'text-chart-4',
    },
  ];

  return (
    <Layout>
      <div className="p-4 md:p-8 space-y-6 md:space-y-8">
        <div>
          <h1 className="text-2xl md:text-4xl font-serif font-bold text-foreground mb-1" data-testid="text-page-title">
            Dashboard
          </h1>
          <p className="text-sm text-muted-foreground">Overview of your billing activity</p>
          <select
            value={org}
            onChange={(e) => setOrg(e.target.value)}
            className="mt-3 w-full md:w-72 h-10 rounded-md border border-input bg-card px-3 text-sm"
            data-testid="select-company"
            aria-label="Company"
          >
            <option value="">All companies</option>
            {companies.map((c) => (
              <option key={c.key} value={c.key}>{c.name}</option>
            ))}
          </select>
        </div>
        {isError && (
          <div className="rounded-lg border border-destructive/40 p-4 text-sm flex items-center justify-between gap-3">
            <span>Could not load stats.</span>
            <button onClick={() => refetch()} className="underline font-medium">Retry</button>
          </div>
        )}

        {/* Stat cards — 2 cols on mobile, 4 on large */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-6">
          {statCards.map((stat) => {
            const Icon = stat.icon;
            return (
              <Card key={stat.title} className="border-card-border bg-card">
                <CardHeader className="flex flex-row items-center justify-between pb-1 p-3 md:p-6 md:pb-2">
                  <CardTitle className="text-xs md:text-sm font-medium text-muted-foreground leading-tight">
                    {stat.title}
                  </CardTitle>
                  <Icon className={`w-4 h-4 md:w-5 md:h-5 flex-shrink-0 ${stat.color}`} />
                </CardHeader>
                <CardContent className="p-3 pt-0 md:p-6 md:pt-0">
                  <div
                    className="text-xl md:text-3xl font-serif font-bold text-foreground break-all"
                    data-testid={`stat-${stat.title.toLowerCase().replace(/\s+/g, '-')}`}
                  >
                    {stat.value}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        <Card className="border-card-border bg-card">
          <CardHeader className="p-4 md:p-6">
            <CardTitle className="text-lg md:text-xl font-serif">Companies overview</CardTitle>
          </CardHeader>
          <CardContent className="p-0 md:px-6 md:pb-6">
            {companiesQ.isLoading ? (
              <div className="p-4 space-y-2"><Skeleton className="h-6" /><Skeleton className="h-6" /></div>
            ) : companiesQ.isError ? (
              <button onClick={() => companiesQ.refetch()} className="m-4 text-sm underline text-destructive">Could not load companies. Retry</button>
            ) : companies.length === 0 ? (
              <p className="p-4 text-sm text-muted-foreground">No companies available.</p>
            ) : (
              companies.map((c) => <CompanyRow key={c.key} company={c} />)
            )}
          </CardContent>
        </Card>

        {/* Recent invoices */}
        <Card className="border-card-border bg-card">
          <CardHeader className="p-4 md:p-6">
            <CardTitle className="text-lg md:text-xl font-serif">Recent Invoices</CardTitle>
          </CardHeader>
          <CardContent className="p-0 md:p-6 md:pt-0">
            {!stats?.recentInvoices || stats.recentInvoices.length === 0 ? (
              <div className="text-center py-10 px-4">
                <FileText className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
                <p className="text-muted-foreground mb-3 text-sm">No invoices yet</p>
                <Link href="/invoices/new" className="text-primary hover:underline font-medium text-sm">
                  Create your first invoice
                </Link>
              </div>
            ) : (
              <>
                {/* Mobile: card list */}
                <div className="md:hidden divide-y divide-border">
                  {stats.recentInvoices.map((invoice) => (
                    <Link
                      key={invoice.id}
                      href={`/invoices/${invoice.id}`}
                      className="flex items-center justify-between px-4 py-3 hover:bg-muted/50 transition-colors"
                      data-testid={`row-invoice-${invoice.id}`}
                    >
                      <div className="min-w-0">
                        <p className="font-mono text-xs font-semibold text-primary truncate">{invoice.invoiceNumber}</p>
                        <p className="text-xs text-muted-foreground mt-0.5">{invoice.dated}</p>
                        <p className="text-xs font-medium text-primary mt-0.5 truncate">{invoice.company.name}</p>
                        <p className="text-xs text-foreground mt-0.5 truncate">{invoice.buyerName || '—'}</p>
                      </div>
                      <div className="text-right flex-shrink-0 ml-3">
                        <p className="font-semibold text-sm text-foreground">
                          ₹{invoice.totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
                {/* Desktop: table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-border">
                        <th className="text-left py-3 px-4 text-sm font-semibold text-muted-foreground">Invoice No.</th>
                        <th className="text-left py-3 px-4 text-sm font-semibold text-muted-foreground">Date</th>
                        <th className="text-left py-3 px-4 text-sm font-semibold text-muted-foreground">Company</th>
                        <th className="text-left py-3 px-4 text-sm font-semibold text-muted-foreground">Buyer</th>
                        <th className="text-right py-3 px-4 text-sm font-semibold text-muted-foreground">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stats.recentInvoices.map((invoice) => (
                        <tr
                          key={invoice.id}
                          className="border-b border-border hover:bg-muted/50 transition-colors"
                          data-testid={`row-invoice-${invoice.id}`}
                        >
                          <td className="py-3 px-4">
                            <Link href={`/invoices/${invoice.id}`} className="font-mono text-sm text-primary hover:underline font-medium">
                              {invoice.invoiceNumber}
                            </Link>
                          </td>
                          <td className="py-3 px-4 text-sm text-foreground">{invoice.dated}</td>
                          <td className="py-3 px-4 text-sm font-medium text-foreground">{invoice.company.name}</td>
                          <td className="py-3 px-4 text-sm text-foreground">{invoice.buyerName || '—'}</td>
                          <td className="py-3 px-4 text-right font-semibold text-foreground">
                            ₹{invoice.totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </Layout>
  );
}

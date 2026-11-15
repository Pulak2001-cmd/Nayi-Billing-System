import { useEffect, useState } from 'react';
import { getGetInvoiceDirectoryQueryKey, useGetInvoiceDirectory, useListCompanies } from '@workspace/api-client-react';
import { Layout } from '@/components/layout';
import { Skeleton } from '@/components/ui/skeleton';
import { Input } from '@/components/ui/input';

const inr = (n: number) =>
  `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function DirectoryPage() {
  const companiesQ = useListCompanies();
  const companies = companiesQ.data ?? [];
  const [org, setOrg] = useState('');
  const [q, setQ] = useState('');

  useEffect(() => {
    if (companies.length > 0 && !companies.some((c) => c.key === org)) setOrg(companies[0].key);
  }, [companies, org]);

  const dirQ = useGetInvoiceDirectory({ organization: org }, { query: { enabled: !!org, queryKey: getGetInvoiceDirectoryQueryKey({ organization: org }) } });
  const term = q.trim().toLowerCase();
  const customers = (dirQ.data?.customers ?? []).filter((c) =>
    !term || [c.name, c.address, c.state, c.pin].some((v) => v.toLowerCase().includes(term)));
  const items = (dirQ.data?.items ?? []).filter((i) =>
    !term || [i.description, i.hsnSac, i.unit].some((v) => v.toLowerCase().includes(term)));

  const loading = companiesQ.isLoading || (!!org && dirQ.isLoading);

  return (
    <Layout>
      <div className="p-4 md:p-8 space-y-5">
        <div>
          <h1 className="text-2xl md:text-4xl font-serif font-bold mb-1" data-testid="text-page-title">Directory</h1>
          <p className="text-sm text-muted-foreground max-w-2xl">
            Read-only customers and products/services collected from your previous invoices. Each entry shows the details
            from the latest saved invoice. To change one, create or edit an invoice.
          </p>
        </div>

        <div className="flex flex-col md:flex-row gap-3">
          <select
            value={org}
            onChange={(e) => setOrg(e.target.value)}
            disabled={companies.length === 0}
            className="h-10 md:w-72 rounded-md border border-input bg-card px-3 text-sm"
            data-testid="select-company"
            aria-label="Company"
          >
            {companies.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}
          </select>
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search customers, products or services"
            className="md:max-w-md bg-card"
            data-testid="input-search"
          />
        </div>

        {companiesQ.isError ? (
          <button onClick={() => companiesQ.refetch()} className="text-sm underline text-destructive">Could not load companies. Retry</button>
        ) : !companiesQ.isLoading && companies.length === 0 ? (
          <p className="text-sm text-muted-foreground">No companies available to your account.</p>
        ) : loading ? (
          <div className="space-y-2"><Skeleton className="h-16" /><Skeleton className="h-16" /><Skeleton className="h-16" /></div>
        ) : dirQ.isError ? (
          <div className="rounded-lg border border-destructive/40 p-4 text-sm flex justify-between gap-3">
            <span>Could not load the directory.</span>
            <button onClick={() => dirQ.refetch()} className="underline font-medium">Retry</button>
          </div>
        ) : (
          <div className="grid lg:grid-cols-2 gap-5">
            <section className="rounded-lg border border-card-border bg-card">
              <h2 className="font-serif font-semibold text-lg p-4 border-b border-border">Customers ({customers.length})</h2>
              {customers.length === 0 ? (
                <p className="p-4 text-sm text-muted-foreground" data-testid="empty-customers">
                  {term ? 'No customers match your search.' : 'No customers yet. They appear after you save invoices.'}
                </p>
              ) : (
                <ul className="divide-y divide-border">
                  {customers.map((c, i) => (
                    <li key={`${c.name}-${i}`} className="p-4" data-testid={`row-customer-${i}`}>
                      <p className="font-medium text-sm">{c.name}</p>
                      <p className="text-xs text-muted-foreground mt-0.5 break-words">{c.address || '—'}</p>
                      <p className="text-xs mt-0.5">{[c.state, c.pin].filter(Boolean).join(' · ') || '—'}</p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section className="rounded-lg border border-card-border bg-card">
              <h2 className="font-serif font-semibold text-lg p-4 border-b border-border">Products and services ({items.length})</h2>
              {items.length === 0 ? (
                <p className="p-4 text-sm text-muted-foreground" data-testid="empty-items">
                  {term ? 'No products or services match your search.' : 'No items yet. They appear after you save invoices.'}
                </p>
              ) : (
                <ul className="divide-y divide-border">
                  {items.map((it, i) => (
                    <li key={`${it.description}-${i}`} className="p-4 flex justify-between gap-3" data-testid={`row-item-${i}`}>
                      <div className="min-w-0">
                        <p className="font-medium text-sm break-words">{it.description}</p>
                        <p className="text-xs text-muted-foreground mt-0.5">HSN/SAC {it.hsnSac || '—'} · {it.unit || '—'}</p>
                      </div>
                      <p className="text-sm font-semibold flex-shrink-0">{inr(it.rate)}</p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </div>
    </Layout>
  );
}

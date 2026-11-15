import { useEffect, useState } from 'react';
import { Link } from './_stubs';
import {
  ArrowRight, BookUser, Building2, FileText, IndianRupee, Plus, RefreshCw, Sparkles, Users, Receipt,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Skeleton } from '@/components/ui/skeleton';
import {
  buildObservations, inr, inrCompact, monthLong, monthShort,
  type DashStats,
} from './dashboard-format';

export interface DashboardViewProps {
  companies: { key: string; name: string }[];
  companiesLoading: boolean;
  companiesError: boolean;
  onRetryCompanies: () => void;
  org: string;
  onOrgChange: (v: string) => void;
  stats: DashStats | undefined;
  statsLoading: boolean;
  statsError: boolean;
  onRetryStats: () => void;
}

const card = 'rounded-xl border border-card-border bg-card';

function useMounted() {
  const [m, setM] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setM(true));
    return () => cancelAnimationFrame(id);
  }, []);
  return m;
}

function SectionTitle({ children, note }: { children: React.ReactNode; note?: string }) {
  return (
    <div className="mb-4">
      <h2 className="font-serif text-lg font-semibold text-foreground">{children}</h2>
      {note && <p className="text-xs text-muted-foreground mt-0.5">{note}</p>}
    </div>
  );
}

function Kpi({ icon: Icon, label, value, compactValue, sub, tone, id }: {
  icon: typeof FileText; label: string; value: string; compactValue?: string; sub: string; tone: string; id: string;
}) {
  return (
    <div className={`${card} group relative overflow-hidden p-4 md:p-5 transition-transform duration-200 hover:-translate-y-0.5`}>
      <span className="absolute inset-x-0 top-0 h-1" style={{ background: tone }} />
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg transition-transform duration-200 group-hover:scale-110" style={{ background: `${tone}22`, color: 'hsl(var(--primary))' }}>
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <p className="mt-3 font-serif text-2xl md:text-[1.7rem] font-bold leading-tight tabular-nums break-words text-foreground" data-testid={`stat-${id}`} title={value} aria-label={value}>
        <span aria-hidden className={compactValue ? 'hidden sm:inline' : undefined}>{value}</span>
        {compactValue && <span aria-hidden className="sm:hidden">{compactValue}</span>}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">{sub}</p>
    </div>
  );
}

function ChartTip({ active, payload, mode }: { active?: boolean; payload?: { payload: { month: string; invoiceCount: number; billedAmount: number } }[]; mode: 'amount' | 'count' }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="rounded-lg border border-border bg-popover px-3 py-2 text-xs shadow-md">
      <p className="font-semibold text-foreground">{monthLong(p.month)}</p>
      <p className="mt-1 tabular-nums text-foreground">{inr(p.billedAmount)}</p>
      <p className="tabular-nums text-muted-foreground">{p.invoiceCount} invoice{p.invoiceCount === 1 ? '' : 's'}{mode === 'count' ? '' : ''}</p>
    </div>
  );
}

function LoadingState() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading dashboard">
      <Skeleton className="h-52 rounded-2xl" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28 rounded-xl" />)}
      </div>
      <div className="grid lg:grid-cols-3 gap-4">
        <Skeleton className="h-72 rounded-xl lg:col-span-2" />
        <Skeleton className="h-72 rounded-xl" />
      </div>
      <Skeleton className="h-64 rounded-xl" />
    </div>
  );
}

export function DashboardView(p: DashboardViewProps) {
  const mounted = useMounted();
  const [mode, setMode] = useState<'amount' | 'count'>('amount');
  const { stats } = p;
  const scopeAll = !p.org;
  const selectedName = p.companies.find((c) => c.key === p.org)?.name;
  const noCompanies = !p.companiesLoading && !p.companiesError && p.companies.length === 0;

  const header = (
    <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
          {selectedName ?? 'All companies'}
        </p>
        <h1 className="font-serif text-3xl md:text-4xl font-bold text-foreground" data-testid="text-page-title">Dashboard</h1>
        <p className="mt-1 text-sm text-muted-foreground">Invoicing activity across your GST billing workspace.</p>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <select
          value={p.org}
          onChange={(e) => p.onOrgChange(e.target.value)}
          className="h-10 w-full sm:w-64 rounded-lg border border-input bg-card px-3 text-sm font-medium transition-shadow focus:outline-none focus:ring-2 focus:ring-ring/40"
          data-testid="select-company"
          aria-label="Company"
        >
          <option value="">All companies</option>
          {p.companies.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}
        </select>
        {!noCompanies && (
          <Link href="/invoices/new" className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-transform hover:-translate-y-0.5" data-testid="link-new-invoice">
            <Plus className="h-4 w-4" /> New invoice
          </Link>
        )}
      </div>
    </div>
  );

  let body: React.ReactNode;

  if (noCompanies) {
    body = (
      <div className={`${card} px-6 py-14 text-center`} data-testid="state-no-companies">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-secondary/25 text-primary"><Building2 className="h-7 w-7" /></span>
        <h2 className="mt-4 font-serif text-xl font-semibold">No companies in this workspace yet</h2>
        <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">Add or get access to an issuing company before you can raise GST invoices and see activity here.</p>
        <Link href="/companies" className="mt-5 inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">
          Go to Companies <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    );
  } else if (p.statsLoading && !stats) {
    body = <LoadingState />;
  } else if (p.statsError && !stats) {
    body = (
      <div className="rounded-xl border border-destructive/40 bg-card p-6 text-sm flex flex-wrap items-center justify-between gap-3" role="alert">
        <span>Could not load dashboard figures. Nothing is shown rather than a misleading zero.</span>
        <button onClick={p.onRetryStats} className="inline-flex items-center gap-2 rounded-lg border border-destructive/50 px-3 py-1.5 font-medium text-destructive" data-testid="button-retry-stats">
          <RefreshCw className="h-4 w-4" /> Retry
        </button>
      </div>
    );
  } else if (stats) {
    const months = stats.monthlyBilling;
    const last = months.length - 1;
    const series = months.map((m) => ({ ...m, value: mode === 'amount' ? m.billedAmount : m.invoiceCount }));
    const obs = buildObservations(stats, scopeAll);
    const maxCust = Math.max(1, ...stats.topCustomers.map((c) => c.billedAmount));
    const maxComp = Math.max(1, ...stats.companySummaries.map((c) => c.billedAmount));
    const empty = stats.totalInvoices === 0;

    body = (
      <>
        {p.statsError && (
          <div className="rounded-lg border border-destructive/40 p-3 text-sm flex items-center justify-between gap-3" role="alert">
            <span>Could not refresh figures; showing the last loaded data.</span>
            <button onClick={p.onRetryStats} className="underline font-medium">Retry</button>
          </div>
        )}

        {/* HERO */}
        <section className="relative overflow-hidden rounded-2xl bg-primary text-primary-foreground p-5 md:p-8" aria-label="This month">
          <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full opacity-25" style={{ background: 'radial-gradient(circle, hsl(var(--secondary)) 0%, transparent 70%)' }} />
          <div aria-hidden className="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full opacity-10" style={{ background: 'radial-gradient(circle, hsl(var(--primary-foreground)) 0%, transparent 70%)' }} />
          <div className="relative grid gap-6 md:grid-cols-[1.4fr_1fr] md:items-end">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-secondary">Billed this month so far</p>
              <p className="mt-2 font-serif text-4xl md:text-6xl font-bold tabular-nums leading-none break-words" data-testid="stat-this-month-billed">{inr(stats.thisMonthRevenue)}</p>
              <p className="mt-3 text-sm text-primary-foreground/75">
                <span className="tabular-nums font-semibold text-primary-foreground" data-testid="stat-invoices-this-month">{stats.thisMonthInvoices}</span>{' '}
                invoice{stats.thisMonthInvoices === 1 ? '' : 's'} created this month. Tax inclusive, grouped by creation date (IST).
              </p>
            </div>
            <div className="rounded-xl bg-primary-foreground/10 p-4 backdrop-blur-sm">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary-foreground/70">Previous full month</p>
              <p className="mt-1 font-serif text-2xl font-bold tabular-nums break-words">{inr(stats.previousMonthRevenue)}</p>
              <p className="text-xs text-primary-foreground/70 tabular-nums">{stats.previousMonthInvoices} invoice{stats.previousMonthInvoices === 1 ? '' : 's'}</p>
              <p className="mt-3 border-t border-primary-foreground/15 pt-2 text-[11px] leading-snug text-primary-foreground/60">The current month is still in progress, so the two are not a like-for-like comparison.</p>
            </div>
          </div>
        </section>

        {/* KPIs */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4" aria-label="Key figures">
          <Kpi id="total-invoices" icon={FileText} label="Total invoices" value={stats.totalInvoices.toLocaleString('en-IN')} sub="All time" tone="hsl(var(--chart-1))" />
          <Kpi id="total-billed" icon={IndianRupee} label="Total billed" value={inr(stats.totalRevenue)} compactValue={inrCompact(stats.totalRevenue)} sub="All time, tax inclusive" tone="hsl(var(--chart-2))" />
          <Kpi id="average-invoice" icon={Receipt} label="Average invoice" value={empty ? '—' : inr(stats.averageInvoiceValue)} compactValue={empty ? '—' : inrCompact(stats.averageInvoiceValue)} sub="Per invoice, tax inclusive" tone="hsl(var(--chart-3))" />
          <Kpi id="unique-customers" icon={Users} label="Unique customers" value={stats.uniqueCustomers.toLocaleString('en-IN')} sub="Distinct buyer names" tone="hsl(var(--chart-4))" />
        </section>

        {empty ? (
          <div className={`${card} px-6 py-12 text-center`} data-testid="state-no-invoices">
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-secondary/25 text-primary"><FileText className="h-7 w-7" /></span>
            <h2 className="mt-4 font-serif text-xl font-semibold">No invoices {selectedName ? `for ${selectedName} ` : ''}yet</h2>
            <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">Trends, customers and observations appear here as soon as the first invoice is created.</p>
            <Link href="/invoices/new" className="mt-5 inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">
              Create your first invoice <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        ) : (
          <>
            {/* Trend + observations */}
            <section className="grid gap-4 lg:grid-cols-3">
              <div className={`${card} p-4 md:p-6 lg:col-span-2 min-w-0`}>
                <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
                  <SectionTitle note="Last six months by invoice creation date (IST). Current month is partial.">Monthly billing</SectionTitle>
                  <div className="inline-flex rounded-lg bg-muted p-0.5 text-xs font-medium" role="group" aria-label="Chart metric">
                    {(['amount', 'count'] as const).map((k) => (
                      <button key={k} onClick={() => setMode(k)} aria-pressed={mode === k} data-testid={`toggle-chart-${k}`}
                        className={`rounded-md px-3 py-1.5 transition-colors ${mode === k ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'}`}>
                        {k === 'amount' ? 'Billed value' : 'Invoices'}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="h-64 w-full" role="img" aria-label={`Monthly ${mode === 'amount' ? 'billed value' : 'invoice count'}: ${months.map((m) => `${monthLong(m.month)} ${m.invoiceCount} invoices, ${inr(m.billedAmount)}`).join('; ')}`}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={series} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
                      <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
                      <XAxis dataKey="month" tickFormatter={monthShort} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} />
                      <YAxis domain={[0, (max: number) => Math.max(max, 1)]} allowDecimals={false} width={64} tickLine={false} axisLine={false}
                        tickFormatter={(v: number) => (mode === 'amount' ? inrCompact(v) : String(v))} tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} />
                      <Tooltip cursor={{ fill: 'hsl(var(--muted))', opacity: 0.6 }} content={<ChartTip mode={mode} />} />
                      <Bar dataKey="value" radius={[6, 6, 0, 0]} maxBarSize={48} animationDuration={600}>
                        {series.map((m, i) => <Cell key={m.month} fill={i === last ? 'hsl(var(--secondary))' : 'hsl(var(--chart-1))'} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <p className="mt-2 flex items-center gap-2 text-[11px] text-muted-foreground">
                  <span className="inline-block h-2.5 w-2.5 rounded-sm bg-secondary" /> Current month (in progress)
                </p>
                <table className="sr-only">
                  <caption>Monthly billing, last six months</caption>
                  <thead><tr><th>Month</th><th>Invoices</th><th>Billed amount</th></tr></thead>
                  <tbody>{months.map((m) => <tr key={m.month}><td>{monthLong(m.month)}</td><td>{m.invoiceCount}</td><td>{inr(m.billedAmount)}</td></tr>)}</tbody>
                </table>
              </div>

              <div className={`${card} p-4 md:p-6 min-w-0`}>
                <SectionTitle note="Derived directly from the figures shown.">
                  <span className="inline-flex items-center gap-2"><Sparkles className="h-4 w-4 text-secondary" /> Observations</span>
                </SectionTitle>
                <ul className="space-y-3">
                  {obs.map((o) => (
                    <li key={o.label} className="rounded-lg bg-muted/60 p-3 border-l-4 border-secondary">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{o.label}</p>
                      <p className="mt-0.5 text-sm text-foreground break-words">{o.text}</p>
                    </li>
                  ))}
                </ul>
              </div>
            </section>

            {/* Customers + companies */}
            <section className="grid gap-4 lg:grid-cols-2">
              <div className={`${card} p-4 md:p-6 min-w-0`}>
                <SectionTitle note={`Top 5 all time by billed value${selectedName ? `, ${selectedName}` : ', all companies'}.`}>Top customers</SectionTitle>
                {stats.topCustomers.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No named buyers on invoices yet.</p>
                ) : (
                  <ol className="space-y-3">
                    {stats.topCustomers.map((c, i) => (
                      <li key={c.name} data-testid={`row-customer-${i}`}>
                        <div className="flex items-baseline justify-between gap-3">
                          <p className="min-w-0 truncate text-sm font-medium"><span className="mr-2 font-mono text-xs text-muted-foreground">{i + 1}</span>{c.name}</p>
                          <p className="shrink-0 text-sm font-semibold tabular-nums">{inr(c.billedAmount)}</p>
                        </div>
                        <div className="mt-1.5 flex items-center gap-3">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                            <div className="h-full rounded-full bg-chart-1 transition-[width] duration-700 ease-out" style={{ width: mounted ? `${(c.billedAmount / maxCust) * 100}%` : '0%' }} />
                          </div>
                          <span className="text-[11px] text-muted-foreground tabular-nums">{c.invoiceCount} inv.</span>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </div>

              <div className={`${card} p-4 md:p-6 min-w-0`}>
                <SectionTitle note="Workspace comparison. Always shows every company you can access, regardless of the filter.">Companies</SectionTitle>
                {p.companiesError ? (
                  <button onClick={p.onRetryCompanies} className="text-sm underline text-destructive">Could not load companies. Retry</button>
                ) : (
                  <ul className="space-y-1">
                    {stats.companySummaries.map((c) => {
                      const sel = p.org === c.key;
                      return (
                        <li key={c.key}>
                          <button onClick={() => p.onOrgChange(sel ? '' : c.key)} aria-pressed={sel} data-testid={`row-company-${c.key}`}
                            className={`w-full rounded-lg px-3 py-2 text-left transition-colors hover:bg-muted/70 ${sel ? 'bg-muted ring-1 ring-secondary' : ''}`}>
                            <div className="flex items-baseline justify-between gap-3">
                              <p className="min-w-0 truncate text-sm font-medium">{c.name}</p>
                              <p className="shrink-0 text-sm font-semibold tabular-nums">{inr(c.billedAmount)}</p>
                            </div>
                            <div className="mt-1.5 flex items-center gap-3">
                              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                                <div className="h-full rounded-full bg-secondary transition-[width] duration-700 ease-out" style={{ width: mounted ? `${(c.billedAmount / maxComp) * 100}%` : '0%' }} />
                              </div>
                              <span className="text-[11px] text-muted-foreground tabular-nums">{c.invoiceCount === 0 ? 'No invoices' : `${c.invoiceCount} inv.`}</span>
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </section>
          </>
        )}

        {/* Recent */}
        <section className={`${card} overflow-hidden`}>
          <div className="flex flex-wrap items-center justify-between gap-2 p-4 md:p-6 md:pb-3">
            <SectionTitle>Recent invoices</SectionTitle>
            <div className="flex items-center gap-4 text-sm font-medium">
              <Link href="/directory" className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-foreground" data-testid="link-directory"><BookUser className="h-4 w-4" /> Directory</Link>
              <Link href="/invoices" className="inline-flex items-center gap-1.5 text-primary hover:underline" data-testid="link-all-invoices">All invoices <ArrowRight className="h-4 w-4" /></Link>
            </div>
          </div>
          {stats.recentInvoices.length === 0 ? (
            <div className="px-4 pb-10 pt-4 text-center">
              <FileText className="mx-auto mb-3 h-10 w-10 text-muted-foreground" />
              <p className="mb-3 text-sm text-muted-foreground">No invoices yet</p>
              <Link href="/invoices/new" className="text-sm font-medium text-primary hover:underline">Create your first invoice</Link>
            </div>
          ) : (
            <>
              <div className="divide-y divide-border md:hidden">
                {stats.recentInvoices.map((inv) => (
                  <Link key={inv.id} href={`/invoices/${inv.id}`} data-testid={`row-invoice-${inv.id}`} className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-muted/50">
                    <div className="min-w-0">
                      <p className="truncate font-mono text-xs font-semibold text-primary">{inv.invoiceNumber}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">{inv.dated}</p>
                      <p className="mt-0.5 truncate text-xs font-medium text-primary">{inv.company.name}</p>
                      <p className="mt-0.5 truncate text-xs">{inv.buyerName || '—'}</p>
                    </div>
                    <p className="shrink-0 text-sm font-semibold tabular-nums">{inr(inv.totalAmount)}</p>
                  </Link>
                ))}
              </div>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full">
                  <thead>
                    <tr className="border-y border-border bg-muted/50 text-left text-xs uppercase tracking-wider text-muted-foreground">
                      <th className="px-6 py-2.5 font-semibold">Invoice No.</th>
                      <th className="px-4 py-2.5 font-semibold">Date</th>
                      <th className="px-4 py-2.5 font-semibold">Company</th>
                      <th className="px-4 py-2.5 font-semibold">Buyer</th>
                      <th className="px-6 py-2.5 text-right font-semibold">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.recentInvoices.map((inv) => (
                      <tr key={inv.id} data-testid={`row-invoice-${inv.id}`} className="border-b border-border last:border-0 transition-colors hover:bg-muted/50">
                        <td className="px-6 py-3"><Link href={`/invoices/${inv.id}`} className="font-mono text-sm font-medium text-primary hover:underline">{inv.invoiceNumber}</Link></td>
                        <td className="px-4 py-3 text-sm tabular-nums">{inv.dated}</td>
                        <td className="max-w-[14rem] truncate px-4 py-3 text-sm font-medium">{inv.company.name}</td>
                        <td className="max-w-[14rem] truncate px-4 py-3 text-sm">{inv.buyerName || '—'}</td>
                        <td className="px-6 py-3 text-right text-sm font-semibold tabular-nums">{inr(inv.totalAmount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      </>
    );
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5 md:space-y-6 p-4 md:p-8">
      {header}
      {body}
    </div>
  );
}

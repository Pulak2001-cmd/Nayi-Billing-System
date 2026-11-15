export interface DashInvoice {
  id: number;
  invoiceNumber: string;
  dated: string;
  buyerName: string | null;
  totalAmount: number;
  company: { name: string };
}
export interface DashMonth { month: string; invoiceCount: number; billedAmount: number }
export interface DashCompanySummary { key: string; name: string; invoiceCount: number; billedAmount: number }
export interface DashCustomer { name: string; invoiceCount: number; billedAmount: number }
export interface DashStats {
  totalInvoices: number;
  totalRevenue: number;
  thisMonthInvoices: number;
  thisMonthRevenue: number;
  recentInvoices: DashInvoice[];
  uniqueCustomers: number;
  averageInvoiceValue: number;
  previousMonthInvoices: number;
  previousMonthRevenue: number;
  monthlyBilling: DashMonth[];
  companySummaries: DashCompanySummary[];
  topCustomers: DashCustomer[];
}

export const inr = (n: number | null | undefined) =>
  `₹${(n ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function inrCompact(n: number): string {
  const a = Math.abs(n);
  if (a >= 1e7) return `₹${(n / 1e7).toFixed(2)}Cr`;
  if (a >= 1e5) return `₹${(n / 1e5).toFixed(2)}L`;
  if (a >= 1e3) return `₹${(n / 1e3).toFixed(1)}K`;
  return `₹${Math.round(n)}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function monthShort(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  return MONTHS[(m || 1) - 1] ?? ym;
}
export function monthLong(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  return `${MONTHS[(m || 1) - 1] ?? ''} ${y}`;
}

export interface Observation { label: string; text: string }

export function buildObservations(s: DashStats, scopeAll: boolean): Observation[] {
  const out: Observation[] = [];
  if (s.totalInvoices <= 0) return out;
  const top = s.topCustomers[0];
  if (top && s.totalRevenue > 0) {
    const share = (top.billedAmount / s.totalRevenue) * 100;
    out.push({
      label: 'Largest customer',
      text: `${top.name} accounts for ${share.toFixed(1)}% of billed value across ${top.invoiceCount} invoice${top.invoiceCount === 1 ? '' : 's'}.`,
    });
  }
  out.push({
    label: 'Typical invoice size',
    text: `Invoices average ${inr(s.averageInvoiceValue)}, tax inclusive, over ${s.totalInvoices} issued.`,
  });
  const active = s.monthlyBilling.filter((m) => m.invoiceCount > 0);
  if (active.length > 0) {
    const busiest = active.reduce((a, b) => (b.invoiceCount >= a.invoiceCount ? b : a));
    const richest = active.reduce((a, b) => (b.billedAmount >= a.billedAmount ? b : a));
    out.push({
      label: 'Busiest month, last 6',
      text: `${monthLong(busiest.month)} had the most invoices (${busiest.invoiceCount}).${
        richest.month !== busiest.month ? ` ${monthLong(richest.month)} had the highest billed value (${inr(richest.billedAmount)}).` : ''
      }`,
    });
  }
  if (scopeAll) {
    const withInv = s.companySummaries.filter((c) => c.invoiceCount > 0);
    if (withInv.length > 1) {
      const lead = withInv.reduce((a, b) => (b.invoiceCount > a.invoiceCount ? b : a));
      out.push({ label: 'Most active company', text: `${lead.name} has issued the most invoices (${lead.invoiceCount}).` });
    }
  }
  return out;
}

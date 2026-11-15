import type { ReactNode, AnchorHTMLAttributes } from 'react';

export function Link({ href, children, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  return <a href={href} onClick={(e) => e.preventDefault()} {...rest}>{children}</a>;
}
export function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-dvh overflow-hidden bg-background">
      <aside className="hidden md:flex w-64 bg-sidebar text-sidebar-foreground p-6 font-bold text-xl flex-shrink-0">BillNest</aside>
      <main className="flex-1 min-h-0 overflow-auto min-w-0">{children}</main>
    </div>
  );
}
const co = (key: string, name: string) => ({ key, name });
const companies = [co('a', 'Kaveri Textiles Pvt Ltd'), co('b', 'Sahyadri Agro Traders')];
const mk = (id: number, n: string, buyer: string, amt: number, c: string) => ({
  id, invoiceNumber: n, dated: '12/03/2025', buyerName: buyer, totalAmount: amt, company: { name: c },
});
export function useListCompanies() {
  return { data: companies, isLoading: false, isError: false, refetch: () => {} };
}
export function useGetInvoiceStats(_p?: { organization?: string }) {
  return {
    isLoading: false, isError: false, refetch: () => {},
    data: {
      totalInvoices: 128, totalRevenue: 4837216.4, thisMonthInvoices: 9, thisMonthRevenue: 312480.5,
      recentInvoices: [
        mk(1, 'KT/25-26/0128', 'Mehta Garments', 48250, companies[0].name),
        mk(2, 'SA/25-26/0047', 'Patil Foods LLP', 129900.75, companies[1].name),
        mk(3, 'KT/25-26/0127', 'Rao & Sons', 22400, companies[0].name),
      ],
    },
  };
}

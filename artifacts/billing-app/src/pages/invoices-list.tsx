import { useState } from 'react';
import { Link } from 'wouter';
import { useListInvoices } from '@workspace/api-client-react';
import { Layout } from '@/components/layout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Plus, Search, FileText, ChevronRight } from 'lucide-react';

export default function InvoicesList() {
  const { data: invoices, isLoading } = useListInvoices();
  const [searchQuery, setSearchQuery] = useState('');

  const filteredInvoices = invoices?.filter((invoice) => {
    const query = searchQuery.toLowerCase();
    return (
      invoice.invoiceNumber.toLowerCase().includes(query) ||
      invoice.buyerName?.toLowerCase().includes(query) ||
      invoice.consigneeName?.toLowerCase().includes(query)
    );
  });

  if (isLoading) {
    return (
      <Layout>
        <div className="p-4 md:p-8 space-y-4 md:space-y-6">
          <div className="flex items-center justify-between">
            <Skeleton className="h-8 w-36" />
            <Skeleton className="h-9 w-28" />
          </div>
          <Skeleton className="h-10 w-full max-w-md" />
          <Skeleton className="h-64 md:h-96 rounded-lg" />
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="p-4 md:p-8 space-y-4 md:space-y-6">
        {/* Header row */}
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl md:text-4xl font-serif font-bold text-foreground mb-0.5" data-testid="text-page-title">
              Invoices
            </h1>
            <p className="text-xs md:text-sm text-muted-foreground">Manage all your tax invoices</p>
          </div>
          <Link href="/invoices/new">
            <Button size="sm" className="bg-primary hover:bg-primary/90 text-primary-foreground" data-testid="button-new-invoice">
              <Plus className="w-4 h-4 mr-1 md:mr-2" />
              <span className="hidden sm:inline">New Invoice</span>
              <span className="sm:hidden">New</span>
            </Button>
          </Link>
        </div>

        {/* Search */}
        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Search invoices..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 h-9"
            data-testid="input-search"
          />
        </div>

        <Card className="border-card-border bg-card">
          <CardHeader className="p-4 md:p-6">
            <CardTitle className="text-lg md:text-xl font-serif">All Invoices</CardTitle>
          </CardHeader>
          <CardContent className="p-0 md:p-6 md:pt-0">
            {!filteredInvoices || filteredInvoices.length === 0 ? (
              <div className="text-center py-10 px-4">
                <FileText className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
                <p className="text-muted-foreground mb-3 text-sm">
                  {searchQuery ? 'No invoices found matching your search' : 'No invoices yet'}
                </p>
                {!searchQuery && (
                  <Link href="/invoices/new" className="text-primary hover:underline font-medium text-sm">
                    Create your first invoice
                  </Link>
                )}
              </div>
            ) : (
              <>
                {/* Mobile: card list */}
                <div className="md:hidden divide-y divide-border">
                  {filteredInvoices.map((invoice) => (
                    <Link
                      key={invoice.id}
                      href={`/invoices/${invoice.id}`}
                      className="flex items-center gap-3 px-4 py-3 hover:bg-muted/50 transition-colors"
                      data-testid={`row-invoice-${invoice.id}`}
                    >
                      <div className="flex-1 min-w-0">
                        <p className="font-mono text-xs font-semibold text-primary truncate">{invoice.invoiceNumber}</p>
                        <p className="text-xs text-muted-foreground mt-0.5">{invoice.dated}</p>
                        <div className="flex gap-2 mt-0.5">
                          {invoice.buyerName && (
                            <p className="text-xs text-foreground truncate">{invoice.buyerName}</p>
                          )}
                        </div>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <p className="font-semibold text-sm text-foreground">
                          ₹{invoice.totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </p>
                        <ChevronRight className="w-4 h-4 text-muted-foreground mt-1 ml-auto" />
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
                        <th className="text-left py-3 px-4 text-sm font-semibold text-muted-foreground">Buyer</th>
                        <th className="text-left py-3 px-4 text-sm font-semibold text-muted-foreground">Consignee</th>
                        <th className="text-right py-3 px-4 text-sm font-semibold text-muted-foreground">Amount</th>
                        <th className="text-center py-3 px-4 text-sm font-semibold text-muted-foreground">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredInvoices.map((invoice) => (
                        <tr
                          key={invoice.id}
                          className="border-b border-border hover:bg-muted/50 transition-colors"
                          data-testid={`row-invoice-${invoice.id}`}
                        >
                          <td className="py-3 px-4">
                            <span className="font-mono text-sm font-medium text-foreground">{invoice.invoiceNumber}</span>
                          </td>
                          <td className="py-3 px-4 text-sm text-foreground">{invoice.dated}</td>
                          <td className="py-3 px-4 text-sm text-foreground">{invoice.buyerName || '—'}</td>
                          <td className="py-3 px-4 text-sm text-foreground">{invoice.consigneeName || '—'}</td>
                          <td className="py-3 px-4 text-right font-semibold text-foreground">
                            ₹{invoice.totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <Link href={`/invoices/${invoice.id}`}>
                              <Button variant="outline" size="sm" data-testid={`button-view-${invoice.id}`}>
                                View
                              </Button>
                            </Link>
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

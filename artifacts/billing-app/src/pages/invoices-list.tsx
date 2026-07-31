import { useState } from 'react';
import { Link } from 'wouter';
import { useListInvoices } from '@workspace/api-client-react';
import { Layout } from '@/components/layout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Plus, Search, FileText } from 'lucide-react';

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
        <div className="p-8 space-y-6">
          <div className="flex items-center justify-between">
            <Skeleton className="h-10 w-48" />
            <Skeleton className="h-10 w-36" />
          </div>
          <Skeleton className="h-10 w-full max-w-md" />
          <Skeleton className="h-96 rounded-lg" />
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="p-8 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-4xl font-serif font-bold text-foreground mb-2" data-testid="text-page-title">
              Invoices
            </h1>
            <p className="text-muted-foreground">Manage all your tax invoices</p>
          </div>
          <Link href="/invoices/new">
            <Button className="bg-primary hover:bg-primary/90 text-primary-foreground" data-testid="button-new-invoice">
              <Plus className="w-5 h-5 mr-2" />
              New Invoice
            </Button>
          </Link>
        </div>

        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Search invoices..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10"
            data-testid="input-search"
          />
        </div>

        <Card className="border-card-border bg-card">
          <CardHeader>
            <CardTitle className="text-xl font-serif">All Invoices</CardTitle>
          </CardHeader>
          <CardContent>
            {!filteredInvoices || filteredInvoices.length === 0 ? (
              <div className="text-center py-12">
                <FileText className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                <p className="text-muted-foreground mb-4">
                  {searchQuery ? 'No invoices found matching your search' : 'No invoices yet'}
                </p>
                {!searchQuery && (
                  <Link href="/invoices/new" className="text-primary hover:underline font-medium">
                    Create your first invoice
                  </Link>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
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
                          <span className="font-mono text-sm font-medium text-foreground">
                            {invoice.invoiceNumber}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-sm text-foreground">
                          {invoice.dated}
                        </td>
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
            )}
          </CardContent>
        </Card>
      </div>
    </Layout>
  );
}

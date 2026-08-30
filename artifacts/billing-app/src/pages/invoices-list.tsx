import { useEffect, useMemo, useState } from 'react';
import { Link } from 'wouter';
import {
  getInvoice,
  type Invoice,
  useListInvoices,
} from '@workspace/api-client-react';
import { Layout } from '@/components/layout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import { InvoiceDocument } from '@/components/invoice-document';
import {
  CheckSquare,
  ChevronRight,
  FileText,
  Loader2,
  Plus,
  Printer,
  Search,
  X,
} from 'lucide-react';

export default function InvoicesList() {
  const { data: invoices, isLoading } = useListInvoices();
  const { toast } = useToast();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [isPreparingPrint, setIsPreparingPrint] = useState(false);
  const [printInvoices, setPrintInvoices] = useState<Invoice[]>([]);

  const filteredInvoices = useMemo(() => {
    const query = searchQuery.toLowerCase();
    return invoices?.filter((invoice) => (
      invoice.invoiceNumber.toLowerCase().includes(query) ||
      invoice.buyerName?.toLowerCase().includes(query) ||
      invoice.consigneeName?.toLowerCase().includes(query)
    ));
  }, [invoices, searchQuery]);

  const visibleIds = filteredInvoices?.map((invoice) => invoice.id) ?? [];
  const allVisibleSelected =
    visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id));

  const toggleSelection = (invoiceId: number) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(invoiceId)) {
        next.delete(invoiceId);
      } else {
        next.add(invoiceId);
      }
      return next;
    });
  };

  const toggleSelectVisible = () => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (allVisibleSelected) {
        visibleIds.forEach((id) => next.delete(id));
      } else {
        visibleIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const startSelection = () => {
    setSelectionMode(true);
    setSelectedIds(new Set());
  };

  const cancelSelection = () => {
    setSelectionMode(false);
    setSelectedIds(new Set());
  };

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    if (selectionMode) {
      setSelectedIds(new Set());
    }
  };

  const handlePrintSelected = async () => {
    if (!filteredInvoices || selectedIds.size === 0) {
      toast({
        title: 'Select invoices to print',
        description: 'Choose at least one invoice before printing.',
        variant: 'destructive',
      });
      return;
    }

    const selectedInvoices = filteredInvoices.filter((invoice) =>
      selectedIds.has(invoice.id),
    );
    if (selectedInvoices.length === 0) {
      toast({
        title: 'No visible invoices selected',
        description: 'Clear the search or select an invoice from the current list.',
        variant: 'destructive',
      });
      return;
    }

    setIsPreparingPrint(true);
    try {
      const fullInvoices = await Promise.all(
        selectedInvoices.map((invoice) => getInvoice(invoice.id)),
      );
      setPrintInvoices(fullInvoices);
    } catch (error) {
      setIsPreparingPrint(false);
      toast({
        title: 'Could not prepare invoices',
        description:
          error instanceof Error
            ? error.message
            : 'Please try again before printing.',
        variant: 'destructive',
      });
    }
  };

  useEffect(() => {
    if (printInvoices.length === 0) return;

    let active = true;
    const printContainer = document.querySelector('[data-testid="print-batch"]');
    const images = printContainer
      ? Array.from(printContainer.querySelectorAll('img'))
      : [];

    const waitForImage = (image: HTMLImageElement) => {
      if (image.complete) return Promise.resolve();
      return new Promise<void>((resolve) => {
        image.addEventListener('load', () => resolve(), { once: true });
        image.addEventListener('error', () => resolve(), { once: true });
      });
    };

    const handleAfterPrint = () => {
      if (!active) return;
      active = false;
      window.removeEventListener('afterprint', handleAfterPrint);
      setPrintInvoices([]);
      setIsPreparingPrint(false);
      setSelectedIds(new Set());
      setSelectionMode(false);
    };

    window.addEventListener('afterprint', handleAfterPrint);
    const fontsReady = document.fonts?.ready ?? Promise.resolve();
    void Promise.all([...images.map(waitForImage), fontsReady]).then(() => {
      if (!active) return;
      window.requestAnimationFrame(() => {
        const pages = Array.from(
          document.querySelectorAll<HTMLElement>('.print-batch-page'),
        );

        pages.forEach((page) => {
          const documentElement = page.querySelector<HTMLElement>(
            '.print-batch-document',
          );
          if (!documentElement) return;

          documentElement.style.setProperty('--print-scale', '1');
          const widthScale = page.clientWidth / documentElement.scrollWidth;
          const heightScale = page.clientHeight / documentElement.scrollHeight;
          const scale = Math.min(1, widthScale, heightScale);
          documentElement.style.setProperty('--print-scale', String(scale));
        });

        window.requestAnimationFrame(() => {
          if (active) window.print();
        });
      });
    });

    return () => {
      active = false;
      window.removeEventListener('afterprint', handleAfterPrint);
    };
  }, [printInvoices]);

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
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl md:text-4xl font-serif font-bold text-foreground mb-0.5" data-testid="text-page-title">
              Invoices
            </h1>
            <p className="text-xs md:text-sm text-muted-foreground">Manage all your tax invoices</p>
          </div>
          <div className="flex items-center gap-2">
            {selectionMode ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={cancelSelection}
                  disabled={isPreparingPrint}
                  data-testid="button-cancel-selection"
                >
                  <X className="w-4 h-4 mr-1" />
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={handlePrintSelected}
                  disabled={selectedIds.size === 0 || isPreparingPrint}
                  data-testid="button-print-selected"
                >
                  {isPreparingPrint ? (
                    <Loader2 className="w-4 h-4 mr-1 animate-spin" />
                  ) : (
                    <Printer className="w-4 h-4 mr-1" />
                  )}
                  {isPreparingPrint ? 'Preparing…' : `Print selected (${selectedIds.size})`}
                </Button>
              </>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={startSelection}
                data-testid="button-start-selection"
              >
                <CheckSquare className="w-4 h-4 mr-1" />
                Select to Print
              </Button>
            )}
            <Link href="/invoices/new">
              <Button size="sm" className="bg-primary hover:bg-primary/90 text-primary-foreground" data-testid="button-new-invoice">
                <Plus className="w-4 h-4 mr-1 md:mr-2" />
                <span className="hidden sm:inline">New Invoice</span>
                <span className="sm:hidden">New</span>
              </Button>
            </Link>
          </div>
        </div>

        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Search invoices..."
            value={searchQuery}
            onChange={(e) => handleSearchChange(e.target.value)}
            className="pl-9 h-9"
            data-testid="input-search"
          />
        </div>

        <Card className="border-card-border bg-card">
          <CardHeader className="p-4 md:p-6 flex flex-row items-center justify-between gap-3">
            <CardTitle className="text-lg md:text-xl font-serif">All Invoices</CardTitle>
            {selectionMode && (
              <div className="flex items-center gap-2 text-xs md:text-sm text-muted-foreground">
                <button
                  type="button"
                  onClick={toggleSelectVisible}
                  className="font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
                  disabled={visibleIds.length === 0}
                  data-testid="button-toggle-select-all"
                >
                  {allVisibleSelected ? 'Clear visible' : 'Select visible'}
                </button>
                <span aria-live="polite">
                  {selectedIds.size} selected
                </span>
              </div>
            )}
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
                <div className="md:hidden divide-y divide-border">
                  {filteredInvoices.map((invoice) => (
                    selectionMode ? (
                      <label
                        key={invoice.id}
                        className="flex items-center gap-3 px-4 py-3 hover:bg-muted/50 transition-colors cursor-pointer"
                        data-testid={`row-invoice-${invoice.id}`}
                      >
                        <input
                          type="checkbox"
                          checked={selectedIds.has(invoice.id)}
                          onChange={() => toggleSelection(invoice.id)}
                          aria-label={`Select invoice ${invoice.invoiceNumber}`}
                          className="h-4 w-4 shrink-0 accent-primary"
                          data-testid={`checkbox-invoice-mobile-${invoice.id}`}
                        />
                        <div className="flex items-center gap-3 flex-1 min-w-0">
                          <div className="flex-1 min-w-0">
                            <p className="font-mono text-xs font-semibold text-primary truncate">{invoice.invoiceNumber}</p>
                            <p className="text-xs text-muted-foreground mt-0.5">{invoice.dated}</p>
                            <div className="flex gap-2 mt-0.5">
                              {invoice.buyerName && (
                                <p className="text-xs text-foreground truncate">{invoice.buyerName}</p>
                              )}
                            </div>
                          </div>
                          <p className="font-semibold text-sm text-foreground flex-shrink-0">
                            ₹{invoice.totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </p>
                        </div>
                      </label>
                    ) : (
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
                    )
                  ))}
                </div>

                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-border">
                        {selectionMode && (
                          <th className="w-12 py-3 px-4 text-left">
                            <input
                              type="checkbox"
                              checked={allVisibleSelected}
                              onChange={toggleSelectVisible}
                              aria-label={allVisibleSelected ? 'Clear visible invoice selection' : 'Select all visible invoices'}
                              className="h-4 w-4 accent-primary"
                              data-testid="checkbox-select-all"
                            />
                          </th>
                        )}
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
                          {selectionMode && (
                            <td className="py-3 px-4">
                              <input
                                type="checkbox"
                                checked={selectedIds.has(invoice.id)}
                                onChange={() => toggleSelection(invoice.id)}
                                aria-label={`Select invoice ${invoice.invoiceNumber}`}
                                className="h-4 w-4 accent-primary"
                                data-testid={`checkbox-invoice-${invoice.id}`}
                              />
                            </td>
                          )}
                          <td className="py-3 px-4">
                            <Link href={`/invoices/${invoice.id}`} className="font-mono text-sm font-medium text-foreground hover:text-primary">
                              {invoice.invoiceNumber}
                            </Link>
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

      {printInvoices.length > 0 && (
        <div className="print-batch-container" data-testid="print-batch">
          {printInvoices.map((invoice) => (
            <div className="print-batch-page" key={invoice.id}>
              <InvoiceDocument
                invoice={invoice}
                id={`invoice-content-${invoice.id}`}
                className="print-batch-document"
              />
            </div>
          ))}
        </div>
      )}

      <style>{`
        .print-batch-container {
          position: fixed;
          left: -10000px;
          top: 0;
          width: 194mm;
          visibility: hidden;
          pointer-events: none;
        }

        .print-batch-page {
          position: relative;
          width: 194mm;
          height: 280mm;
          overflow: hidden;
        }

        .print-batch-document {
          width: 100% !important;
          max-width: none !important;
          min-width: 0 !important;
          transform: scale(var(--print-scale, 1));
          transform-origin: top left;
        }

        @media print {
          @page {
            size: A4 portrait;
            margin: 8mm;
          }

          html,
          body {
            height: auto !important;
            overflow: visible !important;
            print-color-adjust: exact;
            -webkit-print-color-adjust: exact;
          }

          body * {
            visibility: hidden !important;
          }

          .print-batch-container,
          .print-batch-container * {
            visibility: visible !important;
          }

          .print-batch-container {
            display: block !important;
            position: absolute !important;
            top: 0 !important;
            left: 0 !important;
            width: 100% !important;
          }

          .print-batch-page {
            width: 194mm !important;
            height: 280mm !important;
            overflow: hidden !important;
            break-inside: avoid;
            page-break-inside: avoid;
            break-after: page;
            page-break-after: always;
          }

          .print-batch-page:last-child {
            break-after: auto;
            page-break-after: auto;
          }

          .print-batch-document {
            width: 100% !important;
            max-width: 100% !important;
            min-width: 0 !important;
            margin: 0 !important;
            box-shadow: none !important;
            border: none !important;
            transform: scale(var(--print-scale, 1)) !important;
            transform-origin: top left !important;
          }

          .print-batch-page table {
            page-break-inside: auto;
            break-inside: auto;
          }

          .print-batch-page tr {
            page-break-inside: avoid;
            break-inside: avoid;
          }
        }
      `}</style>
    </Layout>
  );
}
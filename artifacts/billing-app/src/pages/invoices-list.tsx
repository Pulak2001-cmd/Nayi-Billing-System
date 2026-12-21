import { useEffect, useMemo, useRef, useState } from 'react';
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
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { Kbd } from '@/components/ui/kbd';
import { InvoiceDocument } from '@/components/invoice-document';
import { getInvoiceOrganization, type InvoiceIssuer } from '@/lib/invoice-organizations';
import { cn } from '@/lib/utils';
import { useAuth } from '@/lib/auth';
import { readInvoiceListView, saveInvoiceListView } from '@/lib/invoice-list-view';
import type { Company, InvoiceOrganization } from '@workspace/api-client-react';
import {
  ArrowDownUp,
  CalendarDays,
  CheckSquare,
  Copy,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ChevronDown,
  ChevronUp,
  Columns3,
  Download,
  Eye,
  FileText,
  Filter,
  IndianRupee,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  Printer,
  Receipt,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

type OrganizationFilter = InvoiceOrganization | 'all';
type SortKey =
  | 'invoiceNumber'
  | 'organization'
  | 'dated'
  | 'buyerName'
  | 'consigneeName'
  | 'totalAmount'
  | 'createdAt';
type SortDirection = 'asc' | 'desc';
type ColumnKey = 'company' | 'date' | 'buyer' | 'consignee' | 'amount';

const columnLabels: Record<ColumnKey, string> = {
  company: 'Company',
  date: 'Date',
  buyer: 'Buyer',
  consignee: 'Consignee',
  amount: 'Amount',
};

function parseInvoiceDate(value: string): Date | null {
  const match = value.trim().match(
    /^(\d{1,2})(?:ST|ND|RD|TH)?\s+([A-Z]+)\s+(\d{4})$/i,
  );
  if (!match) return null;

  const month = [
    'JANUARY',
    'FEBRUARY',
    'MARCH',
    'APRIL',
    'MAY',
    'JUNE',
    'JULY',
    'AUGUST',
    'SEPTEMBER',
    'OCTOBER',
    'NOVEMBER',
    'DECEMBER',
  ].indexOf(match[2].toUpperCase());
  if (month < 0) return null;

  const date = new Date(Number(match[3]), month, Number(match[1]));
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatCurrency(amount: number): string {
  return `₹${amount.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatCreationTime(createdAt: string): string {
  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) return 'Time unavailable';
  return `${date.toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  })} IST`;
}

function IssuerLogo({ issuer, className }: { issuer: InvoiceIssuer; className: string }) {
  const onDark = issuer.logoBackground === 'dark';
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-lg ring-1 ring-black/10',
        className,
      )}
      style={{ backgroundColor: onDark ? issuer.primary : '#ffffff' }}
    >
      <img src={issuer.logo} alt={issuer.logoAlt} className="h-full w-full object-contain p-1" loading="lazy" />
    </span>
  );
}

function IssuerBadge({
  organization,
  company,
}: {
  organization: InvoiceOrganization;
  company: Company | null | undefined;
}) {
  const issuer = getInvoiceOrganization(organization, company);
  return (
    <span className="inline-flex max-w-full min-w-0 items-center gap-2">
      <IssuerLogo issuer={issuer} className="h-7 w-7" />
      <span className="truncate text-sm font-medium text-foreground">{issuer.name}</span>
    </span>
  );
}

export default function InvoicesList() {
  const { data: invoices, isLoading } = useListInvoices();
  const { toast } = useToast();
  const { user } = useAuth();
  const [savedView] = useState(() => readInvoiceListView(user?.id));
  const [searchQuery, setSearchQuery] = useState(savedView?.searchQuery ?? '');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(savedView?.showAdvancedFilters ?? false);
  const [organizationFilter, setOrganizationFilter] =
    useState<OrganizationFilter>(savedView?.organizationFilter ?? 'all');
  const [dateFrom, setDateFrom] = useState(savedView?.dateFrom ?? '');
  const [dateTo, setDateTo] = useState(savedView?.dateTo ?? '');
  const [amountMin, setAmountMin] = useState(savedView?.amountMin ?? '');
  const [amountMax, setAmountMax] = useState(savedView?.amountMax ?? '');
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [isPreparingPrint, setIsPreparingPrint] = useState(false);
  const [printInvoices, setPrintInvoices] = useState<Invoice[]>([]);
  const [currentPage, setCurrentPage] = useState(savedView?.currentPage ?? 1);
  const [pageSize, setPageSize] = useState<number>(savedView?.pageSize ?? 10);
  const [sortKey, setSortKey] = useState<SortKey>(savedView?.sortKey ?? 'createdAt');
  const [sortDirection, setSortDirection] = useState<SortDirection>(savedView?.sortDirection ?? 'desc');
  const [columnVisibility, setColumnVisibility] = useState<Record<ColumnKey, boolean>>(savedView?.columnVisibility ?? {
    company: true,
    date: true,
    buyer: true,
    consignee: true,
    amount: true,
  });

  const hasAdvancedFilters = Boolean(
    organizationFilter !== 'all' ||
      dateFrom ||
      dateTo ||
      amountMin ||
      amountMax,
  );
  const hasActiveFilters = Boolean(searchQuery || hasAdvancedFilters);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const filteredInvoices = useMemo(() => {
    const query = searchQuery.toLowerCase();
    const from = dateFrom ? new Date(`${dateFrom}T00:00:00`) : null;
    const to = dateTo ? new Date(`${dateTo}T23:59:59.999`) : null;
    const min = amountMin === '' ? null : Number(amountMin);
    const max = amountMax === '' ? null : Number(amountMax);

    return invoices?.filter((invoice) => (
      (query === '' ||
        invoice.invoiceNumber.toLowerCase().includes(query) ||
        invoice.buyerName?.toLowerCase().includes(query) ||
        invoice.consigneeName?.toLowerCase().includes(query)) &&
      (organizationFilter === 'all' ||
        invoice.organization === organizationFilter) &&
      (() => {
        if (!from && !to) return true;
        const invoiceDate = parseInvoiceDate(invoice.dated);
        if (!invoiceDate) return false;
        return (!from || invoiceDate >= from) && (!to || invoiceDate <= to);
      })() &&
      (min === null || invoice.totalAmount >= min) &&
      (max === null || invoice.totalAmount <= max)
    ));
  }, [
    amountMax,
    amountMin,
    dateFrom,
    dateTo,
    invoices,
    organizationFilter,
    searchQuery,
  ]);

  const sortedInvoices = useMemo(() => {
    const sortValue = (invoice: Invoice): string | number => {
      switch (sortKey) {
        case 'invoiceNumber':
          return invoice.invoiceNumber.toLowerCase();
        case 'organization':
          return getInvoiceOrganization(invoice.organization, invoice.company).name.toLowerCase();
        case 'dated':
          return parseInvoiceDate(invoice.dated)?.getTime() ?? 0;
        case 'buyerName':
          return invoice.buyerName?.toLowerCase() ?? '';
        case 'consigneeName':
          return invoice.consigneeName?.toLowerCase() ?? '';
        case 'totalAmount':
          return invoice.totalAmount;
        case 'createdAt':
          return new Date(invoice.createdAt).getTime();
      }
    };

    return [...(filteredInvoices ?? [])].sort((left, right) => {
      const leftValue = sortValue(left);
      const rightValue = sortValue(right);
      const comparison =
        typeof leftValue === 'number' && typeof rightValue === 'number'
          ? leftValue - rightValue
          : String(leftValue).localeCompare(String(rightValue), undefined, {
              numeric: true,
              sensitivity: 'base',
            });
      return sortDirection === 'asc' ? comparison : -comparison;
    });
  }, [filteredInvoices, sortDirection, sortKey]);

  const totalPages = Math.max(1, Math.ceil(sortedInvoices.length / pageSize));
  const pageInvoices = sortedInvoices.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );
  const firstVisibleRow = sortedInvoices.length === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const lastVisibleRow = Math.min(currentPage * pageSize, sortedInvoices.length);
  const visibleIds = pageInvoices.map((invoice) => invoice.id);
  const allVisibleSelected =
    visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id));
  const selectedTotal = useMemo(
    () =>
      invoices
        ?.filter((invoice) => selectedIds.has(invoice.id))
        .reduce((total, invoice) => total + invoice.totalAmount, 0) ?? 0,
    [invoices, selectedIds],
  );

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
    setCurrentPage(1);
    if (selectionMode) {
      setSelectedIds(new Set());
    }
  };

  const clearFilters = () => {
    setSearchQuery('');
    setOrganizationFilter('all');
    setDateFrom('');
    setDateTo('');
    setAmountMin('');
    setAmountMax('');
    setCurrentPage(1);
    if (selectionMode) {
      setSelectedIds(new Set());
    }
  };

  const handleAdvancedFilterChange = (
    update: () => void,
  ) => {
    update();
    setCurrentPage(1);
    if (selectionMode) {
      setSelectedIds(new Set());
    }
  };

  useEffect(() => {
    if (invoices === undefined) return;
    setCurrentPage((page) => Math.min(page, totalPages));
  }, [invoices, totalPages]);

  useEffect(() => {
    if (![10, 25, 50, 100].includes(pageSize)) return;
    saveInvoiceListView(user?.id, {
      currentPage,
      pageSize: pageSize as 10 | 25 | 50 | 100,
      searchQuery,
      showAdvancedFilters,
      organizationFilter,
      dateFrom,
      dateTo,
      amountMin,
      amountMax,
      sortKey,
      sortDirection,
      columnVisibility,
    });
  }, [
    user?.id, currentPage, pageSize, searchQuery, showAdvancedFilters,
    organizationFilter, dateFrom, dateTo, amountMin, amountMax,
    sortKey, sortDirection, columnVisibility,
  ]);

  const handleSort = (nextKey: SortKey) => {
    if (sortKey === nextKey) {
      setSortDirection((direction) => (direction === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(nextKey);
      setSortDirection(nextKey === 'createdAt' ? 'desc' : 'asc');
    }
    setCurrentPage(1);
  };

  const toggleColumn = (column: ColumnKey, visible: boolean) => {
    setColumnVisibility((current) => ({ ...current, [column]: visible }));
  };

  const exportCsv = () => {
    if (sortedInvoices.length === 0) {
      toast({
        title: 'No invoices to export',
        description: 'Adjust the filters and try again.',
        variant: 'destructive',
      });
      return;
    }

    const escapeCsv = (value: string | number) =>
      `"${String(value).replaceAll('"', '""')}"`;
    const rows = [
      ['Invoice No.', 'Company', 'Date', 'Buyer', 'Consignee', 'Amount'],
      ...sortedInvoices.map((invoice) => [
        invoice.invoiceNumber,
        getInvoiceOrganization(invoice.organization, invoice.company).name,
        invoice.dated,
        invoice.buyerName ?? '',
        invoice.consigneeName ?? '',
        invoice.totalAmount.toFixed(2),
      ]),
    ];
    const csv = rows.map((row) => row.map(escapeCsv).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `naye-haveli-invoices-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast({
      title: 'CSV exported',
      description: `${sortedInvoices.length} invoice${sortedInvoices.length === 1 ? '' : 's'} exported.`,
    });
  };

  const printInvoicesByIds = async (ids: number[]) => {
    const selectedInvoices = (invoices ?? []).filter((invoice) =>
      ids.includes(invoice.id),
    );
    if (selectedInvoices.length === 0) {
      toast({
        title: 'No invoices selected',
        description: 'Choose at least one invoice before printing.',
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

  const handlePrintSelected = () => printInvoicesByIds([...selectedIds]);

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
          const offset = Math.max(
            0,
            (page.clientWidth - documentElement.scrollWidth * scale) / 2,
          );
          documentElement.style.setProperty('--print-offset', `${offset}px`);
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

  const kpis = useMemo(() => {
    const list = filteredInvoices ?? [];
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);
    const thisMonth = list.filter((invoice) => {
      const date = parseInvoiceDate(invoice.dated);
      return date !== null && date >= monthStart;
    });
    const total = list.reduce((sum, invoice) => sum + invoice.totalAmount, 0);
    return {
      count: list.length,
      total,
      average: list.length > 0 ? total / list.length : 0,
      monthCount: thisMonth.length,
      monthTotal: thisMonth.reduce((sum, invoice) => sum + invoice.totalAmount, 0),
    };
  }, [filteredInvoices]);

  const applyDatePreset = (preset: 'month' | 'last30' | 'year') => {
    const today = new Date();
    const from =
      preset === 'month'
        ? new Date(today.getFullYear(), today.getMonth(), 1)
        : preset === 'year'
          ? new Date(today.getFullYear(), 0, 1)
          : new Date(today.getFullYear(), today.getMonth(), today.getDate() - 29);
    const toInputDate = (date: Date) =>
      `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    handleAdvancedFilterChange(() => {
      setDateFrom(toInputDate(from));
      setDateTo(toInputDate(today));
    });
  };

  const filterChips: { key: string; label: string; onRemove: () => void }[] = [];
  if (searchQuery) {
    filterChips.push({
      key: 'search',
      label: `Search: “${searchQuery}”`,
      onRemove: () => handleSearchChange(''),
    });
  }
  if (organizationFilter !== 'all') {
    const company = invoices?.find((invoice) => invoice.organization === organizationFilter)?.company;
    filterChips.push({
      key: 'organization',
      label: getInvoiceOrganization(organizationFilter, company).name,
      onRemove: () => handleAdvancedFilterChange(() => setOrganizationFilter('all')),
    });
  }
  if (dateFrom || dateTo) {
    filterChips.push({
      key: 'date',
      label: `${dateFrom || 'Any'} → ${dateTo || 'Any'}`,
      onRemove: () =>
        handleAdvancedFilterChange(() => {
          setDateFrom('');
          setDateTo('');
        }),
    });
  }
  if (amountMin || amountMax) {
    filterChips.push({
      key: 'amount',
      label: `₹${amountMin || '0'} – ${amountMax ? `₹${amountMax}` : 'no max'}`,
      onRemove: () =>
        handleAdvancedFilterChange(() => {
          setAmountMin('');
          setAmountMax('');
        }),
    });
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as Element | null;
      if (target?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      event.preventDefault();
      searchInputRef.current?.focus();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const issuerBreakdown = useMemo(() => {
    const byOrganization = new Map<
      InvoiceOrganization,
      { count: number; total: number; company: Company }
    >();
    for (const invoice of invoices ?? []) {
      const entry = byOrganization.get(invoice.organization) ?? {
        count: 0,
        total: 0,
        company: invoice.company,
      };
      entry.count += 1;
      entry.total += invoice.totalAmount;
      byOrganization.set(invoice.organization, entry);
    }
    const grandTotal = Array.from(byOrganization.values()).reduce(
      (sum, entry) => sum + entry.total,
      0,
    );
    return Array.from(byOrganization, ([organization, entry]) => ({
      organization,
      issuer: getInvoiceOrganization(organization, entry.company),
      count: entry.count,
      total: entry.total,
      share: grandTotal > 0 ? (entry.total / grandTotal) * 100 : 0,
    }));
  }, [invoices]);

  if (isLoading) {
    return (
      <Layout>
        <div className="p-4 md:p-8 space-y-4 md:space-y-6">
          <div className="flex items-center justify-between">
            <Skeleton className="h-8 w-36" />
            <Skeleton className="h-9 w-28" />
          </div>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {[0, 1, 2, 3].map((item) => (
              <Skeleton key={item} className="h-20 rounded-lg" />
            ))}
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

         {issuerBreakdown.length > 0 && (
          <section
            className="rounded-2xl border border-card-border bg-gradient-to-br from-primary/10 via-card to-accent/10 p-4 shadow-sm md:p-5"
            data-testid="issuer-strip"
          >
            <div className="mb-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Sparkles className="h-4 w-4 text-primary" />
                Issuers
                <span className="text-xs font-normal text-muted-foreground">· click to filter</span>
              </div>
              {organizationFilter !== 'all' && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => handleAdvancedFilterChange(() => setOrganizationFilter('all'))}
                >
                  Show all
                </Button>
              )}
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {issuerBreakdown.map(({ organization, issuer, count, total, share }) => {
                const active = organizationFilter === organization;
                return (
                  <button
                    key={organization}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      handleAdvancedFilterChange(() =>
                        setOrganizationFilter(active ? 'all' : organization),
                      )
                    }
                    className={cn(
                      'group flex items-center gap-3 rounded-xl border bg-card/80 p-3 text-left transition-all hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      active ? 'border-primary ring-2 ring-primary/30' : 'border-card-border',
                    )}
                    data-testid={`issuer-${organization}`}
                  >
                    <IssuerLogo issuer={issuer} className="h-12 w-12" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-foreground">{issuer.name}</p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {count} invoice{count === 1 ? '' : 's'} · {formatCurrency(total)}
                      </p>
                      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-primary transition-all"
                          style={{ width: `${share}%` }}
                        />
                      </div>
                    </div>
                    <span className="text-xs font-semibold tabular-nums text-muted-foreground">
                      {share.toFixed(0)}%
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4" data-testid="invoice-summary">
          {[
            {
              label: 'Invoices',
              value: kpis.count.toLocaleString('en-IN'),
              hint: hasActiveFilters ? 'Matching current filters' : 'All invoices',
              icon: FileText,
              tone: 'bg-primary/10 text-primary',
            },
            {
              label: 'Total value',
              value: formatCurrency(kpis.total),
              hint: `Average ${formatCurrency(kpis.average)}`,
              icon: IndianRupee,
              tone: 'bg-accent/15 text-accent-foreground',
            },
            {
              label: 'This month',
              value: formatCurrency(kpis.monthTotal),
              hint: `${kpis.monthCount} invoice${kpis.monthCount === 1 ? '' : 's'}`,
              icon: CalendarDays,
              tone: 'bg-chart-2/15 text-chart-2',
            },
            {
              label: 'Selected',
              value: formatCurrency(selectedTotal),
              hint: selectedIds.size > 0 ? `${selectedIds.size} selected for print` : 'Use Select to Print',
              icon: Receipt,
              tone: 'bg-chart-3/15 text-chart-3',
            },
          ].map((stat) => (
            <Card key={stat.label} className="border-card-border bg-card">
              <CardContent className="flex items-start justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{stat.label}</p>
                  <p className="mt-1 truncate text-lg font-semibold text-foreground md:text-2xl">{stat.value}</p>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">{stat.hint}</p>
                </div>
                <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${stat.tone}`}>
                  <stat.icon className="h-4 w-4" />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
           <div className="relative flex-1 max-w-md">
             <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
             <Input
               type="search"
               placeholder="Search invoices..."
               value={searchQuery}
               onChange={(e) => handleSearchChange(e.target.value)}
               ref={searchInputRef}
               className="pl-9 pr-10 h-9"
               data-testid="input-search"
             />
             {!searchQuery && (
               <Kbd className="absolute right-3 top-1/2 -translate-y-1/2 hidden sm:inline-flex" aria-hidden="true">/</Kbd>
             )}
           </div>
           <Button
             type="button"
             variant={showAdvancedFilters ? 'secondary' : 'outline'}
             size="sm"
             onClick={() => setShowAdvancedFilters((visible) => !visible)}
             className="w-full sm:w-auto"
             data-testid="button-advanced-filters"
           >
             <SlidersHorizontal className="w-4 h-4 mr-2" />
             Advanced filters
             {hasAdvancedFilters && (
               <span className="ml-2 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-semibold text-primary-foreground">
                 {[
                   organizationFilter !== 'all',
                   Boolean(dateFrom || dateTo),
                   Boolean(amountMin || amountMax),
                 ].filter(Boolean).length}
               </span>
             )}
           </Button>
        </div>

         {filterChips.length > 0 && (
           <div className="flex flex-wrap items-center gap-2" data-testid="active-filter-chips">
             <span className="text-xs text-muted-foreground">Active filters:</span>
             {filterChips.map((chip) => (
               <button
                 key={chip.key}
                 type="button"
                 onClick={chip.onRemove}
                 aria-label={`Remove filter ${chip.label}`}
                 className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/5 px-2.5 py-1 text-xs font-medium text-primary transition-colors hover:bg-primary/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
               >
                 {chip.label}
                 <X className="h-3 w-3" />
               </button>
             ))}
             <Button type="button" variant="ghost" size="sm" className="h-7 text-xs text-muted-foreground" onClick={clearFilters}>
               Clear all
             </Button>
           </div>
         )}

         {showAdvancedFilters && (
           <Card className="border-dashed border-card-border bg-card/70">
             <CardContent className="p-4 md:p-5">
               <div className="mb-4 flex items-center justify-between gap-3">
                 <div className="flex items-center gap-2">
                   <Filter className="h-4 w-4 text-primary" />
                   <p className="text-sm font-semibold">Filter invoices</p>
                 </div>
                 {hasActiveFilters && (
                   <Button
                     type="button"
                     variant="ghost"
                     size="sm"
                     onClick={clearFilters}
                     className="h-8 text-xs text-muted-foreground"
                     data-testid="button-clear-filters"
                   >
                     <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                     Clear filters
                   </Button>
                 )}
               </div>
               <div className="grid gap-4 md:grid-cols-3">
                 <div className="space-y-2">
                   <Label htmlFor="filter-organization">Issuing organization</Label>
                   <Select
                     value={organizationFilter}
                     onValueChange={(value) =>
                       handleAdvancedFilterChange(() =>
                         setOrganizationFilter(value as OrganizationFilter),
                       )
                     }
                   >
                     <SelectTrigger id="filter-organization" data-testid="select-filter-organization">
                       <SelectValue placeholder="All organizations" />
                     </SelectTrigger>
                     <SelectContent>
                       <SelectItem value="all">All organizations</SelectItem>
                        {Array.from(
                          new Map(
                            (invoices ?? []).map((invoice) => [
                              invoice.organization,
                              invoice.company.name,
                            ]),
                          ),
                        ).map(([key, name]) => (
                          <SelectItem key={key} value={key}>{name}</SelectItem>
                        ))}
                     </SelectContent>
                   </Select>
                 </div>
                 <div className="space-y-2">
                   <Label>Date range</Label>
                   <div className="grid grid-cols-2 gap-2">
                     <Input
                       type="date"
                       aria-label="Filter invoices from date"
                       value={dateFrom}
                       onChange={(e) =>
                         handleAdvancedFilterChange(() =>
                           setDateFrom(e.target.value),
                         )
                       }
                       data-testid="input-filter-date-from"
                     />
                     <Input
                       type="date"
                       aria-label="Filter invoices to date"
                       value={dateTo}
                       onChange={(e) =>
                         handleAdvancedFilterChange(() =>
                           setDateTo(e.target.value),
                         )
                       }
                       data-testid="input-filter-date-to"
                     />
                   </div>
                   <div className="flex flex-wrap gap-1.5 pt-1">
                     {([
                       ['month', 'This month'],
                       ['last30', 'Last 30 days'],
                       ['year', 'This year'],
                     ] as const).map(([preset, label]) => (
                       <Button
                         key={preset}
                         type="button"
                         variant="outline"
                         size="sm"
                         className="h-7 px-2.5 text-xs"
                         onClick={() => applyDatePreset(preset)}
                       >
                         {label}
                       </Button>
                     ))}
                   </div>
                 </div>
                 <div className="space-y-2">
                   <Label>Amount range</Label>
                   <div className="grid grid-cols-2 gap-2">
                     <Input
                       type="number"
                       min="0"
                       step="0.01"
                       placeholder="Min ₹"
                       aria-label="Minimum invoice amount"
                       value={amountMin}
                       onChange={(e) =>
                         handleAdvancedFilterChange(() =>
                           setAmountMin(e.target.value),
                         )
                       }
                       data-testid="input-filter-amount-min"
                     />
                     <Input
                       type="number"
                       min="0"
                       step="0.01"
                       placeholder="Max ₹"
                       aria-label="Maximum invoice amount"
                       value={amountMax}
                       onChange={(e) =>
                         handleAdvancedFilterChange(() =>
                           setAmountMax(e.target.value),
                         )
                       }
                       data-testid="input-filter-amount-max"
                     />
                   </div>
                 </div>
               </div>
           </CardContent>
         </Card>
         )}

        <Card className="border-card-border bg-card">
           <CardHeader className="p-4 md:p-6 flex flex-row items-center justify-between gap-3">
             <CardTitle className="text-lg md:text-xl font-serif">
               All Invoices
               {hasActiveFilters && (
                 <span className="ml-2 text-xs font-normal text-muted-foreground">
                    {sortedInvoices.length} of {invoices?.length ?? 0}
                 </span>
               )}
             </CardTitle>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" variant="outline" size="sm">
                    <Columns3 className="mr-2 h-4 w-4" />
                    Columns
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuLabel>Toggle columns</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {(Object.keys(columnLabels) as ColumnKey[]).map((column) => (
                    <DropdownMenuCheckboxItem
                      key={column}
                      checked={columnVisibility[column]}
                      onCheckedChange={(checked) => toggleColumn(column, checked === true)}
                    >
                      {columnLabels[column]}
                    </DropdownMenuCheckboxItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
              <Button type="button" variant="outline" size="sm" onClick={exportCsv}>
                <Download className="mr-2 h-4 w-4" />
                <span className="hidden sm:inline">Export CSV</span>
                <span className="sm:hidden">Export</span>
              </Button>
              {selectionMode && (
                <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1 text-xs md:text-sm text-muted-foreground">
                  <button
                    type="button"
                    onClick={toggleSelectVisible}
                    className="font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
                    disabled={visibleIds.length === 0}
                    data-testid="button-toggle-select-all"
                  >
                    {allVisibleSelected ? 'Clear page' : 'Select page'}
                  </button>
                  <span aria-live="polite">{selectedIds.size} selected</span>
                  <span className="font-semibold text-foreground" aria-live="polite">
                    Total: {formatCurrency(selectedTotal)}
                  </span>
                </div>
              )}
            </div>
          </CardHeader>
          <CardContent className="p-0 md:p-6 md:pt-0">
             {sortedInvoices.length === 0 ? (
              <div className="text-center py-10 px-4">
                <span className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-primary/10"><FileText className="h-6 w-6 text-primary" /></span>
                <p className="text-muted-foreground mb-3 text-sm">
                   {hasActiveFilters
                     ? 'No invoices match the current filters'
                     : 'No invoices yet'}
                </p>
                 {!hasActiveFilters && (
                  <Link href="/invoices/new" className="text-primary hover:underline font-medium text-sm">
                    Create your first invoice
                  </Link>
                )}
              </div>
            ) : (
              <>
                <div className="md:hidden divide-y divide-border">
                  {pageInvoices.map((invoice) => {
                    const issuer = getInvoiceOrganization(invoice.organization, invoice.company);
                    const body = (
                      <>
                        <IssuerLogo issuer={issuer} className="h-10 w-10" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-mono text-xs font-semibold text-primary truncate">{invoice.invoiceNumber}</p>
                            <p className="shrink-0 text-sm font-semibold text-foreground tabular-nums">
                              {formatCurrency(invoice.totalAmount)}
                            </p>
                          </div>
                          <p className="truncate text-xs font-medium text-foreground">{issuer.name}</p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {invoice.dated} · Created {formatCreationTime(invoice.createdAt)}
                          </p>
                          {invoice.buyerName && (
                            <p className="mt-0.5 truncate text-xs text-foreground">{invoice.buyerName}</p>
                          )}
                        </div>
                      </>
                    );
                    return selectionMode ? (
                      <label
                        key={invoice.id}
                        className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/50 cursor-pointer"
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
                        {body}
                      </label>
                    ) : (
                      <Link
                        key={invoice.id}
                        href={`/invoices/${invoice.id}`}
                        className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/50"
                        data-testid={`row-invoice-${invoice.id}`}
                      >
                        {body}
                        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                      </Link>
                    );
                  })}
                </div>

                 <div className="hidden md:block max-h-[min(65vh,720px)] overflow-auto">
                  <table className="w-full">
                     <thead className="sticky top-0 z-10 bg-card">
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
                         <th className="text-left py-3 px-4 text-sm font-semibold text-muted-foreground">
                           <button type="button" onClick={() => handleSort('invoiceNumber')} className="inline-flex items-center gap-1 hover:text-foreground">
                             Invoice No.
                             {sortKey === 'invoiceNumber' ? (sortDirection === 'asc' ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />) : <ArrowDownUp className="h-3.5 w-3.5 opacity-50" />}
                           </button>
                         </th>
                         {columnVisibility.company && (
                           <th className="text-left py-3 px-4 text-sm font-semibold text-muted-foreground">
                             <button type="button" onClick={() => handleSort('organization')} className="inline-flex items-center gap-1 hover:text-foreground">
                               Company
                               {sortKey === 'organization' ? (sortDirection === 'asc' ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />) : <ArrowDownUp className="h-3.5 w-3.5 opacity-50" />}
                             </button>
                           </th>
                         )}
                         {columnVisibility.date && (
                           <th className="text-left py-3 px-4 text-sm font-semibold text-muted-foreground">
                             <button type="button" onClick={() => handleSort('dated')} className="inline-flex items-center gap-1 hover:text-foreground">
                               Date
                               {sortKey === 'dated' ? (sortDirection === 'asc' ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />) : <ArrowDownUp className="h-3.5 w-3.5 opacity-50" />}
                             </button>
                           </th>
                         )}
                         {columnVisibility.buyer && (
                           <th className="text-left py-3 px-4 text-sm font-semibold text-muted-foreground">
                             <button type="button" onClick={() => handleSort('buyerName')} className="inline-flex items-center gap-1 hover:text-foreground">
                               Buyer
                               {sortKey === 'buyerName' ? (sortDirection === 'asc' ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />) : <ArrowDownUp className="h-3.5 w-3.5 opacity-50" />}
                             </button>
                           </th>
                         )}
                         {columnVisibility.consignee && (
                           <th className="text-left py-3 px-4 text-sm font-semibold text-muted-foreground">
                             <button type="button" onClick={() => handleSort('consigneeName')} className="inline-flex items-center gap-1 hover:text-foreground">
                               Consignee
                               {sortKey === 'consigneeName' ? (sortDirection === 'asc' ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />) : <ArrowDownUp className="h-3.5 w-3.5 opacity-50" />}
                             </button>
                           </th>
                         )}
                         {columnVisibility.amount && (
                           <th className="text-right py-3 px-4 text-sm font-semibold text-muted-foreground">
                             <button type="button" onClick={() => handleSort('totalAmount')} className="ml-auto inline-flex items-center gap-1 hover:text-foreground">
                               Amount
                               {sortKey === 'totalAmount' ? (sortDirection === 'asc' ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />) : <ArrowDownUp className="h-3.5 w-3.5 opacity-50" />}
                             </button>
                           </th>
                         )}
                        <th className="text-center py-3 px-4 text-sm font-semibold text-muted-foreground">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                       {pageInvoices.map((invoice) => (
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
                          {columnVisibility.company && (
                            <td className="py-3 px-4">
                              <IssuerBadge organization={invoice.organization} company={invoice.company} />
                            </td>
                          )}
                          {columnVisibility.date && (
                            <td className="py-3 px-4 text-sm text-foreground">
                              <p>{invoice.dated}</p>
                              <p className="mt-0.5 text-xs text-muted-foreground">Created {formatCreationTime(invoice.createdAt)}</p>
                            </td>
                          )}
                          {columnVisibility.buyer && <td className="py-3 px-4 text-sm text-foreground">{invoice.buyerName || '—'}</td>}
                          {columnVisibility.consignee && <td className="py-3 px-4 text-sm text-foreground">{invoice.consigneeName || '—'}</td>}
                          {columnVisibility.amount && (
                            <td className="py-3 px-4 text-right font-semibold tabular-nums text-foreground">
                              {formatCurrency(invoice.totalAmount)}
                            </td>
                          )}
                          <td className="py-3 px-4 text-center">
                            <div className="flex items-center justify-center gap-1">
                              <Link href={`/invoices/${invoice.id}`}>
                                <Button variant="outline" size="sm" data-testid={`button-view-${invoice.id}`}>
                                  View
                                </Button>
                              </Link>
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8"
                                    aria-label={`More actions for invoice ${invoice.invoiceNumber}`}
                                    data-testid={`button-actions-${invoice.id}`}
                                  >
                                    <MoreHorizontal className="h-4 w-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuItem asChild>
                                    <Link href={`/invoices/${invoice.id}`}>
                                      <Eye className="mr-2 h-4 w-4" />
                                      View details
                                    </Link>
                                  </DropdownMenuItem>
                                  <DropdownMenuItem asChild>
                                    <Link href={`/invoices/${invoice.id}/edit`}>
                                      <Pencil className="mr-2 h-4 w-4" />
                                      Edit invoice
                                    </Link>
                                  </DropdownMenuItem>
                                  <DropdownMenuItem asChild>
                                    <Link href={`/invoices/new?duplicate=${invoice.id}`} data-testid={`button-duplicate-${invoice.id}`}>
                                      <Copy className="mr-2 h-4 w-4" />
                                      Duplicate invoice
                                    </Link>
                                  </DropdownMenuItem>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem onSelect={() => void printInvoicesByIds([invoice.id])}>
                                    <Printer className="mr-2 h-4 w-4" />
                                    Print invoice
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </CardContent>
           {sortedInvoices.length > 0 && (
             <div className="flex flex-col gap-4 border-t border-border px-4 py-4 md:flex-row md:items-center md:justify-between md:px-6">
               <div className="text-xs text-muted-foreground" aria-live="polite">
                 Showing <span className="font-medium text-foreground">{firstVisibleRow}</span>–<span className="font-medium text-foreground">{lastVisibleRow}</span> of{' '}
                 <span className="font-medium text-foreground">{sortedInvoices.length}</span> invoices
                 {selectedIds.size > 0 && (
                   <span className="ml-2 text-primary">· {selectedIds.size} selected</span>
                 )}
               </div>
               <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-end">
                 <div className="flex items-center gap-2">
                   <Label htmlFor="invoice-page-size" className="whitespace-nowrap text-xs text-muted-foreground">
                     Rows per page
                   </Label>
                   <Select
                     value={String(pageSize)}
                     onValueChange={(value) => {
                       setPageSize(Number(value));
                       setCurrentPage(1);
                     }}
                   >
                     <SelectTrigger id="invoice-page-size" className="h-8 w-[76px] text-xs">
                       <SelectValue />
                     </SelectTrigger>
                     <SelectContent>
                       {[10, 25, 50, 100].map((size) => (
                         <SelectItem key={size} value={String(size)}>{size}</SelectItem>
                       ))}
                     </SelectContent>
                   </Select>
                 </div>
                 <div className="flex items-center justify-end gap-1">
                   <Button
                     type="button"
                     variant="outline"
                     size="icon"
                     className="h-8 w-8"
                     onClick={() => setCurrentPage(1)}
                     disabled={currentPage === 1}
                     aria-label="Go to first page"
                   >
                     <ChevronsLeft className="h-4 w-4" />
                   </Button>
                   <Button
                     type="button"
                     variant="outline"
                     size="sm"
                     className="h-8"
                     onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                     disabled={currentPage === 1}
                   >
                     Previous
                   </Button>
                   <span className="min-w-[92px] text-center text-xs text-muted-foreground" aria-live="polite">
                     Page <span className="font-medium text-foreground">{currentPage}</span> of {totalPages}
                   </span>
                   <Button
                     type="button"
                     variant="outline"
                     size="sm"
                     className="h-8"
                     onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))}
                     disabled={currentPage === totalPages}
                   >
                     Next
                   </Button>
                   <Button
                     type="button"
                     variant="outline"
                     size="icon"
                     className="h-8 w-8"
                     onClick={() => setCurrentPage(totalPages)}
                     disabled={currentPage === totalPages}
                     aria-label="Go to last page"
                   >
                     <ChevronsRight className="h-4 w-4" />
                   </Button>
                 </div>
               </div>
             </div>
           )}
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
          transform: translateX(var(--print-offset, 0px)) scale(var(--print-scale, 1));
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
            transform: translateX(var(--print-offset, 0px)) scale(var(--print-scale, 1)) !important;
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
import { useState } from 'react';
import { useLocation } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import {
  getGetNextInvoiceNumberQueryKey,
  useCreateInvoice,
  useGetNextInvoiceNumber,
  useImportOrdersFromPdfs,
  getNextInvoiceNumber,
  getListInvoicesQueryKey,
  getGetInvoiceStatsQueryKey,
} from '@workspace/api-client-react';
import type {
  InvoiceItemInput,
  OrderPdfImportResponse,
} from '@workspace/api-client-react';
import { Layout } from '@/components/layout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { useToast } from '@/hooks/use-toast';
import {
  Plus,
  Trash2,
  ArrowLeft,
  FileUp,
  Loader2,
  CircleCheck,
  TriangleAlert,
  RefreshCw,
  SkipForward,
  FileText,
} from 'lucide-react';
import { Link } from 'wouter';

const MAX_ORDER_PDF_SIZE = 10 * 1024 * 1024;
const MAX_BATCH_ORDER_PDFS = 5;

interface InvoiceFormItem {
  id: string;
  description: string;
  hsnSac: string;
  quantity: number | '';
  unit: string;
  rate: number | '';
}

type OrderDraftStatus = 'pending' | 'reviewing' | 'completed' | 'failed' | 'skipped';

interface OrderDraft {
  id: string;
  file: File;
  fileName: string;
  data: OrderPdfImportResponse | null;
  error: string | null;
  status: OrderDraftStatus;
}

// Format today's date as "1ST JULY 2026" style
function formatDateToText(isoDate: string): string {
  if (!isoDate) return '';
  const d = new Date(isoDate + 'T00:00:00');
  const day = d.getDate();
  const suffix = day === 1 || day === 21 || day === 31 ? 'ST' : day === 2 || day === 22 ? 'ND' : day === 3 || day === 23 ? 'RD' : 'TH';
  const months = ['JANUARY','FEBRUARY','MARCH','APRIL','MAY','JUNE','JULY','AUGUST','SEPTEMBER','OCTOBER','NOVEMBER','DECEMBER'];
  return `${day}${suffix} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

function todayISO(): string {
  return new Date().toISOString().split('T')[0];
}

export default function InvoiceForm() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const createInvoice = useCreateInvoice();
  const importOrders = useImportOrdersFromPdfs();
  const { data: nextNumberData } = useGetNextInvoiceNumber();
  const [orderPdfs, setOrderPdfs] = useState<File[]>([]);
  const [orderDrafts, setOrderDrafts] = useState<OrderDraft[]>([]);
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);
  const [importedFileName, setImportedFileName] = useState('');
  const [importWarnings, setImportWarnings] = useState<string[]>([]);

  const [invoiceNumber, setInvoiceNumber] = useState('');

  // Once the server returns the next number, pre-fill if field is still empty
  if (nextNumberData?.invoiceNumber && invoiceNumber === '') {
    setInvoiceNumber(nextNumberData.invoiceNumber);
  }
  const [datedISO, setDatedISO] = useState(todayISO());
  const [consigneeName, setConsigneeName] = useState('THE DISTRICT MAGISTRATE');
  const [consigneeAddress, setConsigneeAddress] = useState('COLLECTORATE BUILDING, BERHAMPORE MURSHIDABAD');
  const [consigneeState, setConsigneeState] = useState('West Bengal, Code: 19');
  const [consigneePin, setConsigneePin] = useState('742101');
  const [buyerName, setBuyerName] = useState('');
  const [buyerAddress, setBuyerAddress] = useState('');
  const [buyerState, setBuyerState] = useState('');
  const [buyerPin, setBuyerPin] = useState('');
  const [buyerOrderNo, setBuyerOrderNo] = useState('');
  const [buyerOrderDate, setBuyerOrderDate] = useState('');
  const [purpose, setPurpose] = useState('');
  const [termsOfDelivery, setTermsOfDelivery] = useState('Service + Packet Delivery');
  const [modeOfPayment, setModeOfPayment] = useState('A/C Payee');

  const [items, setItems] = useState<InvoiceFormItem[]>([
    { id: '1', description: '', hsnSac: '', quantity: 1, unit: 'NOS.', rate: 0 },
  ]);

  const addItem = () => {
    setItems([
      ...items,
      { id: Date.now().toString(), description: '', hsnSac: '', quantity: 1, unit: 'NOS.', rate: 0 },
    ]);
  };

  const removeItem = (id: string) => {
    if (items.length > 1) setItems(items.filter((item) => item.id !== id));
  };

  const updateItem = (id: string, field: keyof InvoiceFormItem, value: string | number) => {
    setItems(items.map((item) => item.id === id ? { ...item, [field]: value } : item));
  };

  const applyImportedOrder = (data: OrderPdfImportResponse, fileName: string) => {
    setBuyerName(data.buyerName ?? '');
    setBuyerAddress(data.buyerAddress ?? '');
    setBuyerState(data.buyerState ?? '');
    setBuyerPin(data.buyerPin ?? '');
    setBuyerOrderNo(data.buyerOrderNo ?? '');
    setBuyerOrderDate(data.buyerOrderDate ?? '');
    setPurpose(data.purpose ?? '');
    setTermsOfDelivery('Service + Packet Delivery');
    setModeOfPayment('A/C Payee');

    setItems(
      data.items.map((item, index) => ({
        id: `imported-${Date.now()}-${index}`,
        description: item.description,
        hsnSac: item.hsnSac ?? '',
        quantity: item.quantity ?? '',
        unit: item.unit ?? '',
        rate: item.rate ?? '',
      })),
    );
    setImportedFileName(fileName);
    setImportWarnings(data.warnings);
  };

  const handleOrderPdfsChange = (files: File[]) => {
    setImportedFileName('');
    setImportWarnings([]);
    setOrderDrafts([]);
    setActiveDraftId(null);

    if (files.length === 0) {
      setOrderPdfs([]);
      return;
    }

    if (files.length > MAX_BATCH_ORDER_PDFS) {
      setOrderPdfs([]);
      toast({
        title: 'Too many PDFs',
        description: `Please select up to ${MAX_BATCH_ORDER_PDFS} PDFs at a time.`,
        variant: 'destructive',
      });
      return;
    }

    const invalidFile = files.find(
      (file) =>
        file.type !== 'application/pdf' ||
        !file.name.toLowerCase().endsWith('.pdf'),
    );
    if (invalidFile) {
      setOrderPdfs([]);
      toast({
        title: 'Invalid file',
        description: `${invalidFile.name} is not a PDF.`,
        variant: 'destructive',
      });
      return;
    }

    const oversizedFile = files.find((file) => file.size > MAX_ORDER_PDF_SIZE);
    if (oversizedFile) {
      setOrderPdfs([]);
      toast({
        title: 'PDF is too large',
        description: `${oversizedFile.name} is larger than 10 MB.`,
        variant: 'destructive',
      });
      return;
    }

    setOrderPdfs(files);
  };

  const handleImportOrders = () => {
    if (orderPdfs.length === 0) {
      toast({
        title: 'Select order PDFs',
        description: 'Choose one or more PDF files before starting the AI import.',
        variant: 'destructive',
      });
      return;
    }

    importOrders.mutate(
      { data: { files: orderPdfs } },
      {
        onSuccess: (response) => {
          const batchId = Date.now();
          const drafts: OrderDraft[] = response.results.map((result, index) => ({
            id: `order-draft-${batchId}-${index}`,
            file: orderPdfs[index],
            fileName: result.fileName,
            data: result.data,
            error: result.error,
            status: result.data ? 'pending' : 'failed',
          }));
          const firstSuccessfulDraft = drafts.find((draft) => draft.data);

          if (firstSuccessfulDraft?.data) {
            firstSuccessfulDraft.status = 'reviewing';
            setActiveDraftId(firstSuccessfulDraft.id);
            applyImportedOrder(
              firstSuccessfulDraft.data,
              firstSuccessfulDraft.fileName,
            );
          } else {
            setImportedFileName('');
            setImportWarnings([]);
          }

          setOrderDrafts(drafts);
          toast({
            title: firstSuccessfulDraft ? 'Orders imported' : 'No PDFs could be imported',
            description: firstSuccessfulDraft
              ? 'Review and finalize each invoice draft one by one.'
              : 'Retry the failed PDFs or choose clearer copies.',
            variant: firstSuccessfulDraft ? 'default' : 'destructive',
          });
        },
        onError: (error) => {
          const errorData =
            typeof error === 'object' && error !== null && 'data' in error
              ? (error as { data?: { error?: string } }).data
              : undefined;
          toast({
            title: 'Import failed',
            description:
              errorData?.error ||
              error.message ||
              'The PDF could not be analyzed. Please try again.',
            variant: 'destructive',
          });
        },
      },
    );
  };

  const handleRetryDraft = (draft: OrderDraft) => {
    importOrders.mutate(
      { data: { files: [draft.file] } },
      {
        onSuccess: (response) => {
          const result = response.results[0];
          if (!result?.data) {
            setOrderDrafts((current) =>
              current.map((item) =>
                item.id === draft.id
                  ? {
                      ...item,
                      status: 'failed',
                      error: result?.error || 'The PDF could not be extracted.',
                    }
                  : item,
              ),
            );
            return;
          }

          const shouldReviewNow = activeDraftId === null;
          setOrderDrafts((current) =>
            current.map((item) =>
              item.id === draft.id
                ? {
                    ...item,
                    data: result.data,
                    error: null,
                    status: shouldReviewNow ? 'reviewing' : 'pending',
                  }
                : item,
            ),
          );

          if (shouldReviewNow) {
            setActiveDraftId(draft.id);
            applyImportedOrder(result.data, draft.fileName);
          }

          toast({
            title: 'PDF imported',
            description: shouldReviewNow
              ? 'Review this invoice draft before finalizing it.'
              : 'The recovered draft was added back to the review queue.',
          });
        },
        onError: (error) => {
          toast({
            title: 'Retry failed',
            description: error.message || 'The PDF could not be analyzed.',
            variant: 'destructive',
          });
        },
      },
    );
  };

  const handleSkipDraft = (draftId: string) => {
    setOrderDrafts((current) =>
      current.map((draft) =>
        draft.id === draftId ? { ...draft, status: 'skipped' } : draft,
      ),
    );

    const unresolvedDraftRemains = orderDrafts.some(
      (draft) =>
        draft.id !== draftId &&
        (draft.status === 'pending' ||
          draft.status === 'reviewing' ||
          draft.status === 'failed'),
    );
    if (!unresolvedDraftRemains && activeDraftId === null) {
      toast({
        title: 'Batch complete',
        description: 'All available invoice drafts have been finalized or skipped.',
      });
      setLocation('/invoices');
    }
  };

  const activeDraft = orderDrafts.find((draft) => draft.id === activeDraftId);
  const completedDraftCount = orderDrafts.filter(
    (draft) => draft.status === 'completed',
  ).length;
  const reviewableDraftCount = orderDrafts.filter(
    (draft) =>
      draft.status === 'pending' ||
      draft.status === 'reviewing' ||
      draft.status === 'completed',
  ).length;
  const hasOpenDrafts = orderDrafts.some(
    (draft) =>
      draft.status === 'pending' ||
      draft.status === 'reviewing' ||
      draft.status === 'failed',
  );

  const totalAmount = items.reduce(
    (sum, item) => sum + Number(item.quantity) * Number(item.rate),
    0,
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!invoiceNumber.trim()) {
      toast({ title: 'Error', description: 'Invoice number is required', variant: 'destructive' });
      return;
    }

    if (items.some((item) => !item.description.trim())) {
      toast({ title: 'Error', description: 'All items must have a description', variant: 'destructive' });
      return;
    }

    if (
      items.some(
        (item) =>
          item.quantity === '' ||
          !Number.isFinite(item.quantity) ||
          item.quantity <= 0 ||
          !item.unit.trim() ||
          item.rate === '' ||
          !Number.isFinite(item.rate) ||
          item.rate < 0,
      )
    ) {
      toast({
        title: 'Check imported items',
        description: 'Every item needs a quantity, unit, and rate before the invoice can be created.',
        variant: 'destructive',
      });
      return;
    }

    const invoiceItems: InvoiceItemInput[] = items.map((item) => ({
      description: item.description,
      hsnSac: item.hsnSac || null,
      quantity: Number(item.quantity),
      unit: item.unit,
      rate: Number(item.rate),
    }));

    createInvoice.mutate(
      {
        data: {
          invoiceNumber,
          dated: formatDateToText(datedISO),
          consigneeName: consigneeName || null,
          consigneeAddress: consigneeAddress || null,
          consigneeState: consigneeState || null,
          consigneePin: consigneePin || null,
          buyerName: buyerName || null,
          buyerAddress: buyerAddress || null,
          buyerState: buyerState || null,
          buyerPin: buyerPin || null,
          buyerOrderNo: buyerOrderNo || null,
          buyerOrderDate: buyerOrderDate || null,
          purpose: purpose || null,
          termsOfDelivery: termsOfDelivery || null,
          modeOfPayment: modeOfPayment || null,
          items: invoiceItems,
        },
      },
      {
        onSuccess: async (invoice) => {
          queryClient.invalidateQueries({ queryKey: getListInvoicesQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetInvoiceStatsQueryKey() });
          queryClient.invalidateQueries({
            queryKey: getGetNextInvoiceNumberQueryKey(),
          });

          if (activeDraft) {
            const nextDraft = orderDrafts.find(
              (draft) =>
                draft.id !== activeDraft.id && draft.status === 'pending',
            );
            const failedDraftsRemain = orderDrafts.some(
              (draft) => draft.status === 'failed',
            );

            setOrderDrafts((current) =>
              current.map((draft) => {
                if (draft.id === activeDraft.id) {
                  return { ...draft, status: 'completed' };
                }
                if (draft.id === nextDraft?.id) {
                  return { ...draft, status: 'reviewing' };
                }
                return draft;
              }),
            );

            if (nextDraft?.data) {
              const nextNumber = await queryClient.fetchQuery({
                queryKey: getGetNextInvoiceNumberQueryKey(),
                queryFn: () => getNextInvoiceNumber(),
              });
              setInvoiceNumber(nextNumber.invoiceNumber);
              setActiveDraftId(nextDraft.id);
              applyImportedOrder(nextDraft.data, nextDraft.fileName);
              toast({
                title: 'Invoice finalized',
                description: `Now reviewing ${nextDraft.fileName}.`,
              });
              window.scrollTo({ top: 0, behavior: 'smooth' });
              return;
            }

            if (failedDraftsRemain) {
              const nextNumber = await queryClient.fetchQuery({
                queryKey: getGetNextInvoiceNumberQueryKey(),
                queryFn: () => getNextInvoiceNumber(),
              });
              setInvoiceNumber(nextNumber.invoiceNumber);
              setActiveDraftId(null);
              setImportedFileName('');
              setImportWarnings([]);
              toast({
                title: 'Invoice finalized',
                description: 'Retry or skip the remaining failed PDFs.',
              });
              window.scrollTo({ top: 0, behavior: 'smooth' });
              return;
            }
          }

          toast({ title: 'Success', description: 'Invoice created successfully' });
          setLocation(`/invoices/${invoice.id}`);
        },
        onError: async (error) => {
          if (error.status === 409) {
            queryClient.invalidateQueries({
              queryKey: getGetNextInvoiceNumberQueryKey(),
            });
            const nextNumber = await queryClient.fetchQuery({
              queryKey: getGetNextInvoiceNumberQueryKey(),
              queryFn: () => getNextInvoiceNumber(),
            });
            setInvoiceNumber(nextNumber.invoiceNumber);
            toast({
              title: 'Invoice number refreshed',
              description:
                'That invoice number was already used. Review the new number and finalize again.',
              variant: 'destructive',
            });
            return;
          }
          toast({
            title: 'Error',
            description: error.message || 'Failed to create invoice',
            variant: 'destructive',
          });
        },
      }
    );
  };

  return (
    <Layout>
      <div className="p-4 md:p-8 space-y-4 md:space-y-6">
        <div className="flex items-center gap-4">
          <Link href="/invoices">
            <Button variant="outline" size="icon" data-testid="button-back">
              <ArrowLeft className="w-5 h-5" />
            </Button>
          </Link>
          <div>
            <h1 className="text-2xl md:text-4xl font-serif font-bold text-foreground mb-1" data-testid="text-page-title">
              Create Invoice
            </h1>
            <p className="text-sm text-muted-foreground">Fill in the details to generate a new tax invoice</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <Card className="border-primary/30 bg-primary/5 overflow-hidden">
            <CardHeader className="pb-4">
              <CardTitle className="text-xl font-serif flex items-center gap-2">
                <FileUp className="w-5 h-5 text-primary" />
                Import Order Copies with AI
              </CardTitle>
              <p className="text-sm text-muted-foreground">
                Upload up to five order-copy PDFs together. Each PDF becomes a
                separate invoice draft for you to review and finalize.
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-col md:flex-row md:items-end gap-3">
                <div className="flex-1 space-y-2">
                  <Label htmlFor="orderPdfs">Order PDFs</Label>
                  <Input
                    id="orderPdfs"
                    type="file"
                    accept="application/pdf,.pdf"
                    multiple
                    disabled={importOrders.isPending || hasOpenDrafts}
                    onChange={(event) =>
                      handleOrderPdfsChange(
                        event.target.files
                          ? Array.from(event.target.files)
                          : [],
                      )
                    }
                    data-testid="input-order-pdfs"
                  />
                  <p className="text-xs text-muted-foreground">
                    Up to 5 PDFs, maximum 10 MB each. Consignee, invoice number,
                    and invoice date stay controlled by this app.
                  </p>
                </div>
                <Button
                  type="button"
                  onClick={handleImportOrders}
                  disabled={
                    orderPdfs.length === 0 ||
                    importOrders.isPending ||
                    orderDrafts.length > 0
                  }
                  data-testid="button-import-orders"
                >
                  {importOrders.isPending ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Reading PDFs...
                    </>
                  ) : (
                    <>
                      <FileUp className="w-4 h-4 mr-2" />
                      Extract {orderPdfs.length || ''} Order
                      {orderPdfs.length === 1 ? '' : 's'}
                    </>
                  )}
                </Button>
              </div>

              {orderPdfs.length > 0 && orderDrafts.length === 0 && (
                <div className="rounded-lg border border-border bg-background/70 p-3">
                  <p className="text-sm font-medium mb-2">
                    Selected {orderPdfs.length} PDF{orderPdfs.length === 1 ? '' : 's'}
                  </p>
                  <ul className="space-y-1.5">
                    {orderPdfs.map((file, index) => (
                      <li
                        key={`${file.name}-${file.lastModified}-${index}`}
                        className="flex items-center gap-2 text-sm text-muted-foreground"
                      >
                        <FileText className="w-4 h-4 shrink-0" />
                        <span className="truncate">{file.name}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {orderDrafts.length > 0 && (
                <div
                  className="rounded-lg border border-border bg-background/80 p-3 space-y-3"
                  data-testid="order-review-queue"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold">Invoice review queue</p>
                    <p className="text-xs text-muted-foreground">
                      {completedDraftCount} finalized · {reviewableDraftCount - completedDraftCount} awaiting review
                    </p>
                  </div>
                  <div className="space-y-2">
                    {orderDrafts.map((draft, index) => {
                      const statusLabel =
                        draft.status === 'reviewing'
                          ? 'Reviewing now'
                          : draft.status === 'completed'
                            ? 'Finalized'
                            : draft.status === 'failed'
                              ? 'Import failed'
                              : draft.status === 'skipped'
                                ? 'Skipped'
                                : 'Waiting';
                      const statusClass =
                        draft.status === 'completed'
                          ? 'bg-emerald-100 text-emerald-800'
                          : draft.status === 'reviewing'
                            ? 'bg-primary/10 text-primary'
                            : draft.status === 'failed'
                              ? 'bg-destructive/10 text-destructive'
                              : 'bg-muted text-muted-foreground';

                      return (
                        <div
                          key={draft.id}
                          className="rounded-md border border-border bg-card p-3"
                          data-testid={`order-draft-${index}`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 flex items-start gap-2">
                              <FileText className="w-4 h-4 mt-0.5 shrink-0 text-muted-foreground" />
                              <div className="min-w-0">
                                <p className="text-sm font-medium truncate">{draft.fileName}</p>
                                {draft.error && draft.status === 'failed' && (
                                  <p className="text-xs text-destructive mt-1">{draft.error}</p>
                                )}
                              </div>
                            </div>
                            <span className={`shrink-0 rounded-full px-2 py-1 text-xs font-medium ${statusClass}`}>
                              {statusLabel}
                            </span>
                          </div>
                          {draft.status === 'failed' && (
                            <div className="flex gap-2 mt-3">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => handleRetryDraft(draft)}
                                disabled={importOrders.isPending}
                                data-testid={`button-retry-draft-${index}`}
                              >
                                <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
                                Retry
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => handleSkipDraft(draft.id)}
                                disabled={importOrders.isPending}
                                data-testid={`button-skip-draft-${index}`}
                              >
                                <SkipForward className="w-3.5 h-3.5 mr-1.5" />
                                Skip
                              </Button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {importedFileName && (
                <Alert className="border-emerald-600/30 bg-emerald-50 text-emerald-950">
                  <CircleCheck className="h-4 w-4 text-emerald-700" />
                  <AlertTitle>
                    Reviewing invoice {Math.min(completedDraftCount + 1, reviewableDraftCount)} of {reviewableDraftCount}
                  </AlertTitle>
                  <AlertDescription>
                    <p>
                      Imported from <strong>{importedFileName}</strong>. Please
                      check every field and line item before finalizing this invoice.
                    </p>
                  </AlertDescription>
                </Alert>
              )}

              {importWarnings.length > 0 && (
                <Alert className="border-amber-500/40 bg-amber-50 text-amber-950">
                  <TriangleAlert className="h-4 w-4 text-amber-700" />
                  <AlertTitle>Needs your review</AlertTitle>
                  <AlertDescription>
                    <ul className="list-disc pl-5 space-y-1">
                      {importWarnings.map((warning, index) => (
                        <li key={`${warning}-${index}`}>{warning}</li>
                      ))}
                    </ul>
                  </AlertDescription>
                </Alert>
              )}
            </CardContent>
          </Card>

          {/* Invoice Details */}
          <Card className="border-card-border bg-card">
            <CardHeader>
              <CardTitle className="text-xl font-serif">Invoice Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="invoiceNumber">Invoice Number *</Label>
                  <Input
                    id="invoiceNumber"
                    value={invoiceNumber}
                    onChange={(e) => setInvoiceNumber(e.target.value)}
                    className="font-mono"
                    required
                    data-testid="input-invoice-number"
                  />
                </div>
                <div>
                  <Label htmlFor="datedISO">Invoice Date *</Label>
                  <Input
                    id="datedISO"
                    type="date"
                    value={datedISO}
                    onChange={(e) => setDatedISO(e.target.value)}
                    required
                    data-testid="input-date"
                  />
                  {datedISO && (
                    <p className="text-xs text-muted-foreground mt-1">Will appear as: {formatDateToText(datedISO)}</p>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Consignee & Buyer */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="border-card-border bg-card">
              <CardHeader>
                <CardTitle className="text-xl font-serif">Consignee (Ship To)</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label htmlFor="consigneeName">Name</Label>
                  <Input id="consigneeName" value={consigneeName} onChange={(e) => setConsigneeName(e.target.value)} data-testid="input-consignee-name" />
                </div>
                <div>
                  <Label htmlFor="consigneeAddress">Address</Label>
                  <Input id="consigneeAddress" value={consigneeAddress} onChange={(e) => setConsigneeAddress(e.target.value)} data-testid="input-consignee-address" />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="consigneeState">State</Label>
                    <Input id="consigneeState" value={consigneeState} onChange={(e) => setConsigneeState(e.target.value)} data-testid="input-consignee-state" />
                  </div>
                  <div>
                    <Label htmlFor="consigneePin">PIN</Label>
                    <Input id="consigneePin" value={consigneePin} onChange={(e) => setConsigneePin(e.target.value)} data-testid="input-consignee-pin" />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="border-card-border bg-card">
              <CardHeader>
                <CardTitle className="text-xl font-serif">Buyer (Bill To)</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label htmlFor="buyerName">Name</Label>
                  <Input id="buyerName" value={buyerName} onChange={(e) => setBuyerName(e.target.value)} data-testid="input-buyer-name" />
                </div>
                <div>
                  <Label htmlFor="buyerAddress">Address</Label>
                  <Input id="buyerAddress" value={buyerAddress} onChange={(e) => setBuyerAddress(e.target.value)} data-testid="input-buyer-address" />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="buyerState">State</Label>
                    <Input id="buyerState" value={buyerState} onChange={(e) => setBuyerState(e.target.value)} data-testid="input-buyer-state" />
                  </div>
                  <div>
                    <Label htmlFor="buyerPin">PIN</Label>
                    <Input id="buyerPin" value={buyerPin} onChange={(e) => setBuyerPin(e.target.value)} data-testid="input-buyer-pin" />
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Buyer's Order */}
          <Card className="border-card-border bg-card">
            <CardHeader>
              <CardTitle className="text-xl font-serif">Buyer's Order Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="buyerOrderNo">Buyer's Order No.</Label>
                  <Input
                    id="buyerOrderNo"
                    value={buyerOrderNo}
                    onChange={(e) => setBuyerOrderNo(e.target.value)}
                    placeholder="e.g. ORD/2025/001"
                    data-testid="input-buyer-order-no"
                  />
                </div>
                <div>
                  <Label htmlFor="buyerOrderDate">Order Date</Label>
                  <Input
                    id="buyerOrderDate"
                    value={buyerOrderDate}
                    onChange={(e) => setBuyerOrderDate(e.target.value)}
                    placeholder="e.g. 1ST JULY 2026"
                    data-testid="input-buyer-order-date"
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="purpose">Purpose</Label>
                <Input
                  id="purpose"
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  placeholder="e.g. BILL FOR REFRESHMENT AT DM BUNGLOW ON 04TH MAY 2026"
                  data-testid="input-purpose"
                />
              </div>
            </CardContent>
          </Card>

          {/* Additional Details */}
          <Card className="border-card-border bg-card">
            <CardHeader>
              <CardTitle className="text-xl font-serif">Additional Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="termsOfDelivery">Terms of Delivery</Label>
                  <Input id="termsOfDelivery" value={termsOfDelivery} onChange={(e) => setTermsOfDelivery(e.target.value)} data-testid="input-terms-delivery" />
                </div>
                <div>
                  <Label htmlFor="modeOfPayment">Mode of Payment</Label>
                  <Input id="modeOfPayment" value={modeOfPayment} onChange={(e) => setModeOfPayment(e.target.value)} data-testid="input-mode-payment" />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Line Items */}
          <Card className="border-card-border bg-card">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-xl font-serif">Line Items</CardTitle>
              <Button type="button" onClick={addItem} variant="outline" size="sm" data-testid="button-add-item">
                <Plus className="w-4 h-4 mr-2" />
                Add Item
              </Button>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {items.map((item, index) => (
                  <div key={item.id} className="border border-border rounded-lg p-4 space-y-4">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-semibold text-sm text-muted-foreground">Item {index + 1}</span>
                      {items.length > 1 && (
                        <Button type="button" variant="ghost" size="sm" onClick={() => removeItem(item.id)} data-testid={`button-remove-item-${index}`}>
                          <Trash2 className="w-4 h-4 text-destructive" />
                        </Button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-6 gap-4">
                      <div className="md:col-span-2">
                        <Label htmlFor={`desc-${item.id}`}>Description *</Label>
                        <Input id={`desc-${item.id}`} value={item.description} onChange={(e) => updateItem(item.id, 'description', e.target.value)} required data-testid={`input-item-description-${index}`} />
                      </div>
                      <div>
                        <Label htmlFor={`hsn-${item.id}`}>HSN/SAC</Label>
                        <Input id={`hsn-${item.id}`} value={item.hsnSac} onChange={(e) => updateItem(item.id, 'hsnSac', e.target.value)} data-testid={`input-item-hsn-${index}`} />
                      </div>
                      <div>
                        <Label htmlFor={`qty-${item.id}`}>Quantity</Label>
                        <Input
                          id={`qty-${item.id}`}
                          type="number"
                          min="0"
                          step="0.01"
                          value={item.quantity}
                          onChange={(e) =>
                            updateItem(
                              item.id,
                              'quantity',
                              e.target.value === '' ? '' : Number(e.target.value),
                            )
                          }
                          data-testid={`input-item-quantity-${index}`}
                        />
                      </div>
                      <div>
                        <Label htmlFor={`unit-${item.id}`}>Unit</Label>
                        <Input id={`unit-${item.id}`} value={item.unit} onChange={(e) => updateItem(item.id, 'unit', e.target.value)} data-testid={`input-item-unit-${index}`} />
                      </div>
                      <div>
                        <Label htmlFor={`rate-${item.id}`}>Rate (₹)</Label>
                        <Input
                          id={`rate-${item.id}`}
                          type="number"
                          min="0"
                          step="0.01"
                          value={item.rate}
                          onChange={(e) =>
                            updateItem(
                              item.id,
                              'rate',
                              e.target.value === '' ? '' : Number(e.target.value),
                            )
                          }
                          data-testid={`input-item-rate-${index}`}
                        />
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-sm text-muted-foreground">Amount: </span>
                      <span className="font-semibold text-lg">
                        ₹{(Number(item.quantity) * Number(item.rate)).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-6 pt-6 border-t border-border flex justify-between items-center">
                <span className="text-lg font-serif font-semibold">Total Amount:</span>
                <span className="text-3xl font-serif font-bold text-primary" data-testid="text-total-amount">
                  ₹{totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
            </CardContent>
          </Card>

          <div className="flex justify-end gap-4">
            <Link href="/invoices">
              <Button type="button" variant="outline" data-testid="button-cancel">Cancel</Button>
            </Link>
            <Button
              type="submit"
              disabled={
                createInvoice.isPending ||
                (orderDrafts.length > 0 && !activeDraft)
              }
              data-testid="button-submit"
            >
              {createInvoice.isPending
                ? activeDraft
                  ? 'Finalizing...'
                  : 'Creating...'
                : activeDraft
                  ? `Finalize Invoice ${completedDraftCount + 1} of ${reviewableDraftCount}`
                  : 'Create Invoice'}
            </Button>
          </div>
        </form>
      </div>
    </Layout>
  );
}

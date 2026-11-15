import { useEffect, useState } from 'react';
import { useLocation } from 'wouter';
import { CustomerNameInput, ProductDescriptionInput } from '@/components/history-suggestions';
import { useQueryClient } from '@tanstack/react-query';
import {
  getGetNextInvoiceNumberQueryKey,
  useCreateInvoice,
  useGetNextInvoiceNumber,
  useImportOrdersFromPdfs,
  getNextInvoiceNumber,
  getListInvoicesQueryKey,
  getGetInvoiceStatsQueryKey,
  useListCompanies,
  useGetInvoice,
  getGetInvoiceQueryKey,
} from '@workspace/api-client-react';
import type {
  InvoiceGstOption,
  InvoiceOrganization,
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
  Download,
  ExternalLink,
} from 'lucide-react';
import { Link } from 'wouter';
import { getInvoiceOrganization } from '@/lib/invoice-organizations';
import { GST_OPTIONS, getGstBreakdown } from '@/lib/gst';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

const MAX_ORDER_PDF_SIZE = 10 * 1024 * 1024;
const MAX_BATCH_ORDER_PDFS = 50;
const MAX_BATCH_ORDER_PDF_BYTES = 200 * 1024 * 1024;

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
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

export default function InvoiceForm() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const createInvoice = useCreateInvoice();
  const importOrders = useImportOrdersFromPdfs();
  const { data: companies = [] } = useListCompanies();
  const duplicateParam = new URLSearchParams(window.location.search).get('duplicate');
  const duplicateId = duplicateParam && /^[1-9]\d*$/.test(duplicateParam) ? Number(duplicateParam) : 0;
  const { data: sourceInvoice, isLoading: sourceLoading, error: sourceError } = useGetInvoice(duplicateId, {
    query: { queryKey: getGetInvoiceQueryKey(duplicateId), enabled: duplicateId > 0 },
  });
  const [duplicateApplied, setDuplicateApplied] = useState(false);
  const [organization, setOrganization] =
    useState<InvoiceOrganization>('naye_haveli');
  const { data: nextNumberData } = useGetNextInvoiceNumber({ organization });
  const [orderPdfs, setOrderPdfs] = useState<File[]>([]);
  const [orderDrafts, setOrderDrafts] = useState<OrderDraft[]>([]);
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);
  const [importedFileName, setImportedFileName] = useState('');
  const [importWarnings, setImportWarnings] = useState<string[]>([]);

  const [invoiceNumber, setInvoiceNumber] = useState('');

  useEffect(() => {
    if (nextNumberData?.invoiceNumber) {
      setInvoiceNumber(nextNumberData.invoiceNumber);
    }
  }, [nextNumberData?.invoiceNumber]);

  useEffect(() => {
    if (companies.length > 0 && !companies.some((company) => company.key === organization)) {
      setOrganization(companies[0].key as InvoiceOrganization);
    }
  }, [companies, organization]);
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
  const [gstOption, setGstOption] = useState<InvoiceGstOption>('none');

  const [items, setItems] = useState<InvoiceFormItem[]>([
    { id: '1', description: '', hsnSac: '', quantity: 1, unit: 'NOS.', rate: 0 },
  ]);

  useEffect(() => {
    if (!sourceInvoice || duplicateApplied || companies.length === 0) return;
    setOrganization(sourceInvoice.organization);
    setConsigneeName(sourceInvoice.consigneeName ?? '');
    setConsigneeAddress(sourceInvoice.consigneeAddress ?? '');
    setConsigneeState(sourceInvoice.consigneeState ?? '');
    setConsigneePin(sourceInvoice.consigneePin ?? '');
    setBuyerName(sourceInvoice.buyerName ?? '');
    setBuyerAddress(sourceInvoice.buyerAddress ?? '');
    setBuyerState(sourceInvoice.buyerState ?? '');
    setBuyerPin(sourceInvoice.buyerPin ?? '');
    setBuyerOrderNo('');
    setBuyerOrderDate('');
    setPurpose(sourceInvoice.purpose ?? '');
    setTermsOfDelivery(sourceInvoice.termsOfDelivery ?? '');
    setModeOfPayment(sourceInvoice.modeOfPayment ?? '');
    setGstOption(sourceInvoice.gstOption);
    setItems(sourceInvoice.items.map((item, index) => ({
      id: `copy-${index}`, description: item.description, hsnSac: item.hsnSac ?? '',
      quantity: item.quantity, unit: item.unit, rate: item.rate,
    })));
    setDuplicateApplied(true);
  }, [sourceInvoice, duplicateApplied, companies]);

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
    setGstOption('none');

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

    const combinedSize = files.reduce((total, file) => total + file.size, 0);
    if (combinedSize > MAX_BATCH_ORDER_PDF_BYTES) {
      setOrderPdfs([]);
      toast({
        title: 'PDF batch is too large',
        description: 'The combined PDF upload must be 200 MB or smaller.',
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
  const [activePdfUrl, setActivePdfUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!activeDraft) {
      setActivePdfUrl(null);
      return;
    }

    const objectUrl = URL.createObjectURL(activeDraft.file);
    setActivePdfUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [activeDraft?.id, activeDraft?.file]);

  const subtotal = items.reduce(
    (sum, item) => sum + Number(item.quantity) * Number(item.rate),
    0,
  );
  const gstBreakdown = getGstBreakdown(subtotal, gstOption);
  const totalAmount = gstBreakdown.total;

  const isReviewMode = orderPdfs.length > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (duplicateParam && (!duplicateId || sourceLoading || sourceError || !duplicateApplied)) return;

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
          organization,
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
          gstOption,
          items: invoiceItems,
        },
      },
      {
        onSuccess: async (invoice) => {
          queryClient.invalidateQueries({ queryKey: ['/api/invoices/directory'] });
          queryClient.invalidateQueries({ queryKey: getListInvoicesQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetInvoiceStatsQueryKey() });
          queryClient.invalidateQueries({
            queryKey: getGetNextInvoiceNumberQueryKey({ organization }),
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
                queryKey: getGetNextInvoiceNumberQueryKey({ organization }),
                queryFn: () => getNextInvoiceNumber({ organization }),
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
                queryKey: getGetNextInvoiceNumberQueryKey({ organization }),
                queryFn: () => getNextInvoiceNumber({ organization }),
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
              queryKey: getGetNextInvoiceNumberQueryKey({ organization }),
            });
            const nextNumber = await queryClient.fetchQuery({
              queryKey: getGetNextInvoiceNumberQueryKey({ organization }),
              queryFn: () => getNextInvoiceNumber({ organization }),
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

        {duplicateParam && <Alert variant={sourceError || !duplicateId ? 'destructive' : 'default'}>
          <AlertTitle>{sourceError || !duplicateId ? 'Unable to duplicate this invoice' : 'Duplicate invoice'}</AlertTitle>
          <AlertDescription>{sourceError || !duplicateId
            ? 'The invoice is unavailable or you do not have access. Go back to the invoices page and try again.'
            : sourceLoading || !duplicateApplied ? 'Loading the original invoice…'
            : `Copied from ${sourceInvoice?.invoiceNumber}. A new number and today's date are used. Order references have been cleared. Review and create to save; the original stays unchanged.`}</AlertDescription>
        </Alert>}
        <form onSubmit={handleSubmit}>
          <fieldset className="contents" disabled={!!duplicateParam && (!duplicateId || sourceLoading || !!sourceError || !duplicateApplied)}>
          <div
            className={
              isReviewMode
                ? 'grid items-start gap-4 lg:gap-6 lg:grid-cols-[minmax(280px,340px)_minmax(0,1fr)] xl:grid-cols-[minmax(320px,400px)_minmax(0,1fr)]'
                : 'space-y-6'
            }
          >
            {/* LEFT COLUMN / TOP BANNER */}
            <div className={isReviewMode ? "flex flex-col gap-4 lg:sticky lg:top-6 lg:h-[calc(100dvh-3rem)] max-h-[1200px]" : "w-full"}>

              <Card className={`border-primary/30 bg-primary/5 flex flex-col ${isReviewMode ? 'shrink-0 max-h-[45vh] lg:max-h-[40vh]' : ''}`}>
                <CardHeader className={isReviewMode ? "p-3 pb-1" : "pb-4"}>
                  <CardTitle className={`${isReviewMode ? 'text-base' : 'text-xl'} font-serif flex items-center gap-2`}>
                    <FileUp className={`${isReviewMode ? 'w-4 h-4' : 'w-5 h-5'} text-primary`} />
                    Import Order Copies
                  </CardTitle>
                  {!isReviewMode && (
                    <p className="text-sm text-muted-foreground mt-1">
                      Upload up to 50 order-copy PDFs together. Each PDF becomes a
                      separate invoice draft for you to review and finalize.
                    </p>
                  )}
                </CardHeader>
                <CardContent className={isReviewMode ? "p-3 pt-0 flex flex-col gap-3 overflow-hidden min-h-0" : "space-y-4"}>
                  <div className={isReviewMode ? "flex flex-col gap-2 shrink-0" : "flex flex-col md:flex-row md:items-end gap-3"}>
                    <div className={isReviewMode ? "" : "flex-1 space-y-2"}>
                      {!isReviewMode && <Label htmlFor="orderPdfs">Order PDFs</Label>}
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
                        className={isReviewMode ? "h-8 text-xs file:mr-2 file:py-0 file:px-2" : ""}
                      />
                      {!isReviewMode && (
                        <p className="text-xs text-muted-foreground">
                          Up to 50 PDFs, maximum 10 MB each and 200 MB combined.
                          Consignee, invoice number, and invoice date stay controlled
                          by this app.
                        </p>
                      )}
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
                      size={isReviewMode ? "sm" : "default"}
                      className={isReviewMode ? "w-full" : ""}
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
                    <div className={`rounded-md border border-border bg-background/70 flex flex-col overflow-hidden ${isReviewMode ? 'min-h-0' : 'p-3'}`}>
                      {isReviewMode ? (
                        <>
                          <div className="bg-muted/30 px-3 py-1.5 text-xs font-semibold border-b shrink-0 text-muted-foreground">
                            Selected {orderPdfs.length} PDF{orderPdfs.length === 1 ? '' : 's'}
                          </div>
                          <ul className="overflow-y-auto p-1 max-h-[30vh]">
                            {orderPdfs.map((file, index) => (
                              <li
                                key={`${file.name}-${file.lastModified}-${index}`}
                                className="flex items-center gap-2 px-2 py-1.5 text-xs text-foreground hover:bg-muted/50 rounded-sm"
                              >
                                <FileText className="w-3.5 h-3.5 shrink-0 text-muted-foreground" />
                                <span className="truncate">{file.name}</span>
                              </li>
                            ))}
                          </ul>
                        </>
                      ) : null}
                    </div>
                  )}

                  {orderDrafts.length > 0 && (
                    <div
                      className="rounded-md border border-border bg-background/80 flex flex-col overflow-hidden min-h-0"
                      data-testid="order-review-queue"
                    >
                      <div className="bg-muted/30 px-3 py-2 text-xs border-b flex justify-between items-center shrink-0">
                        <span className="font-semibold">Review queue</span>
                        <span className="text-muted-foreground font-medium">
                          {completedDraftCount} / {reviewableDraftCount} done
                        </span>
                      </div>
                      <div className="overflow-y-auto p-1.5 space-y-0.5">
                        {orderDrafts.map((draft, index) => {
                          const isFailed = draft.status === 'failed';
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

                          const statusColor =
                            draft.status === 'completed'
                              ? 'bg-emerald-500'
                              : draft.status === 'reviewing'
                                ? 'bg-primary'
                                : draft.status === 'failed'
                                  ? 'bg-destructive'
                                  : draft.status === 'skipped'
                                    ? 'bg-muted-foreground/40'
                                    : 'bg-muted-foreground/30';

                          return (
                            <div
                              key={draft.id}
                              className={`px-2 py-1.5 rounded-sm border text-sm transition-colors ${
                                draft.id === activeDraftId
                                  ? 'bg-primary/5 border-primary/30 shadow-sm'
                                  : 'bg-card border-transparent hover:border-border'
                              } flex flex-col gap-1 group`}
                              data-testid={`order-draft-${index}`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0 flex-1">
                                  <FileText className={`w-3.5 h-3.5 shrink-0 ${draft.id === activeDraftId ? 'text-primary' : 'text-muted-foreground'}`} />
                                  <span className="text-xs truncate font-medium" title={draft.fileName}>
                                    {draft.fileName}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  {isFailed && (
                                    <div className="flex items-center gap-0.5 mr-1 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100 transition-opacity">
                                      <Button
                                        type="button"
                                        size="icon"
                                        variant="ghost"
                                        className="h-6 w-6 rounded-sm text-muted-foreground hover:text-foreground hover:bg-muted"
                                        onClick={() => handleRetryDraft(draft)}
                                        disabled={importOrders.isPending}
                                        data-testid={`button-retry-draft-${index}`}
                                        title="Retry"
                                        aria-label={`Retry ${draft.fileName}`}
                                      >
                                        <RefreshCw className="w-3.5 h-3.5" />
                                      </Button>
                                      <Button
                                        type="button"
                                        size="icon"
                                        variant="ghost"
                                        className="h-6 w-6 rounded-sm text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                                        onClick={() => handleSkipDraft(draft.id)}
                                        disabled={importOrders.isPending}
                                        data-testid={`button-skip-draft-${index}`}
                                        title="Skip"
                                        aria-label={`Skip ${draft.fileName}`}
                                      >
                                        <SkipForward className="w-3.5 h-3.5" />
                                      </Button>
                                    </div>
                                  )}
                                  <span className={`w-2 h-2 rounded-full ${statusColor}`} title={statusLabel} />
                                </div>
                              </div>
                              {isFailed && draft.error && (
                                <p className="text-[10px] text-destructive ml-5 truncate" title={draft.error}>
                                  {draft.error}
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

              {activeDraft && (
                <Card
                  className="flex-1 min-h-0 flex flex-col border-card-border bg-card overflow-hidden"
                  data-testid="card-original-pdf"
                >
                  <CardHeader className="border-b border-border p-3 shrink-0 bg-muted/10">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText className="w-4 h-4 text-primary shrink-0" />
                        <div className="min-w-0">
                          <h3 className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-0.5">
                            Original Order Copy
                          </h3>
                          <p
                            className="text-sm font-medium truncate text-foreground"
                            title={activeDraft.fileName}
                            data-testid="text-active-pdf-name"
                          >
                            {activeDraft.fileName}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary uppercase tracking-wider">
                        Reviewing
                      </span>
                    </div>
                  </CardHeader>
                  <CardContent className="flex-1 min-h-0 flex flex-col p-0">
                    <div className="flex-1 h-[50vh] lg:h-auto lg:min-h-0 bg-muted relative">
                      {activePdfUrl ? (
                        <iframe
                          src={activePdfUrl}
                          title={`Original order copy: ${activeDraft.fileName}`}
                          className="absolute inset-0 w-full h-full bg-white border-0"
                          data-testid="pdf-order-preview"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center p-6 text-center text-sm text-muted-foreground">
                          Preparing PDF preview…
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2 p-2 bg-muted/30 border-t border-border shrink-0 overflow-x-auto">
                      <a
                        href={activePdfUrl ?? undefined}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-primary transition-colors hover:bg-muted whitespace-nowrap"
                        data-testid="link-open-original-pdf"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Open full PDF
                      </a>
                      <a
                        href={activePdfUrl ?? undefined}
                        download={activeDraft.fileName}
                        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-primary transition-colors hover:bg-muted whitespace-nowrap"
                        data-testid="link-download-original-pdf"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download
                      </a>
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>

            {/* RIGHT COLUMN (Main Form Fields & Alerts) */}
            <div className="space-y-6 lg:min-w-0">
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

              <Card className="border-card-border bg-card">
                <CardHeader>
                  <CardTitle className="text-xl font-serif">
                    Issuing Organization
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div
                    className="grid grid-cols-1 sm:grid-cols-2 gap-3"
                    role="radiogroup"
                    aria-label="Issuing organization"
                  >
                    {companies.map((company) => {
                      const selected = organization === company.key;
                      const details = getInvoiceOrganization(company.key, company);
                      return (
                        <button
                          key={company.key}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          onClick={() => {
                            setOrganization(company.key);
                            setInvoiceNumber('');
                          }}
                          className={`rounded-lg border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                            selected
                              ? 'border-primary bg-primary/5 ring-1 ring-primary'
                              : 'border-border hover:border-primary/50 hover:bg-muted/40'
                          }`}
                          data-testid={`organization-${company.key}`}
                        >
                          <div className="flex items-center gap-3">
                            <img
                              src={details.logo}
                              alt=""
                              className="h-12 w-12 rounded-md border border-border bg-white object-contain p-1"
                            />
                            <div>
                              <div className="font-semibold">{details.name}</div>
                              <div className="text-xs text-muted-foreground">
                                {details.businessType || 'Hospitality & Services'}
                              </div>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-3 text-xs text-muted-foreground">
                    The selected organization controls the invoice number, logo,
                    address, and GSTIN. Other invoice details stay unchanged.
                  </p>
                </CardContent>
              </Card>

              {/* Invoice Details */}
              <Card className="border-card-border bg-card">
                <CardHeader>
                  <CardTitle className="text-xl font-serif">Invoice Details</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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
                      <CustomerNameInput id="consigneeName" organization={organization} value={consigneeName} onValueChange={setConsigneeName} onSelect={c => { setConsigneeName(c.name); setConsigneeAddress(c.address); setConsigneeState(c.state); setConsigneePin(c.pin); }} data-testid="input-consignee-name" />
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
                      <CustomerNameInput id="buyerName" organization={organization} value={buyerName} onValueChange={setBuyerName} onSelect={c => { setBuyerName(c.name); setBuyerAddress(c.address); setBuyerState(c.state); setBuyerPin(c.pin); }} data-testid="input-buyer-name" />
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
                    <div>
                      <Label htmlFor="gstOption">GST</Label>
                      <Select value={gstOption} onValueChange={(value) => {
                        // Radix's hidden form select can emit an empty value while a draft is initialized.
                        if (GST_OPTIONS.some(option => option.value === value)) setGstOption(value as InvoiceGstOption);
                      }}>
                        <SelectTrigger id="gstOption" data-testid="select-gst-option">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {GST_OPTIONS.map((option) => (
                            <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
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
                            <ProductDescriptionInput id={`desc-${item.id}`} organization={organization} value={item.description} onValueChange={value => updateItem(item.id, 'description', value)} onSelect={p => setItems(current => current.map(row => row.id === item.id ? { ...row, description: p.description, hsnSac: p.hsnSac, unit: p.unit, rate: p.rate } : row))} required data-testid={`input-item-description-${index}`} />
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
                              min="0.001"
                              step="0.001"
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

                  <div className="mt-6 space-y-2 border-t border-border pt-6">
                    {gstOption !== 'none' && (
                      <>
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-muted-foreground">Subtotal</span>
                          <span>₹{gstBreakdown.subtotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                        </div>
                        {gstOption === 'split_18' ? (
                          <>
                            <div className="flex items-center justify-between text-sm">
                              <span className="text-muted-foreground">CGST (9%)</span>
                              <span>₹{gstBreakdown.cgst.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                            </div>
                            <div className="flex items-center justify-between text-sm">
                              <span className="text-muted-foreground">SGST (9%)</span>
                              <span>₹{gstBreakdown.sgst.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                            </div>
                          </>
                        ) : (
                          <div className="flex items-center justify-between text-sm">
                            <span className="text-muted-foreground">{gstOption === 'igst_18' ? 'IGST (18%)' : 'GST (18%)'}</span>
                            <span>₹{(gstOption === 'igst_18' ? gstBreakdown.igst : gstBreakdown.flatGst).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                          </div>
                        )}
                      </>
                    )}
                    <div className="flex items-center justify-between border-t border-border pt-3">
                      <span className="text-lg font-serif font-semibold">Total Amount:</span>
                      <span className="text-3xl font-serif font-bold text-primary" data-testid="text-total-amount">
                        ₹{totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </div>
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
            </div>
          </div>
          </fieldset>
        </form>
      </div>
    </Layout>
  );
}

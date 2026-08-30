import { useState } from 'react';
import { useLocation } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import {
  useCreateInvoice,
  useGetNextInvoiceNumber,
  useImportOrderFromPdf,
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
} from 'lucide-react';
import { Link } from 'wouter';

const MAX_ORDER_PDF_SIZE = 10 * 1024 * 1024;

interface InvoiceFormItem {
  id: string;
  description: string;
  hsnSac: string;
  quantity: number | '';
  unit: string;
  rate: number | '';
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
  const importOrder = useImportOrderFromPdf();
  const { data: nextNumberData } = useGetNextInvoiceNumber();
  const [orderPdf, setOrderPdf] = useState<File | null>(null);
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
  const [termsOfDelivery, setTermsOfDelivery] = useState('');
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
    setConsigneeName(data.consigneeName ?? '');
    setConsigneeAddress(data.consigneeAddress ?? '');
    setConsigneeState(data.consigneeState ?? '');
    setConsigneePin(data.consigneePin ?? '');
    setBuyerName(data.buyerName ?? '');
    setBuyerAddress(data.buyerAddress ?? '');
    setBuyerState(data.buyerState ?? '');
    setBuyerPin(data.buyerPin ?? '');
    setBuyerOrderNo(data.buyerOrderNo ?? '');
    setBuyerOrderDate(data.buyerOrderDate ?? '');
    setPurpose(data.purpose ?? '');
    setTermsOfDelivery(data.termsOfDelivery ?? '');
    setModeOfPayment(data.modeOfPayment ?? '');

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

  const handleOrderPdfChange = (file: File | null) => {
    setImportedFileName('');
    setImportWarnings([]);

    if (!file) {
      setOrderPdf(null);
      return;
    }

    if (
      file.type !== 'application/pdf' ||
      !file.name.toLowerCase().endsWith('.pdf')
    ) {
      setOrderPdf(null);
      toast({
        title: 'Invalid file',
        description: 'Please select a PDF order copy.',
        variant: 'destructive',
      });
      return;
    }

    if (file.size > MAX_ORDER_PDF_SIZE) {
      setOrderPdf(null);
      toast({
        title: 'PDF is too large',
        description: 'Please select a PDF smaller than 10 MB.',
        variant: 'destructive',
      });
      return;
    }

    setOrderPdf(file);
  };

  const handleImportOrder = () => {
    if (!orderPdf) {
      toast({
        title: 'Select an order PDF',
        description: 'Choose a PDF file before starting the AI import.',
        variant: 'destructive',
      });
      return;
    }

    const fileName = orderPdf.name;
    importOrder.mutate(
      { data: { file: orderPdf } },
      {
        onSuccess: (data) => {
          applyImportedOrder(data, fileName);
          toast({
            title: 'Order imported',
            description: 'Review the extracted details before creating the invoice.',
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
        onSuccess: (invoice) => {
          toast({ title: 'Success', description: 'Invoice created successfully' });
          queryClient.invalidateQueries({ queryKey: getListInvoicesQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetInvoiceStatsQueryKey() });
          setLocation(`/invoices/${invoice.id}`);
        },
        onError: (error) => {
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
                Import Order Copy with AI
              </CardTitle>
              <p className="text-sm text-muted-foreground">
                Upload a purchase order or order-copy PDF. AI will fill this form,
                but you will review and create the invoice yourself.
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-col md:flex-row md:items-end gap-3">
                <div className="flex-1 space-y-2">
                  <Label htmlFor="orderPdf">Order PDF</Label>
                  <Input
                    id="orderPdf"
                    type="file"
                    accept="application/pdf,.pdf"
                    disabled={importOrder.isPending}
                    onChange={(event) =>
                      handleOrderPdfChange(event.target.files?.[0] ?? null)
                    }
                    data-testid="input-order-pdf"
                  />
                  <p className="text-xs text-muted-foreground">
                    PDF only, maximum 10 MB. Your invoice number and invoice date
                    will not be replaced.
                  </p>
                </div>
                <Button
                  type="button"
                  onClick={handleImportOrder}
                  disabled={!orderPdf || importOrder.isPending}
                  data-testid="button-import-order"
                >
                  {importOrder.isPending ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Reading PDF...
                    </>
                  ) : (
                    <>
                      <FileUp className="w-4 h-4 mr-2" />
                      Extract Order Details
                    </>
                  )}
                </Button>
              </div>

              {importedFileName && (
                <Alert className="border-emerald-600/30 bg-emerald-50 text-emerald-950">
                  <CircleCheck className="h-4 w-4 text-emerald-700" />
                  <AlertTitle>Order details added to the form</AlertTitle>
                  <AlertDescription>
                    <p>
                      Imported from <strong>{importedFileName}</strong>. Please
                      check every field and line item before creating the invoice.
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
            <Button type="submit" disabled={createInvoice.isPending} data-testid="button-submit">
              {createInvoice.isPending ? 'Creating...' : 'Create Invoice'}
            </Button>
          </div>
        </form>
      </div>
    </Layout>
  );
}

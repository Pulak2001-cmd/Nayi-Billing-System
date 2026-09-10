import { useState, useEffect, useMemo } from 'react';
import { useParams, useLocation } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import {
  useGetInvoice,
  useUpdateInvoice,
  getListInvoicesQueryKey,
  getGetInvoiceStatsQueryKey,
  getGetInvoiceQueryKey,
} from '@workspace/api-client-react';
import type { Invoice, InvoiceGstOption, InvoiceItemInput } from '@workspace/api-client-react';
import { getInvoiceOrganization } from '@/lib/invoice-organizations';
import { Layout } from '@/components/layout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import { Plus, Trash2, ArrowLeft } from 'lucide-react';
import { Link } from 'wouter';
import { GST_OPTIONS, getGstBreakdown } from '@/lib/gst';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { LiveInvoicePreview } from '@/components/live-invoice-preview';

interface InvoiceFormItem {
  id: string;
  description: string;
  hsnSac: string;
  quantity: number | '';
  unit: string;
  rate: number;
}

export default function InvoiceEdit() {
  const params = useParams<{ id: string }>();
  const invoiceId = params.id ? Number(params.id) : 0;
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const updateInvoice = useUpdateInvoice();
  const { data: invoice, isLoading } = useGetInvoice(invoiceId);

  // Form state
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [dated, setDated] = useState('');
  const [consigneeName, setConsigneeName] = useState('');
  const [consigneeAddress, setConsigneeAddress] = useState('');
  const [consigneeState, setConsigneeState] = useState('');
  const [consigneePin, setConsigneePin] = useState('');
  const [buyerName, setBuyerName] = useState('');
  const [buyerAddress, setBuyerAddress] = useState('');
  const [buyerState, setBuyerState] = useState('');
  const [buyerPin, setBuyerPin] = useState('');
  const [buyerOrderNo, setBuyerOrderNo] = useState('');
  const [buyerOrderDate, setBuyerOrderDate] = useState('');
  const [purpose, setPurpose] = useState('');
  const [termsOfDelivery, setTermsOfDelivery] = useState('');
  const [modeOfPayment, setModeOfPayment] = useState('');
  const [gstOption, setGstOption] = useState<InvoiceGstOption>('none');
  const [items, setItems] = useState<InvoiceFormItem[]>([
    { id: '1', description: '', hsnSac: '', quantity: 1, unit: 'NOS.', rate: 0 },
  ]);
  const [initialised, setInitialised] = useState(false);

  // Pre-fill form once invoice data arrives
  useEffect(() => {
    if (invoice && !initialised) {
      setInvoiceNumber(invoice.invoiceNumber);
      setDated(invoice.dated);
      setConsigneeName(invoice.consigneeName ?? '');
      setConsigneeAddress(invoice.consigneeAddress ?? '');
      setConsigneeState(invoice.consigneeState ?? '');
      setConsigneePin(invoice.consigneePin ?? '');
      setBuyerName(invoice.buyerName ?? '');
      setBuyerAddress(invoice.buyerAddress ?? '');
      setBuyerState(invoice.buyerState ?? '');
      setBuyerPin(invoice.buyerPin ?? '');
      setBuyerOrderNo(invoice.buyerOrderNo ?? '');
      setBuyerOrderDate(invoice.buyerOrderDate ?? '');
      setPurpose(invoice.purpose ?? '');
      setTermsOfDelivery(invoice.termsOfDelivery ?? '');
      setModeOfPayment(invoice.modeOfPayment ?? '');
      setGstOption(invoice.gstOption);
      setItems(
        invoice.items.map((item) => ({
          id: String(item.id),
          description: item.description,
          hsnSac: item.hsnSac ?? '',
          quantity: item.quantity,
          unit: item.unit,
          rate: item.rate,
        })),
      );
      setInitialised(true);
    }
  }, [invoice, initialised]);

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
    setItems(items.map((item) => (item.id === id ? { ...item, [field]: value } : item)));
  };

  const subtotal = items.reduce(
    (sum, item) => sum + Number(item.quantity) * item.rate,
    0,
  );
  const gstBreakdown = getGstBreakdown(subtotal, gstOption);
  const totalAmount = gstBreakdown.total;
  const previewInvoice = useMemo<Invoice | null>(() => {
    if (!invoice) return null;
    return {
      ...invoice,
      invoiceNumber: invoiceNumber || 'Draft',
      dated: dated || '—',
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
      totalAmount,
      items: items.map((item, index) => ({
        id: Number(item.id) || index + 1,
        invoiceId,
        description: item.description || '—',
        hsnSac: item.hsnSac || null,
        quantity: Number(item.quantity) || 0,
        unit: item.unit || '—',
        rate: item.rate || 0,
        amount: Math.round(Number(item.quantity) * item.rate * 100) / 100,
      })),
    };
  }, [
    buyerAddress, buyerName, buyerOrderDate, buyerOrderNo, buyerPin, buyerState,
    consigneeAddress, consigneeName, consigneePin, consigneeState, dated,
    gstOption, invoice, invoiceId, invoiceNumber, items, modeOfPayment, purpose,
    termsOfDelivery, totalAmount,
  ]);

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
          !Number.isFinite(item.rate) ||
          item.rate < 0,
      )
    ) {
      toast({
        title: 'Check line items',
        description: 'Every item needs a positive quantity, unit, and valid rate.',
        variant: 'destructive',
      });
      return;
    }

    const invoiceItems: InvoiceItemInput[] = items.map((item) => ({
      description: item.description,
      hsnSac: item.hsnSac || null,
      quantity: Number(item.quantity),
      unit: item.unit,
      rate: item.rate,
    }));

    updateInvoice.mutate(
      {
        id: invoiceId,
        data: {
          invoiceNumber,
          dated,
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
        onSuccess: () => {
          toast({ title: 'Success', description: 'Invoice updated successfully' });
          queryClient.invalidateQueries({ queryKey: getListInvoicesQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetInvoiceStatsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetInvoiceQueryKey(invoiceId) });
          setLocation(`/invoices/${invoiceId}`);
        },
        onError: (error) => {
          toast({
            title: 'Error',
            description: error.message || 'Failed to update invoice',
            variant: 'destructive',
          });
        },
      },
    );
  };

  if (isLoading) {
    return (
      <Layout>
        <div className="p-4 md:p-8 space-y-4">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-96 w-full" />
        </div>
      </Layout>
    );
  }

  if (!invoice) {
    return (
      <Layout>
        <div className="p-8 text-center">
          <h2 className="text-2xl font-serif font-bold mb-4">Invoice not found</h2>
          <Link href="/invoices">
            <Button>Back to Invoices</Button>
          </Link>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="p-4 md:p-8 space-y-4 md:space-y-6">
        <div className="flex items-center gap-4">
          <Link href={`/invoices/${invoiceId}`}>
            <Button variant="outline" size="icon" data-testid="button-back">
              <ArrowLeft className="w-5 h-5" />
            </Button>
          </Link>
          <div>
            <h1
              className="text-2xl md:text-4xl font-serif font-bold text-foreground mb-1"
              data-testid="text-page-title"
            >
              Edit Invoice
            </h1>
            <p className="text-sm text-muted-foreground">Update the invoice details below</p>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="grid items-start gap-6 xl:grid-cols-[minmax(520px,1fr)_minmax(420px,0.85fr)]"
        >
          <div className="space-y-6">
          {/* Invoice Details */}
          <Card className="border-card-border bg-card">
            <CardHeader>
              <CardTitle className="text-xl font-serif">Invoice Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <div>
                  <Label>Issuing Organization</Label>
                  <div
                    className="mt-2 rounded-md border border-border bg-muted/40 px-3 py-2 text-sm font-medium"
                    data-testid="text-issuing-organization"
                  >
                    {getInvoiceOrganization(invoice.organization, invoice.company).name}
                  </div>
                </div>
              </div>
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
                  <Label htmlFor="dated">Invoice Date *</Label>
                  <Input
                    id="dated"
                    value={dated}
                    onChange={(e) => setDated(e.target.value)}
                    placeholder="e.g. 1ST JULY 2026"
                    required
                    data-testid="input-date"
                  />
                  <p className="text-xs text-muted-foreground mt-1">Enter date as displayed on the invoice</p>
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
                  <Input
                    id="consigneeName"
                    value={consigneeName}
                    onChange={(e) => setConsigneeName(e.target.value)}
                    data-testid="input-consignee-name"
                  />
                </div>
                <div>
                  <Label htmlFor="consigneeAddress">Address</Label>
                  <Input
                    id="consigneeAddress"
                    value={consigneeAddress}
                    onChange={(e) => setConsigneeAddress(e.target.value)}
                    data-testid="input-consignee-address"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="consigneeState">State</Label>
                    <Input
                      id="consigneeState"
                      value={consigneeState}
                      onChange={(e) => setConsigneeState(e.target.value)}
                      data-testid="input-consignee-state"
                    />
                  </div>
                  <div>
                    <Label htmlFor="consigneePin">PIN</Label>
                    <Input
                      id="consigneePin"
                      value={consigneePin}
                      onChange={(e) => setConsigneePin(e.target.value)}
                      data-testid="input-consignee-pin"
                    />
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
                  <Input
                    id="buyerName"
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    data-testid="input-buyer-name"
                  />
                </div>
                <div>
                  <Label htmlFor="buyerAddress">Address</Label>
                  <Input
                    id="buyerAddress"
                    value={buyerAddress}
                    onChange={(e) => setBuyerAddress(e.target.value)}
                    data-testid="input-buyer-address"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="buyerState">State</Label>
                    <Input
                      id="buyerState"
                      value={buyerState}
                      onChange={(e) => setBuyerState(e.target.value)}
                      data-testid="input-buyer-state"
                    />
                  </div>
                  <div>
                    <Label htmlFor="buyerPin">PIN</Label>
                    <Input
                      id="buyerPin"
                      value={buyerPin}
                      onChange={(e) => setBuyerPin(e.target.value)}
                      data-testid="input-buyer-pin"
                    />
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
                  <Input
                    id="termsOfDelivery"
                    value={termsOfDelivery}
                    onChange={(e) => setTermsOfDelivery(e.target.value)}
                    data-testid="input-terms-delivery"
                  />
                </div>
                <div>
                  <Label htmlFor="modeOfPayment">Mode of Payment</Label>
                  <Input
                    id="modeOfPayment"
                    value={modeOfPayment}
                    onChange={(e) => setModeOfPayment(e.target.value)}
                    data-testid="input-mode-payment"
                  />
                </div>
                <div>
                  <Label htmlFor="gstOption">GST</Label>
                  <Select value={gstOption} onValueChange={(value) => setGstOption(value as InvoiceGstOption)}>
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
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => removeItem(item.id)}
                          data-testid={`button-remove-item-${index}`}
                        >
                          <Trash2 className="w-4 h-4 text-destructive" />
                        </Button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-6 gap-4">
                      <div className="md:col-span-2">
                        <Label htmlFor={`desc-${item.id}`}>Description *</Label>
                        <Input
                          id={`desc-${item.id}`}
                          value={item.description}
                          onChange={(e) => updateItem(item.id, 'description', e.target.value)}
                          required
                          data-testid={`input-item-description-${index}`}
                        />
                      </div>
                      <div>
                        <Label htmlFor={`hsn-${item.id}`}>HSN/SAC</Label>
                        <Input
                          id={`hsn-${item.id}`}
                          value={item.hsnSac}
                          onChange={(e) => updateItem(item.id, 'hsnSac', e.target.value)}
                          data-testid={`input-item-hsn-${index}`}
                        />
                      </div>
                      <div>
                        <Label htmlFor={`qty-${item.id}`}>Quantity</Label>
                        <Input
                          id={`qty-${item.id}`}
                          type="number"
                          min="0.001"
                          step="0.001"
                          value={item.quantity}
                          onChange={(e) => updateItem(item.id, 'quantity', e.target.value === '' ? '' : Number(e.target.value))}
                          data-testid={`input-item-quantity-${index}`}
                        />
                      </div>
                      <div>
                        <Label htmlFor={`unit-${item.id}`}>Unit</Label>
                        <Input
                          id={`unit-${item.id}`}
                          value={item.unit}
                          onChange={(e) => updateItem(item.id, 'unit', e.target.value)}
                          data-testid={`input-item-unit-${index}`}
                        />
                      </div>
                      <div>
                        <Label htmlFor={`rate-${item.id}`}>Rate (₹)</Label>
                        <Input
                          id={`rate-${item.id}`}
                          type="number"
                          min="0"
                          step="0.01"
                          value={item.rate}
                          onChange={(e) => updateItem(item.id, 'rate', Number(e.target.value))}
                          data-testid={`input-item-rate-${index}`}
                        />
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-sm text-muted-foreground">Amount: </span>
                      <span className="font-semibold text-lg">
                        ₹
                        {(Number(item.quantity) * item.rate).toLocaleString('en-IN', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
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
                        <span className="text-muted-foreground">GST (18%)</span>
                        <span>₹{gstBreakdown.flatGst.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                      </div>
                    )}
                  </>
                )}
                <div className="flex items-center justify-between border-t border-border pt-3">
                  <span className="text-lg font-serif font-semibold">Total Amount:</span>
                  <span className="text-3xl font-serif font-bold text-primary" data-testid="text-total-amount">
                    ₹{totalAmount.toLocaleString('en-IN', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>

          <div className="flex justify-end gap-4">
            <Link href={`/invoices/${invoiceId}`}>
              <Button type="button" variant="outline" data-testid="button-cancel">
                Cancel
              </Button>
            </Link>
            <Button type="submit" disabled={updateInvoice.isPending} data-testid="button-submit">
              {updateInvoice.isPending ? 'Saving…' : 'Save Changes'}
            </Button>
          </div>
          </div>
          {previewInvoice && <LiveInvoicePreview invoice={previewInvoice} />}
        </form>
      </div>
    </Layout>
  );
}

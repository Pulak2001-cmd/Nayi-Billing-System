import { useState } from 'react';
import { useLocation } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import { useCreateInvoice, useGetNextInvoiceNumber, getListInvoicesQueryKey, getGetInvoiceStatsQueryKey } from '@workspace/api-client-react';
import type { InvoiceItemInput } from '@workspace/api-client-react';
import { Layout } from '@/components/layout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { Plus, Trash2, ArrowLeft } from 'lucide-react';
import { Link } from 'wouter';

interface InvoiceFormItem {
  id: string;
  description: string;
  hsnSac: string;
  quantity: number;
  unit: string;
  rate: number;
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
  const { data: nextNumberData } = useGetNextInvoiceNumber();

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

  const totalAmount = items.reduce((sum, item) => sum + item.quantity * item.rate, 0);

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

    const invoiceItems: InvoiceItemInput[] = items.map((item) => ({
      description: item.description,
      hsnSac: item.hsnSac || null,
      quantity: item.quantity,
      unit: item.unit,
      rate: item.rate,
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
                        <Input id={`qty-${item.id}`} type="number" min="0" step="0.01" value={item.quantity} onChange={(e) => updateItem(item.id, 'quantity', Number(e.target.value))} data-testid={`input-item-quantity-${index}`} />
                      </div>
                      <div>
                        <Label htmlFor={`unit-${item.id}`}>Unit</Label>
                        <Input id={`unit-${item.id}`} value={item.unit} onChange={(e) => updateItem(item.id, 'unit', e.target.value)} data-testid={`input-item-unit-${index}`} />
                      </div>
                      <div>
                        <Label htmlFor={`rate-${item.id}`}>Rate (₹)</Label>
                        <Input id={`rate-${item.id}`} type="number" min="0" step="0.01" value={item.rate} onChange={(e) => updateItem(item.id, 'rate', Number(e.target.value))} data-testid={`input-item-rate-${index}`} />
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-sm text-muted-foreground">Amount: </span>
                      <span className="font-semibold text-lg">
                        ₹{(item.quantity * item.rate).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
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

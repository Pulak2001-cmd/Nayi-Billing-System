import { useParams, Link } from 'wouter';
import { useGetInvoice } from '@workspace/api-client-react';
import { Layout } from '@/components/layout';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, Printer } from 'lucide-react';
import { numberToIndianWords } from '@/lib/number-to-words';
import logoImg from '@/assets/logo.jpg';

export default function InvoiceDetail() {
  const params = useParams<{ id: string }>();
  const invoiceId = params.id ? Number(params.id) : 0;
  const { data: invoice, isLoading } = useGetInvoice(invoiceId);

  const handlePrint = () => {
    window.print();
  };

  if (isLoading) {
    return (
      <Layout>
        <div className="p-8 space-y-6">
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
      <div className="p-8 space-y-6">
        {/* Action buttons - hidden when printing */}
        <div className="flex items-center justify-between print:hidden">
          <Link href="/invoices">
            <Button variant="outline" data-testid="button-back">
              <ArrowLeft className="w-5 h-5 mr-2" />
              Back
            </Button>
          </Link>
          <Button onClick={handlePrint} className="bg-primary hover:bg-primary/90" data-testid="button-print">
            <Printer className="w-5 h-5 mr-2" />
            Print Invoice
          </Button>
        </div>

        {/* Invoice content - formatted for printing */}
        <div className="bg-white text-black p-12 shadow-lg print:shadow-none print:p-0" id="invoice-content">
          {/* Header */}
          <div className="text-center mb-8">
            <h1 className="text-3xl font-bold tracking-wide mb-1">TAX INVOICE</h1>
          </div>

          {/* Company details */}
          <div className="border-2 border-black mb-6">
            <div className="flex items-start gap-4 p-4 border-b-2 border-black">
              <img src={logoImg} alt="Nayi Haveli" className="w-20 h-20 object-cover rounded" />
              <div className="flex-1">
                <h2 className="text-2xl font-bold mb-2">NAYE HAVELI</h2>
                <p className="text-sm leading-relaxed">
                  50-60/1 DR. REJAUL KARIM M.M.C MARKET, BERHAMPORE,
                  <br />
                  MURSHIDABAD - 742101, West Bengal
                  <br />
                  State: West Bengal, Code: 19
                </p>
              </div>
            </div>

            {/* Invoice meta and parties */}
            <div className="grid grid-cols-2 border-b-2 border-black">
              <div className="p-4 border-r-2 border-black space-y-2">
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <span className="font-semibold">Invoice No.</span>
                  <span className="font-mono">{invoice.invoiceNumber}</span>
                  <span className="font-semibold">Dated</span>
                  <span>
                    {invoice.dated}
                  </span>
                  <span className="font-semibold">Delivery Note</span>
                  <span>—</span>
                  <span className="font-semibold">Mode/Terms of Payment</span>
                  <span>{invoice.modeOfPayment || '—'}</span>
                </div>
              </div>
              <div className="p-4">
                <p className="font-semibold text-sm mb-2">Consignee (Ship to)</p>
                <div className="text-sm space-y-1">
                  <p className="font-semibold">{invoice.consigneeName || '—'}</p>
                  <p>{invoice.consigneeAddress || ''}</p>
                  {invoice.consigneeState && invoice.consigneePin && (
                    <p>
                      {invoice.consigneeState} - {invoice.consigneePin}
                    </p>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 border-b-2 border-black">
              <div className="p-4 border-r-2 border-black space-y-2">
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <span className="font-semibold">Buyer's Order No.</span>
                  <span>—</span>
                  <span className="font-semibold">Dated</span>
                  <span>—</span>
                </div>
              </div>
              <div className="p-4">
                <p className="font-semibold text-sm mb-2">Buyer (Bill to)</p>
                <div className="text-sm space-y-1">
                  <p className="font-semibold">{invoice.buyerName || '—'}</p>
                  <p>{invoice.buyerAddress || ''}</p>
                  {invoice.buyerState && invoice.buyerPin && (
                    <p>
                      {invoice.buyerState} - {invoice.buyerPin}
                    </p>
                  )}
                </div>
              </div>
            </div>

            <div className="p-4 border-b-2 border-black">
              <div className="grid grid-cols-2 gap-2 text-sm">
                <span className="font-semibold">Terms of Delivery</span>
                <span>{invoice.termsOfDelivery || '—'}</span>
              </div>
            </div>

            {/* Line items table */}
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b-2 border-black">
                  <th className="p-2 text-left font-semibold w-12">Sl No.</th>
                  <th className="p-2 text-left font-semibold">Description of Goods and Services</th>
                  <th className="p-2 text-left font-semibold w-24">HSN/SAC</th>
                  <th className="p-2 text-right font-semibold w-20">Quantity</th>
                  <th className="p-2 text-right font-semibold w-24">Rate</th>
                  <th className="p-2 text-center font-semibold w-16">Per</th>
                  <th className="p-2 text-right font-semibold w-28">Amount</th>
                </tr>
              </thead>
              <tbody>
                {invoice.items.map((item, index) => (
                  <tr key={item.id} className="border-b border-black">
                    <td className="p-2 text-center">{index + 1}</td>
                    <td className="p-2">{item.description}</td>
                    <td className="p-2 font-mono text-xs">{item.hsnSac || '—'}</td>
                    <td className="p-2 text-right">{item.quantity}</td>
                    <td className="p-2 text-right">
                      {item.rate.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="p-2 text-center">{item.unit}</td>
                    <td className="p-2 text-right font-semibold">
                      {item.amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                  </tr>
                ))}
                <tr className="border-b-2 border-black bg-gray-50">
                  <td colSpan={6} className="p-2 text-right font-bold">
                    Total
                  </td>
                  <td className="p-2 text-right font-bold">
                    ₹{invoice.totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                </tr>
              </tbody>
            </table>

            {/* Amount in words */}
            <div className="p-4 border-b-2 border-black">
              <p className="text-sm">
                <span className="font-semibold">Amount Chargeable (in words):</span>
                <br />
                <span className="italic">{numberToIndianWords(invoice.totalAmount)}</span>
              </p>
            </div>

            {/* Tax section */}
            <div className="p-4 border-b-2 border-black">
              <p className="text-sm">
                <span className="font-semibold">Tax Amount (in words):</span> NIL
              </p>
            </div>

            {/* Declaration */}
            <div className="grid grid-cols-2">
              <div className="p-4 border-r-2 border-black">
                <p className="text-xs italic">
                  <span className="font-semibold">Declaration:</span>
                  <br />
                  We declare that this invoice shows the actual price of the goods described and that all particulars
                  are true and correct.
                </p>
              </div>
              <div className="p-4">
                <p className="text-sm text-right mb-16">for NAYE HAVELI</p>
                <div className="border-t border-black pt-2">
                  <p className="text-sm text-right font-semibold">Authorised Signatory</p>
                  <p className="text-xs text-right mt-1">Arindam Mondal</p>
                </div>
              </div>
            </div>
          </div>

          <p className="text-center text-xs italic text-gray-600 mt-4">This is a Computer Generated Invoice</p>
        </div>
      </div>

      {/* Print-specific styles */}
      <style>{`
        @media print {
          body {
            print-color-adjust: exact;
            -webkit-print-color-adjust: exact;
          }
          .print\\:hidden {
            display: none !important;
          }
          .print\\:shadow-none {
            box-shadow: none !important;
          }
          .print\\:p-0 {
            padding: 0 !important;
          }
          #invoice-content {
            margin: 0;
            padding: 0;
          }
        }
      `}</style>
    </Layout>
  );
}

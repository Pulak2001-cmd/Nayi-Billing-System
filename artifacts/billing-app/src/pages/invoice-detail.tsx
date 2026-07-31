import { useParams, Link } from 'wouter';
import { useGetInvoice } from '@workspace/api-client-react';
import { Layout } from '@/components/layout';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, Printer } from 'lucide-react';
import { numberToIndianWords } from '@/lib/number-to-words';
import logoImg from '@/assets/logo.jpg';
import signatureImg from '@/assets/signature.png';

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

        {/* Invoice content */}
        <div className="bg-white text-black p-12 shadow-lg print:shadow-none print:p-0" id="invoice-content">
          {/* Header */}
          <div className="text-center mb-4">
            <h1 className="text-3xl font-bold tracking-widest mb-1">TAX INVOICE</h1>
          </div>

          <div className="border-2 border-black">
            {/* Company header */}
            <div className="flex items-start gap-4 p-4 border-b-2 border-black">
              <img src={logoImg} alt="Naye Haveli" className="w-20 h-20 object-cover rounded" />
              <div className="flex-1">
                <h2 className="text-2xl font-bold mb-1">NAYE HAVELI</h2>
                <p className="text-sm leading-relaxed">
                  50-60/1 DR. REJAUL KARIM M.M.C MARKET, BERHAMPORE,<br />
                  MURSHIDABAD - 742101<br />
                  State Name: West Bengal, Code: 19
                </p>
              </div>
            </div>

            {/* Row 1: Invoice meta | Consignee */}
            <div className="grid grid-cols-2 border-b-2 border-black">
              <div className="p-4 border-r-2 border-black">
                <table className="w-full text-sm">
                  <tbody>
                    <tr>
                      <td className="font-semibold pr-3 py-0.5 whitespace-nowrap">Invoice No.</td>
                      <td className="py-0.5">{invoice.invoiceNumber}</td>
                    </tr>
                    <tr>
                      <td className="font-semibold pr-3 py-0.5">Dated</td>
                      <td className="py-0.5">{invoice.dated}</td>
                    </tr>
                    <tr>
                      <td className="font-semibold pr-3 py-0.5">Delivery Note</td>
                      <td className="py-0.5">—</td>
                    </tr>
                    <tr>
                      <td className="font-semibold pr-3 py-0.5 whitespace-nowrap">Mode/Terms of Payment</td>
                      <td className="py-0.5">{invoice.modeOfPayment || '—'}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div className="p-4">
                <p className="font-semibold text-sm mb-1">Consignee (Ship to)</p>
                <div className="text-sm space-y-0.5">
                  <p className="font-semibold">{invoice.consigneeName || '—'}</p>
                  {invoice.consigneeAddress && <p>{invoice.consigneeAddress}</p>}
                  {(invoice.consigneeState || invoice.consigneePin) && (
                    <p>
                      {invoice.consigneeState && `State Name: ${invoice.consigneeState}`}
                      {invoice.consigneeState && invoice.consigneePin && ', '}
                      {invoice.consigneePin && `PIN - ${invoice.consigneePin}`}
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Row 2: Buyer Order | Buyer */}
            <div className="grid grid-cols-2 border-b-2 border-black">
              <div className="p-4 border-r-2 border-black">
                <table className="w-full text-sm">
                  <tbody>
                    <tr>
                      <td className="font-semibold pr-3 py-0.5 whitespace-nowrap">Buyer's Order No.</td>
                      <td className="py-0.5">{invoice.buyerOrderNo || '—'}</td>
                    </tr>
                    <tr>
                      <td className="font-semibold pr-3 py-0.5">Dated</td>
                      <td className="py-0.5">{invoice.buyerOrderDate || '—'}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div className="p-4">
                <p className="font-semibold text-sm mb-1">Buyer (Bill to)</p>
                <div className="text-sm space-y-0.5">
                  <p className="font-semibold">{invoice.buyerName || '—'}</p>
                  {invoice.buyerAddress && <p>{invoice.buyerAddress}</p>}
                  {(invoice.buyerState || invoice.buyerPin) && (
                    <p>
                      {invoice.buyerState && `State Name: ${invoice.buyerState}`}
                      {invoice.buyerState && invoice.buyerPin && ', '}
                      {invoice.buyerPin && `Code: ${invoice.buyerPin}`}
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Purpose / Terms of Delivery */}
            {(invoice.purpose || invoice.termsOfDelivery) && (
              <div className="p-4 border-b-2 border-black text-sm">
                <span className="font-semibold">Terms of Delivery: </span>
                <span>{invoice.purpose || invoice.termsOfDelivery || '—'}</span>
              </div>
            )}

            {/* Line items table */}
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b-2 border-black">
                  <th className="p-2 text-center font-semibold border-r border-black w-10">Sl No.</th>
                  <th className="p-2 text-left font-semibold border-r border-black">Description of Goods and Services</th>
                  <th className="p-2 text-center font-semibold border-r border-black w-20">HSN/SAC</th>
                  <th className="p-2 text-right font-semibold border-r border-black w-20">Quantity</th>
                  <th className="p-2 text-right font-semibold border-r border-black w-24">Rate</th>
                  <th className="p-2 text-center font-semibold border-r border-black w-16">Per</th>
                  <th className="p-2 text-right font-semibold w-28">Amount</th>
                </tr>
              </thead>
              <tbody>
                {invoice.items.map((item, index) => (
                  <tr key={item.id} className="border-b border-black">
                    <td className="p-2 text-center border-r border-black">{index + 1}</td>
                    <td className="p-2 border-r border-black">{item.description}</td>
                    <td className="p-2 text-center font-mono text-xs border-r border-black">{item.hsnSac || ''}</td>
                    <td className="p-2 text-right border-r border-black">{item.quantity} NOS.</td>
                    <td className="p-2 text-right border-r border-black">
                      {item.rate.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="p-2 text-center border-r border-black">{item.unit}</td>
                    <td className="p-2 text-right font-semibold">
                      RS.{item.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </td>
                  </tr>
                ))}
                {/* Spacer rows to match sample invoice look */}
                {invoice.items.length < 4 && Array.from({ length: 4 - invoice.items.length }).map((_, i) => (
                  <tr key={`spacer-${i}`} className="border-b border-black">
                    <td className="p-2 border-r border-black h-8">&nbsp;</td>
                    <td className="p-2 border-r border-black"></td>
                    <td className="p-2 border-r border-black"></td>
                    <td className="p-2 border-r border-black"></td>
                    <td className="p-2 border-r border-black"></td>
                    <td className="p-2 border-r border-black"></td>
                    <td className="p-2"></td>
                  </tr>
                ))}
                <tr className="border-b-2 border-black font-bold">
                  <td colSpan={6} className="p-2 text-right border-r border-black">Total</td>
                  <td className="p-2 text-right">
                    ₹{invoice.totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                </tr>
              </tbody>
            </table>

            {/* Amount in words */}
            <div className="p-4 border-b-2 border-black flex justify-between items-start">
              <div className="text-sm">
                <span className="font-semibold">Amount Chargeable (in words)</span>
                <p className="font-semibold mt-1">{numberToIndianWords(invoice.totalAmount)}</p>
              </div>
              <p className="text-xs italic">E. &amp; O.E</p>
            </div>

            {/* Tax section */}
            <div className="p-3 border-b-2 border-black text-sm">
              <span className="font-semibold">Tax Amount (in words):</span> NIL
            </div>

            {/* Declaration + Signature */}
            <div className="grid grid-cols-2">
              <div className="p-4 border-r-2 border-black">
                <p className="text-xs">
                  <span className="font-semibold">Declaration</span><br />
                  We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct.
                </p>
              </div>
              <div className="p-4 flex flex-col items-end">
                <p className="text-sm font-semibold mb-1">for NAYE HAVELI</p>
                <img
                  src={signatureImg}
                  alt="Authorised Signatory"
                  className="h-16 object-contain my-1"
                  style={{ maxWidth: '160px' }}
                />
                <div className="border-t border-black pt-1 text-right w-full">
                  <p className="text-sm font-semibold">Authorised Signatory</p>
                  <p className="text-xs mt-0.5">Arindam Mondal</p>
                </div>
              </div>
            </div>
          </div>

          <p className="text-center text-xs italic text-gray-500 mt-3">This is a Computer Generated Invoice</p>
        </div>
      </div>

      <style>{`
        @media print {
          body { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
          .print\\:hidden { display: none !important; }
          .print\\:shadow-none { box-shadow: none !important; }
          .print\\:p-0 { padding: 0 !important; }
          #invoice-content { margin: 0; padding: 0; }
        }
      `}</style>
    </Layout>
  );
}

import { useState } from 'react';
import { useParams, Link } from 'wouter';
import { useGetInvoice } from '@workspace/api-client-react';
import { Layout } from '@/components/layout';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, Printer, Download } from 'lucide-react';
import { numberToIndianWords } from '@/lib/number-to-words';
import logoImg from '@/assets/logo.png';
import signatureImg from '@/assets/signature.png';

export default function InvoiceDetail() {
  const params = useParams<{ id: string }>();
  const invoiceId = params.id ? Number(params.id) : 0;
  const { data: invoice, isLoading } = useGetInvoice(invoiceId);
  const [pdfLoading, setPdfLoading] = useState(false);

  const handleDownloadPdf = async () => {
    const el = document.getElementById('invoice-content');
    if (!el || !invoice) return;
    setPdfLoading(true);
    try {
      const [{ default: html2canvas }, { default: jsPDF }] = await Promise.all([
        import('html2canvas'),
        import('jspdf'),
      ]);
      const canvas = await html2canvas(el, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff',
        logging: false,
        onclone: (_clonedDoc, clonedEl) => {
          // Strip all external/internal stylesheets from the clone — the invoice
          // uses only inline styles, but the page-level CSS contains oklch()
          // colours that html2canvas cannot parse and crashes on.
          _clonedDoc.querySelectorAll('link[rel="stylesheet"], style').forEach((s) => s.remove());
          // Make the invoice fill the clone viewport cleanly
          clonedEl.style.maxWidth = 'none';
          clonedEl.style.boxShadow = 'none';
        },
      });
      const imgData = canvas.toDataURL('image/jpeg', 0.97);
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      const ratio = canvas.height / canvas.width;
      const imgW = pageW;
      const imgH = imgW * ratio;
      // If the invoice fits on one page keep it, otherwise scale to fit
      if (imgH <= pageH) {
        pdf.addImage(imgData, 'JPEG', 0, 0, imgW, imgH);
      } else {
        const scaledW = pageH / ratio;
        pdf.addImage(imgData, 'JPEG', (pageW - scaledW) / 2, 0, scaledW, pageH);
      }
      pdf.save(`Invoice-${invoice.invoiceNumber.replace(/\//g, '-')}.pdf`);
    } catch (err) {
      console.error('PDF generation failed:', err);
      alert('Could not generate PDF automatically. Use Print → Save as PDF instead.');
    } finally {
      setPdfLoading(false);
    }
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
      <div className="p-3 md:p-6 space-y-3 md:space-y-4">
        {/* Action bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
          <Link href="/invoices">
            <Button variant="outline" size="sm" data-testid="button-back">
              <ArrowLeft className="w-4 h-4 mr-1" />
              Back
            </Button>
          </Link>
          <div className="flex gap-2">
            <Button
              onClick={handleDownloadPdf}
              disabled={pdfLoading}
              variant="outline"
              size="sm"
              data-testid="button-download-pdf"
            >
              <Download className="w-4 h-4 mr-1" />
              {pdfLoading ? 'Generating…' : 'Download PDF'}
            </Button>
            <Button onClick={() => window.print()} size="sm" className="bg-primary hover:bg-primary/90" data-testid="button-print">
              <Printer className="w-4 h-4 mr-1" />
              Print
            </Button>
          </div>
        </div>

        {/* ── INVOICE DOCUMENT ─────────────────────────────────────── */}
        {/* On mobile: horizontally scrollable so the A4 layout is preserved for printing/PDF */}
        <div className="overflow-x-auto -mx-3 md:mx-0 px-3 md:px-0">
        <div
          id="invoice-content"
          className="bg-white text-gray-900 shadow-2xl print:shadow-none"
          style={{ fontFamily: "'Times New Roman', serif", maxWidth: 860, margin: '0 auto', minWidth: 640 }}
        >
          {/* Gold top accent bar */}
          <div style={{ background: 'linear-gradient(90deg,#7c5c1e 0%,#c9a84c 40%,#7c5c1e 100%)', height: 6 }} />

          {/* ── HEADER ── */}
          <div style={{ background: '#1a1a1a', padding: '20px 32px', display: 'flex', alignItems: 'center', gap: 24 }}>
            {/* Logo on dark background */}
            <img
              src={logoImg}
              alt="Naye Haveli"
              style={{ height: 72, width: 'auto', objectFit: 'contain', flexShrink: 0 }}
            />
            <div style={{ flex: 1 }}>
              <div
                style={{
                  color: '#c9a84c',
                  fontSize: 11,
                  letterSpacing: 4,
                  textTransform: 'uppercase',
                  marginBottom: 2,
                }}
              >
                Tax Invoice
              </div>
              <div style={{ color: '#f0e6cc', fontSize: 13, lineHeight: 1.5 }}>
                50-60/1 Dr. Rejaul Karim M.M.C Market, Berhampore<br />
                Murshidabad – 742101 &nbsp;|&nbsp; State: West Bengal
              </div>
            </div>
            {/* Invoice badge */}
            <div
              style={{
                border: '1.5px solid #c9a84c',
                padding: '10px 20px',
                textAlign: 'center',
                minWidth: 160,
                flexShrink: 0,
              }}
            >
              <div style={{ color: '#c9a84c', fontSize: 10, letterSpacing: 2, textTransform: 'uppercase', marginBottom: 4 }}>
                Invoice No.
              </div>
              <div style={{ color: '#fff', fontWeight: 700, fontSize: 13, letterSpacing: 1 }}>
                {invoice.invoiceNumber}
              </div>
              <div style={{ color: '#c9a84c', fontSize: 10, marginTop: 6, letterSpacing: 1 }}>
                {invoice.dated}
              </div>
            </div>
          </div>

          {/* Gold divider */}
          <div style={{ background: 'linear-gradient(90deg,#7c5c1e 0%,#c9a84c 40%,#7c5c1e 100%)', height: 2 }} />

          {/* ── PARTY DETAILS GRID ── */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', borderBottom: '1px solid #d4b896' }}>
            {/* Left: Invoice meta */}
            <div style={{ padding: '16px 24px', borderRight: '1px solid #d4b896' }}>
              <SectionLabel>Invoice Details</SectionLabel>
              <MetaRow label="Invoice No." value={invoice.invoiceNumber} />
              <MetaRow label="Dated" value={invoice.dated} />
              <MetaRow label="Mode of Payment" value={invoice.modeOfPayment || '—'} />
              <MetaRow label="State Code" value="19" />
              <MetaRow label="Delivery Note" value="—" />
            </div>
            {/* Right: Consignee */}
            <div style={{ padding: '16px 24px' }}>
              <SectionLabel>Consignee (Ship To)</SectionLabel>
              <PartyBlock
                name={invoice.consigneeName}
                address={invoice.consigneeAddress}
                state={invoice.consigneeState}
                pin={invoice.consigneePin}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', borderBottom: '1px solid #d4b896' }}>
            {/* Left: Buyer Order */}
            <div style={{ padding: '16px 24px', borderRight: '1px solid #d4b896' }}>
              <SectionLabel>Buyer's Order</SectionLabel>
              <MetaRow label="Order No." value={invoice.buyerOrderNo || '—'} />
              <MetaRow label="Order Dated" value={invoice.buyerOrderDate || '—'} />
            </div>
            {/* Right: Buyer */}
            <div style={{ padding: '16px 24px' }}>
              <SectionLabel>Buyer (Bill To)</SectionLabel>
              <PartyBlock
                name={invoice.buyerName}
                address={invoice.buyerAddress}
                state={invoice.buyerState}
                pin={invoice.buyerPin}
              />
            </div>
          </div>

          {/* Purpose / Terms */}
          {(invoice.purpose || invoice.termsOfDelivery) && (
            <div style={{ padding: '10px 24px', borderBottom: '1px solid #d4b896', background: '#fdf8f0' }}>
              <span style={{ fontWeight: 700, fontSize: 12, color: '#7c5c1e', textTransform: 'uppercase', letterSpacing: 1 }}>
                Purpose / Terms of Delivery:{' '}
              </span>
              <span style={{ fontSize: 12 }}>{invoice.purpose || invoice.termsOfDelivery}</span>
            </div>
          )}

          {/* ── LINE ITEMS TABLE ── */}
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
            <thead>
              <tr style={{ background: '#1a1a1a', color: '#c9a84c' }}>
                <Th align="center" width={36}>Sl.</Th>
                <Th align="left">Description of Goods and Services</Th>
                <Th align="center" width={64}>HSN/SAC</Th>
                <Th align="right" width={80}>Quantity</Th>
                <Th align="right" width={90}>Rate (₹)</Th>
                <Th align="center" width={52}>Per</Th>
                <Th align="right" width={110}>Amount (₹)</Th>
              </tr>
            </thead>
            <tbody>
              {invoice.items.map((item, index) => (
                <tr
                  key={item.id}
                  style={{ background: index % 2 === 0 ? '#fff' : '#fdf8f0', borderBottom: '1px solid #e8d9c0' }}
                >
                  <Td align="center" style={{ color: '#7c5c1e', fontWeight: 600 }}>{index + 1}</Td>
                  <Td align="left" style={{ fontWeight: 500 }}>{item.description}</Td>
                  <Td align="center" style={{ fontFamily: 'monospace', fontSize: 11 }}>{item.hsnSac || ''}</Td>
                  <Td align="right">{item.quantity} NOS.</Td>
                  <Td align="right">{item.rate.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</Td>
                  <Td align="center">{item.unit}</Td>
                  <Td align="right" style={{ fontWeight: 600 }}>
                    {item.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </Td>
                </tr>
              ))}
              {/* Filler rows */}
              {invoice.items.length < 5 && Array.from({ length: 5 - invoice.items.length }).map((_, i) => (
                <tr key={`filler-${i}`} style={{ background: i % 2 === 0 ? '#fdf8f0' : '#fff', borderBottom: '1px solid #e8d9c0' }}>
                  <Td align="center">&nbsp;</Td>
                  <Td align="left"></Td>
                  <Td align="center"></Td>
                  <Td align="right"></Td>
                  <Td align="right"></Td>
                  <Td align="center"></Td>
                  <Td align="right"></Td>
                </tr>
              ))}
              {/* Total row */}
              <tr style={{ background: '#1a1a1a', color: '#fff' }}>
                <td colSpan={6} style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700, fontSize: 13, letterSpacing: 0.5 }}>
                  TOTAL
                </td>
                <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700, fontSize: 14, color: '#c9a84c' }}>
                  ₹{invoice.totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </td>
              </tr>
            </tbody>
          </table>

          {/* ── AMOUNT IN WORDS ── */}
          <div
            style={{
              padding: '12px 24px',
              borderBottom: '1px solid #d4b896',
              background: '#fdf8f0',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
            }}
          >
            <div>
              <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: 1, color: '#7c5c1e', marginBottom: 3, fontWeight: 700 }}>
                Amount Chargeable (in words)
              </div>
              <div style={{ fontWeight: 700, fontSize: 13 }}>{numberToIndianWords(invoice.totalAmount)}</div>
            </div>
            <div style={{ fontSize: 10, color: '#888', fontStyle: 'italic', marginTop: 4 }}>E. &amp; O.E</div>
          </div>

          {/* Tax note */}
          <div style={{ padding: '8px 24px', borderBottom: '1px solid #d4b896', fontSize: 11 }}>
            <span style={{ fontWeight: 700 }}>Tax Amount (in words):</span>{' '}
            <span style={{ color: '#555' }}>NIL</span>
          </div>

          {/* ── FOOTER: Declaration + Signature ── */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
            <div style={{ padding: '16px 24px', borderRight: '1px solid #d4b896' }}>
              <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: 1, color: '#7c5c1e', fontWeight: 700, marginBottom: 6 }}>
                Declaration
              </div>
              <p style={{ fontSize: 11, color: '#444', lineHeight: 1.6 }}>
                We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct.
              </p>
            </div>
            <div style={{ padding: '16px 24px', display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#1a1a1a', marginBottom: 4 }}>for NAYE HAVELI</div>
              <img
                src={signatureImg}
                alt="Signature"
                style={{ height: 56, objectFit: 'contain', maxWidth: 160, margin: '6px 0' }}
              />
              <div
                style={{
                  borderTop: '1.5px solid #7c5c1e',
                  paddingTop: 6,
                  textAlign: 'right',
                  width: '100%',
                }}
              >
                <div style={{ fontWeight: 700, fontSize: 12, color: '#1a1a1a' }}>Authorised Signatory</div>
                <div style={{ fontSize: 11, color: '#555', marginTop: 2 }}>Arindam Mondal</div>
              </div>
            </div>
          </div>

          {/* Bottom accent */}
          <div style={{ background: 'linear-gradient(90deg,#7c5c1e 0%,#c9a84c 40%,#7c5c1e 100%)', height: 2 }} />
          <div style={{ textAlign: 'center', padding: '8px 0', fontSize: 10, color: '#999', letterSpacing: 1 }}>
            This is a Computer Generated Invoice
          </div>
          <div style={{ background: 'linear-gradient(90deg,#7c5c1e 0%,#c9a84c 40%,#7c5c1e 100%)', height: 4 }} />
        </div>
        </div>{/* end scroll wrapper */}
      </div>{/* end outer container */}

      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 8mm;
          }
          html, body {
            height: auto !important;
            overflow: visible !important;
            print-color-adjust: exact;
            -webkit-print-color-adjust: exact;
          }
          /* Hide everything except the invoice */
          body > * { display: none !important; }
          #root > * { display: none !important; }
          /* Show only the invoice content */
          #invoice-content {
            display: block !important;
            position: fixed !important;
            top: 0 !important;
            left: 0 !important;
            width: 100% !important;
            max-width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            box-shadow: none !important;
            font-size: 11px !important;
          }
          /* Prevent any element from creating extra blank pages */
          * {
            page-break-inside: avoid;
            break-inside: avoid;
          }
          table { page-break-inside: auto; break-inside: auto; }
          tr { page-break-inside: avoid; break-inside: avoid; }
        }
      `}</style>
    </Layout>
  );
}

/* ── Small helper components ── */

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        fontSize: 10,
        textTransform: 'uppercase',
        letterSpacing: 1.5,
        color: '#7c5c1e',
        fontWeight: 700,
        marginBottom: 8,
        borderBottom: '1px solid #e8d9c0',
        paddingBottom: 4,
      }}
    >
      {children}
    </div>
  );
}

function MetaRow({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: 'flex', gap: 8, marginBottom: 4, fontSize: 12 }}>
      <span style={{ fontWeight: 600, minWidth: 120, color: '#444', flexShrink: 0 }}>{label}</span>
      <span style={{ color: '#222' }}>{value}</span>
    </div>
  );
}

function PartyBlock({
  name,
  address,
  state,
  pin,
}: {
  name?: string | null;
  address?: string | null;
  state?: string | null;
  pin?: string | null;
}) {
  return (
    <div style={{ fontSize: 12, lineHeight: 1.6 }}>
      <div style={{ fontWeight: 700, fontSize: 13 }}>{name || '—'}</div>
      {address && address.split(/,\s*/).map((line, i) => (
        <div key={i} style={{ color: '#444' }}>{line}</div>
      ))}
      {(state || pin) && (
        <div style={{ color: '#555' }}>
          {state && `State: ${state}`}
          {state && pin && '  |  '}
          {pin && `PIN – ${pin}`}
        </div>
      )}
    </div>
  );
}

function Th({
  children,
  align = 'left',
  width,
}: {
  children: React.ReactNode;
  align?: React.CSSProperties['textAlign'];
  width?: number;
}) {
  return (
    <th
      style={{
        padding: '10px 10px',
        textAlign: align,
        fontWeight: 700,
        fontSize: 11,
        letterSpacing: 0.5,
        textTransform: 'uppercase',
        width: width ? `${width}px` : undefined,
        borderRight: '1px solid #3a3a2a',
      }}
    >
      {children}
    </th>
  );
}

function Td({
  children,
  align = 'left',
  style = {},
}: {
  children: React.ReactNode;
  align?: React.CSSProperties['textAlign'];
  style?: React.CSSProperties;
}) {
  return (
    <td
      style={{
        padding: '8px 10px',
        textAlign: align,
        borderRight: '1px solid #e8d9c0',
        ...style,
      }}
    >
      {children}
    </td>
  );
}

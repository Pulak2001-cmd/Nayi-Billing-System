import { useState } from 'react';
import { useParams, Link, useLocation } from 'wouter';
import { useGetInvoice, useDeleteInvoice, getListInvoicesQueryKey, getGetInvoiceStatsQueryKey } from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { Layout } from '@/components/layout';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, Printer, Download, Pencil, Trash2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { numberToIndianWords } from '@/lib/number-to-words';
import logoImg from '@/assets/logo.png';
import signatureImg from '@/assets/signature.png';

export default function InvoiceDetail() {
  const params = useParams<{ id: string }>();
  const invoiceId = params.id ? Number(params.id) : 0;
  const { data: invoice, isLoading } = useGetInvoice(invoiceId);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const deleteInvoice = useDeleteInvoice();

  const handleDelete = () => {
    deleteInvoice.mutate(
      { id: invoiceId },
      {
        onSuccess: () => {
          toast({ title: 'Deleted', description: 'Invoice deleted successfully' });
          queryClient.invalidateQueries({ queryKey: getListInvoicesQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetInvoiceStatsQueryKey() });
          setLocation('/invoices');
        },
        onError: (error) => {
          toast({
            title: 'Error',
            description: error.message || 'Failed to delete invoice',
            variant: 'destructive',
          });
          setDeleteConfirm(false);
        },
      },
    );
  };

  const handleDownloadPdf = () => {
    const el = document.getElementById('invoice-content');
    if (!el || !invoice) return;

    // Use the browser's native print engine — it fully supports flexbox/grid
    // and always produces true A4. html2canvas doesn't render flex/grid reliably.
    const win = window.open('', '_blank', 'width=920,height=700,left=100,top=80');
    if (!win) {
      alert('Popups are blocked — please allow popups for this page, then try again.\nAlternatively, use the Print button and choose "Save as PDF".');
      return;
    }

    // Grab the base URL so relative asset paths (logo, signature) resolve correctly
    const base = `${window.location.origin}`;

    win.document.write(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Invoice ${invoice.invoiceNumber}</title>
  <base href="${base}/" />
  <style>
    @page { size: A4 portrait; margin: 8mm; }
    *, *::before, *::after {
      box-sizing: border-box;
      print-color-adjust: exact;
      -webkit-print-color-adjust: exact;
    }
    body {
      margin: 0; padding: 0;
      font-family: 'Times New Roman', Georgia, serif;
      background: #ffffff;
    }
    table { border-collapse: collapse; width: 100%; }
    img { display: block; }
  </style>
</head>
<body>
${el.outerHTML}
<script>
  // Auto-print once images are loaded, then close
  window.addEventListener('load', function () {
    setTimeout(function () {
      window.print();
    }, 500);
  });
  window.onafterprint = function () { window.close(); };
<\/script>
</body>
</html>`);
    win.document.close();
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
          <Link href="/invoices"><Button>Back to Invoices</Button></Link>
        </div>
      </Layout>
    );
  }

  /* ── palette ─────────────────────────────────────────────────── */
  const gold   = '#b8860b';   // dark gold — readable on white
  const green  = '#1a3a2a';   // deep forest green (brand)
  const border = '#c8b99a';   // warm tan border
  const labelC = '#5a4a2a';   // warm brown for labels
  const stripe = '#faf7f2';   // warm off-white alternate row

  return (
    <Layout>
      <div className="p-3 md:p-6 space-y-3 md:space-y-4">

        {/* Action bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
          <Link href="/invoices">
            <Button variant="outline" size="sm" data-testid="button-back">
              <ArrowLeft className="w-4 h-4 mr-1" />Back
            </Button>
          </Link>
          <div className="flex gap-2">
            <Button
              onClick={handleDownloadPdf}
              variant="outline"
              size="sm"
              data-testid="button-download-pdf"
            >
              <Download className="w-4 h-4 mr-1" />
              Download PDF
            </Button>
            <Button
              onClick={() => window.print()}
              size="sm"
              variant="outline"
              data-testid="button-print"
            >
              <Printer className="w-4 h-4 mr-1" />Print
            </Button>
            <Link href={`/invoices/${invoiceId}/edit`}>
              <Button size="sm" variant="outline" data-testid="button-edit">
                <Pencil className="w-4 h-4 mr-1" />Edit
              </Button>
            </Link>
            {!deleteConfirm ? (
              <Button
                size="sm"
                variant="destructive"
                onClick={() => setDeleteConfirm(true)}
                data-testid="button-delete"
              >
                <Trash2 className="w-4 h-4 mr-1" />Delete
              </Button>
            ) : (
              <div className="flex gap-1 items-center bg-destructive/10 border border-destructive/30 rounded-md px-2 py-1">
                <span className="text-sm text-destructive font-medium">Delete this invoice?</span>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={handleDelete}
                  disabled={deleteInvoice.isPending}
                  data-testid="button-delete-confirm"
                >
                  {deleteInvoice.isPending ? 'Deleting…' : 'Yes, delete'}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setDeleteConfirm(false)}
                  data-testid="button-delete-cancel"
                >
                  Cancel
                </Button>
              </div>
            )}
          </div>
        </div>

        {/* Scroll wrapper for mobile */}
        <div className="overflow-x-auto -mx-3 md:mx-0 px-3 md:px-0">

          {/* ══ INVOICE DOCUMENT ══════════════════════════════════════ */}
          <div
            id="invoice-content"
            style={{
              background: '#ffffff',
              fontFamily: "'Times New Roman', Georgia, serif",
              maxWidth: 860,
              minWidth: 640,
              margin: '0 auto',
              boxShadow: '0 8px 32px rgba(26,58,42,0.13)',
              border: `1.5px solid ${border}`,
              borderRadius: 2,
              overflow: 'hidden',
            }}
          >
            {/* Top tri-colour accent */}
            <div style={{ display: 'flex', height: 6 }}>
              <div style={{ flex: 1, background: gold }} />
              <div style={{ flex: 3, background: green }} />
              <div style={{ flex: 1, background: gold }} />
            </div>

            {/* ── LETTERHEAD ────────────────────────────────────────── */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 18, padding: '18px 28px 14px', background: '#fff', borderBottom: `1.5px solid ${border}` }}>
              {/* Logo */}
              <div style={{ background: '#111', padding: 6, borderRadius: 6, flexShrink: 0, boxShadow: '0 2px 8px rgba(0,0,0,0.25)' }}>
                <img src={logoImg} alt="Naye Haveli" style={{ height: 60, width: 'auto', display: 'block' }} />
              </div>

              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 24, fontWeight: 900, color: green, letterSpacing: 3, textTransform: 'uppercase', lineHeight: 1 }}>
                  Naye Haveli
                </div>
                <div style={{ width: 48, height: 2, background: gold, margin: '5px 0 6px' }} />
                <div style={{ fontSize: 10.5, color: '#666', lineHeight: 1.6 }}>
                  50-60/1 Dr. Rejaul Karim M.M.C Market, Berhampore, Murshidabad – 742101<br />
                  State: West Bengal &nbsp;|&nbsp; GSTIN: 19XXXXXXXXXXXXXXX
                </div>
              </div>

              {/* TAX INVOICE badge */}
              <div style={{ textAlign: 'right', flexShrink: 0 }}>
                <div style={{
                  display: 'inline-block',
                  background: green, color: '#fff',
                  fontSize: 13, fontWeight: 800, letterSpacing: 2,
                  textTransform: 'uppercase',
                  padding: '5px 14px', borderRadius: 3,
                  marginBottom: 10,
                }}>
                  TAX INVOICE
                </div>
                <div style={{ fontSize: 11.5, color: '#333', lineHeight: 1.8 }}>
                  <div><span style={{ color: '#888', fontWeight: 600 }}>Invoice No. </span><span style={{ fontWeight: 800, color: green }}>{invoice.invoiceNumber}</span></div>
                  <div><span style={{ color: '#888', fontWeight: 600 }}>Date&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; </span><span style={{ fontWeight: 700 }}>{invoice.dated}</span></div>
                </div>
              </div>
            </div>

            {/* ── PARTY GRID ────────────────────────────────────────── */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', borderBottom: `1.5px solid ${border}` }}>
              <div style={{ padding: '13px 22px', borderRight: `1px solid ${border}` }}>
                <SLabel color={green}>Invoice Details</SLabel>
                <MetaRow label="Invoice No." value={invoice.invoiceNumber} gold={gold} />
                <MetaRow label="Date" value={invoice.dated} gold={gold} />
                <MetaRow label="Mode of Payment" value={invoice.modeOfPayment || '—'} gold={gold} />
                <MetaRow label="State Code" value="19" gold={gold} />
                <MetaRow label="Delivery Note" value="—" gold={gold} />
              </div>
              <div style={{ padding: '13px 22px' }}>
                <SLabel color={green}>Consignee (Ship To)</SLabel>
                <PartyBlock name={invoice.consigneeName} address={invoice.consigneeAddress} state={invoice.consigneeState} pin={invoice.consigneePin} green={green} />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', borderBottom: `1.5px solid ${border}` }}>
              <div style={{ padding: '13px 22px', borderRight: `1px solid ${border}` }}>
                <SLabel color={green}>Buyer's Order</SLabel>
                <MetaRow label="Order No." value={invoice.buyerOrderNo || '—'} gold={gold} />
                <MetaRow label="Order Date" value={invoice.buyerOrderDate || '—'} gold={gold} />
              </div>
              <div style={{ padding: '13px 22px' }}>
                <SLabel color={green}>Buyer (Bill To)</SLabel>
                <PartyBlock name={invoice.buyerName} address={invoice.buyerAddress} state={invoice.buyerState} pin={invoice.buyerPin} green={green} />
              </div>
            </div>

            {/* Purpose / Terms */}
            {(invoice.purpose || invoice.termsOfDelivery) && (
              <div style={{ padding: '8px 22px', borderBottom: `1.5px solid ${border}`, background: stripe, fontSize: 11.5 }}>
                <span style={{ fontWeight: 700, color: labelC }}>Purpose / Terms of Delivery: </span>
                <span style={{ color: '#333' }}>{invoice.purpose || invoice.termsOfDelivery}</span>
              </div>
            )}

            {/* ── LINE ITEMS ────────────────────────────────────────── */}
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ background: green, color: '#fff' }}>
                  <Th align="center" w={34}>Sl.</Th>
                  <Th align="left">Description of Goods and Services</Th>
                  <Th align="center" w={62}>HSN/SAC</Th>
                  <Th align="right" w={80}>Quantity</Th>
                  <Th align="right" w={88}>Rate (₹)</Th>
                  <Th align="center" w={50}>Per</Th>
                  <Th align="right" w={108}>Amount (₹)</Th>
                </tr>
              </thead>
              <tbody>
                {invoice.items.map((item, idx) => (
                  <tr key={item.id} style={{ background: idx % 2 === 0 ? '#fff' : stripe, borderBottom: `1px solid ${border}` }}>
                    <Td align="center" style={{ color: gold, fontWeight: 800 }}>{idx + 1}</Td>
                    <Td align="left" style={{ fontWeight: 600 }}>{item.description}</Td>
                    <Td align="center" style={{ fontFamily: 'monospace', fontSize: 11 }}>{item.hsnSac || ''}</Td>
                    <Td align="right">{item.quantity} NOS.</Td>
                    <Td align="right">{item.rate.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</Td>
                    <Td align="center">{item.unit}</Td>
                    <Td align="right" style={{ fontWeight: 700 }}>{item.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</Td>
                  </tr>
                ))}
                <tr style={{ background: green, color: '#fff' }}>
                  <td colSpan={6} style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 700, fontSize: 12, letterSpacing: 1 }}>TOTAL</td>
                  <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 900, fontSize: 15, color: '#ffd700', letterSpacing: 0.5 }}>
                    ₹{invoice.totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                </tr>
              </tbody>
            </table>

            {/* ── AMOUNT IN WORDS ───────────────────────────────────── */}
            <div style={{ padding: '10px 22px', borderBottom: `1.5px solid ${border}`, background: stripe, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontSize: 9.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1.2, color: labelC, marginBottom: 3 }}>Amount Chargeable (in words)</div>
                <div style={{ fontWeight: 700, fontSize: 13, color: '#1a1a1a' }}>{numberToIndianWords(invoice.totalAmount)}</div>
              </div>
              <div style={{ fontSize: 10, color: '#aaa', fontStyle: 'italic' }}>E. &amp; O.E</div>
            </div>

            {/* Tax note */}
            <div style={{ padding: '6px 22px', borderBottom: `1.5px solid ${border}`, fontSize: 11, background: '#fff' }}>
              <span style={{ fontWeight: 700, color: labelC }}>Tax Amount (in words): </span>
              <span style={{ color: '#555' }}>NIL</span>
            </div>

            {/* ── BANK DETAILS ──────────────────────────────────────── */}
            <div style={{ borderBottom: `1.5px solid ${border}`, background: '#f0f7f3' }}>
              {/* Header bar */}
              <div style={{
                display: 'flex', alignItems: 'center', gap: 10,
                padding: '8px 22px',
                background: green,
                color: '#fff',
              }}>
                {/* Bank icon */}
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="10" width="18" height="11" rx="1"/><path d="M7 10V7"/><path d="M12 10V7"/><path d="M17 10V7"/>
                  <path d="M3 10l9-7 9 7"/>
                </svg>
                <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: 2, textTransform: 'uppercase' }}>
                  Bank Details — Payment Information
                </span>
              </div>

              {/* Details grid */}
              <div style={{ padding: '12px 22px 14px', display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px 24px' }}>
                {/* A/C No. — spans full width, most prominent */}
                <div style={{
                  gridColumn: '1 / -1',
                  background: '#fff',
                  border: `1.5px solid ${border}`,
                  borderLeft: `4px solid ${green}`,
                  borderRadius: 4,
                  padding: '8px 14px',
                  display: 'flex', alignItems: 'center', gap: 24,
                }}>
                  <div>
                    <div style={{ fontSize: 9, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1.5, color: '#888', marginBottom: 2 }}>Account Number</div>
                    <div style={{ fontSize: 20, fontWeight: 900, color: green, letterSpacing: 3, fontFamily: "'Courier New', monospace" }}>
                      3331 0500 6445
                    </div>
                  </div>
                  <div style={{ borderLeft: `1px solid ${border}`, paddingLeft: 24 }}>
                    <div style={{ fontSize: 9, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1.5, color: '#888', marginBottom: 2 }}>IFS Code</div>
                    <div style={{ fontSize: 17, fontWeight: 800, color: '#b8860b', letterSpacing: 2, fontFamily: "'Courier New', monospace" }}>
                      ICIC0003531
                    </div>
                  </div>
                </div>

                {/* Row 2: three detail cells */}
                <BankCell label="Bank Name" value="ICICI Bank" green={green} />
                <BankCell label="Branch" value="Berhampore – Tagore Road Branch" green={green} />
                <BankCell label="Account Type" value="Current Account" green={green} />
              </div>
            </div>

            {/* ── DECLARATION + SIGNATURE ───────────────────────────── */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
              <div style={{ padding: '14px 22px', borderRight: `1px solid ${border}` }}>
                <div style={{ fontSize: 9.5, fontWeight: 800, textTransform: 'uppercase', letterSpacing: 1.5, color: green, marginBottom: 7, borderBottom: `1px solid ${border}`, paddingBottom: 5 }}>Declaration</div>
                <p style={{ fontSize: 11, color: '#666', lineHeight: 1.75, margin: 0 }}>
                  We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct.
                </p>
              </div>
              <div style={{ padding: '14px 22px', display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: green, letterSpacing: 1 }}>for NAYE HAVELI</div>
                <img src={signatureImg} alt="Signature" style={{ height: 58, objectFit: 'contain', maxWidth: 160, margin: '8px 0 4px' }} />
                <div style={{ borderTop: `2px solid ${green}`, paddingTop: 6, textAlign: 'right', width: '100%' }}>
                  <div style={{ fontWeight: 800, fontSize: 12, color: '#111', letterSpacing: 0.5 }}>Authorised Signatory</div>
                  <div style={{ fontSize: 11, color: '#888', marginTop: 2 }}>Arindam Mondal</div>
                </div>
              </div>
            </div>

            {/* Bottom accent + footer */}
            <div style={{ display: 'flex', height: 4 }}>
              <div style={{ flex: 1, background: gold }} />
              <div style={{ flex: 3, background: green }} />
              <div style={{ flex: 1, background: gold }} />
            </div>
            <div style={{ textAlign: 'center', padding: '5px 0', fontSize: 9.5, color: '#aaa', letterSpacing: 1.5, background: stripe, textTransform: 'uppercase' }}>
              This is a Computer Generated Invoice
            </div>
          </div>

        </div>{/* end scroll wrapper */}
      </div>{/* end outer container */}

      <style>{`
        @media print {
          @page { size: A4 portrait; margin: 8mm; }
          html, body { height: auto !important; overflow: visible !important;
            print-color-adjust: exact; -webkit-print-color-adjust: exact; }
          body > * { display: none !important; }
          #root > * { display: none !important; }
          #invoice-content {
            display: block !important; position: fixed !important;
            top: 0 !important; left: 0 !important;
            width: 100% !important; max-width: 100% !important;
            margin: 0 !important; box-shadow: none !important; border: none !important;
            font-size: 11px !important;
          }
          * { page-break-inside: avoid; break-inside: avoid; }
          table { page-break-inside: auto; break-inside: auto; }
          tr { page-break-inside: avoid; break-inside: avoid; }
        }
      `}</style>
    </Layout>
  );
}

/* ── helpers ─────────────────────────────────────────────────────── */

function SLabel({ children, color }: { children: React.ReactNode; color: string }) {
  return (
    <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1.5, color, marginBottom: 8, borderBottom: '1px solid #e0d4c0', paddingBottom: 4 }}>
      {children}
    </div>
  );
}

function MetaRow({ label, value, gold }: { label: string; value: string; gold: string }) {
  return (
    <div style={{ display: 'flex', gap: 8, marginBottom: 4, fontSize: 12 }}>
      <span style={{ fontWeight: 600, color: '#555', minWidth: 118, flexShrink: 0 }}>{label}</span>
      <span style={{ color: '#111' }}>{value}</span>
    </div>
  );
}

function PartyBlock({ name, address, state, pin, green }: {
  name?: string | null; address?: string | null;
  state?: string | null; pin?: string | null; green: string;
}) {
  return (
    <div style={{ fontSize: 12, lineHeight: 1.65 }}>
      <div style={{ fontWeight: 800, fontSize: 13, color: green }}>{name || '—'}</div>
      {address && address.split(/,\s*/).map((line, i) => (
        <div key={i} style={{ color: '#444' }}>{line}</div>
      ))}
      {(state || pin) && (
        <div style={{ color: '#666' }}>
          {state && `State: ${state}`}{state && pin && '  |  '}{pin && `PIN – ${pin}`}
        </div>
      )}
    </div>
  );
}

function Th({ children, align = 'left', w }: { children: React.ReactNode; align?: React.CSSProperties['textAlign']; w?: number }) {
  return (
    <th style={{ padding: '9px 10px', textAlign: align, fontWeight: 700, fontSize: 11, letterSpacing: 0.4, textTransform: 'uppercase', width: w ? `${w}px` : undefined, borderRight: '1px solid rgba(255,255,255,0.15)' }}>
      {children}
    </th>
  );
}

function Td({ children, align = 'left', style = {} }: { children: React.ReactNode; align?: React.CSSProperties['textAlign']; style?: React.CSSProperties }) {
  return (
    <td style={{ padding: '8px 10px', textAlign: align, borderRight: '1px solid #e0d4c0', ...style }}>
      {children}
    </td>
  );
}

function BankCell({ label, value, green }: { label: string; value: string; green: string }) {
  return (
    <div style={{
      background: '#fff',
      border: '1px solid #ddd',
      borderRadius: 4,
      padding: '7px 12px',
    }}>
      <div style={{ fontSize: 9, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1.2, color: '#999', marginBottom: 3 }}>{label}</div>
      <div style={{ fontSize: 12, fontWeight: 700, color: green }}>{value}</div>
    </div>
  );
}

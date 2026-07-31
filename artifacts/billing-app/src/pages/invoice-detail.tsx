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
  const [pdfLoading, setPdfLoading] = useState(false);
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

  const handleDownloadPdf = async () => {
    const el = document.getElementById('invoice-content');
    if (!el || !invoice) return;
    setPdfLoading(true);
    try {
      const [{ default: html2canvas }, { default: jsPDF }] = await Promise.all([
        import('html2canvas'),
        import('jspdf'),
      ]);
      const INVOICE_W = 860;

      const canvas = await html2canvas(el, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff',
        logging: false,
        width: INVOICE_W,
        windowWidth: INVOICE_W,
        onclone: (clonedDoc, clonedEl) => {
          // ── Step 1: strip all stylesheets (oklch crash fix) ──────────
          clonedDoc.querySelectorAll('link[rel="stylesheet"], style').forEach((s) => s.remove());

          // ── Step 2: fully isolate the invoice in a clean body ────────
          // Without isolation, the collapsed page layout (sidebar, wrappers,
          // etc.) renders at the narrow windowWidth and can bleed into the
          // invoice capture bounds, causing the formatting mess in the PDF.
          const body = clonedDoc.body;
          const html = clonedDoc.documentElement;

          // Remove every other child from body, keeping clonedEl alive
          Array.from(body.children).forEach((c) => {
            if (!c.contains(clonedEl)) c.remove();
          });

          // Reset body / html so there's no stray margin/padding
          body.style.cssText = 'margin:0;padding:0;background:#fff;width:860px;';
          html.style.cssText = 'margin:0;padding:0;background:#fff;';

          // Walk up from clonedEl to body, removing siblings on each level
          let node: HTMLElement = clonedEl;
          while (node.parentElement && node.parentElement !== body) {
            const parent = node.parentElement;
            Array.from(parent.children).forEach((c) => { if (c !== node) c.remove(); });
            // Reset any wrapper styles that could constrain width / add overflow
            parent.style.cssText = 'margin:0;padding:0;overflow:visible;background:transparent;display:block;width:100%;';
            node = parent;
          }

          // ── Step 3: reset the invoice element itself ──────────────────
          clonedEl.style.width = `${INVOICE_W}px`;
          clonedEl.style.minWidth = `${INVOICE_W}px`;
          clonedEl.style.maxWidth = `${INVOICE_W}px`;
          clonedEl.style.margin = '0';
          clonedEl.style.boxShadow = 'none';
          clonedEl.style.position = 'static';
        },
      });

      const imgData = canvas.toDataURL('image/jpeg', 0.97);
      // Custom page size = exact content height — no blank space at bottom
      const A4_W_MM = 210;
      const contentH_MM = A4_W_MM * (canvas.height / canvas.width);
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: [A4_W_MM, contentH_MM] });
      pdf.addImage(imgData, 'JPEG', 0, 0, A4_W_MM, contentH_MM);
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
              disabled={pdfLoading}
              variant="outline"
              size="sm"
              data-testid="button-download-pdf"
            >
              <Download className="w-4 h-4 mr-1" />
              {pdfLoading ? 'Generating…' : 'Download PDF'}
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
              boxShadow: '0 4px 24px rgba(0,0,0,0.10)',
              border: `1.5px solid ${border}`,
            }}
          >
            {/* Top accent rule */}
            <div style={{ height: 5, background: green }} />

            {/* ── LETTERHEAD ────────────────────────────────────────── */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 20, padding: '20px 28px 16px', borderBottom: `1.5px solid ${border}` }}>
              {/* Logo in a small framed box */}
              <div style={{ background: '#111', padding: 6, borderRadius: 6, flexShrink: 0 }}>
                <img src={logoImg} alt="Naye Haveli" style={{ height: 64, width: 'auto', display: 'block' }} />
              </div>

              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 22, fontWeight: 800, color: green, letterSpacing: 2, textTransform: 'uppercase' }}>
                  Naye Haveli
                </div>
                <div style={{ fontSize: 11, color: '#555', marginTop: 3, lineHeight: 1.55 }}>
                  50-60/1 Dr. Rejaul Karim M.M.C Market, Berhampore, Murshidabad – 742101<br />
                  State: West Bengal
                </div>
              </div>

              <div style={{ textAlign: 'right', flexShrink: 0 }}>
                <div style={{ fontSize: 18, fontWeight: 800, color: green, letterSpacing: 1, textTransform: 'uppercase' }}>
                  TAX INVOICE
                </div>
                <div style={{ marginTop: 6, fontSize: 11, color: '#444' }}>
                  <span style={{ fontWeight: 700 }}>Invoice No.:</span> {invoice.invoiceNumber}
                </div>
                <div style={{ fontSize: 11, color: '#444', marginTop: 2 }}>
                  <span style={{ fontWeight: 700 }}>Date:</span> {invoice.dated}
                </div>
              </div>
            </div>

            {/* ── PARTY GRID ────────────────────────────────────────── */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', borderBottom: `1.5px solid ${border}` }}>
              {/* Invoice Details */}
              <div style={{ padding: '14px 24px', borderRight: `1px solid ${border}` }}>
                <SLabel color={labelC}>Invoice Details</SLabel>
                <MetaRow label="Invoice No." value={invoice.invoiceNumber} gold={gold} />
                <MetaRow label="Date" value={invoice.dated} gold={gold} />
                <MetaRow label="Mode of Payment" value={invoice.modeOfPayment || '—'} gold={gold} />
                <MetaRow label="State Code" value="19" gold={gold} />
                <MetaRow label="Delivery Note" value="—" gold={gold} />
              </div>
              {/* Consignee */}
              <div style={{ padding: '14px 24px' }}>
                <SLabel color={labelC}>Consignee (Ship To)</SLabel>
                <PartyBlock
                  name={invoice.consigneeName}
                  address={invoice.consigneeAddress}
                  state={invoice.consigneeState}
                  pin={invoice.consigneePin}
                  green={green}
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', borderBottom: `1.5px solid ${border}` }}>
              {/* Buyer's Order */}
              <div style={{ padding: '14px 24px', borderRight: `1px solid ${border}` }}>
                <SLabel color={labelC}>Buyer's Order</SLabel>
                <MetaRow label="Order No." value={invoice.buyerOrderNo || '—'} gold={gold} />
                <MetaRow label="Order Date" value={invoice.buyerOrderDate || '—'} gold={gold} />
              </div>
              {/* Buyer */}
              <div style={{ padding: '14px 24px' }}>
                <SLabel color={labelC}>Buyer (Bill To)</SLabel>
                <PartyBlock
                  name={invoice.buyerName}
                  address={invoice.buyerAddress}
                  state={invoice.buyerState}
                  pin={invoice.buyerPin}
                  green={green}
                />
              </div>
            </div>

            {/* Purpose / Terms */}
            {(invoice.purpose || invoice.termsOfDelivery) && (
              <div style={{ padding: '9px 24px', borderBottom: `1.5px solid ${border}`, background: stripe, fontSize: 12 }}>
                <span style={{ fontWeight: 700, color: labelC }}>Purpose / Terms of Delivery: </span>
                {invoice.purpose || invoice.termsOfDelivery}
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
                    <Td align="center" style={{ color: gold, fontWeight: 700 }}>{idx + 1}</Td>
                    <Td align="left" style={{ fontWeight: 500 }}>{item.description}</Td>
                    <Td align="center" style={{ fontFamily: 'monospace', fontSize: 11 }}>{item.hsnSac || ''}</Td>
                    <Td align="right">{item.quantity} NOS.</Td>
                    <Td align="right">{item.rate.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</Td>
                    <Td align="center">{item.unit}</Td>
                    <Td align="right" style={{ fontWeight: 700 }}>{item.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</Td>
                  </tr>
                ))}
                {/* Total */}
                <tr style={{ background: green, color: '#fff' }}>
                  <td colSpan={6} style={{ padding: '9px 12px', textAlign: 'right', fontWeight: 700, fontSize: 13 }}>TOTAL</td>
                  <td style={{ padding: '9px 12px', textAlign: 'right', fontWeight: 800, fontSize: 14, color: '#ffd700' }}>
                    ₹{invoice.totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                </tr>
              </tbody>
            </table>

            {/* ── AMOUNT IN WORDS ───────────────────────────────────── */}
            <div style={{ padding: '11px 24px', borderBottom: `1.5px solid ${border}`, background: stripe, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, color: labelC, marginBottom: 3 }}>Amount Chargeable (in words)</div>
                <div style={{ fontWeight: 700, fontSize: 13, color: '#222' }}>{numberToIndianWords(invoice.totalAmount)}</div>
              </div>
              <div style={{ fontSize: 10, color: '#888', fontStyle: 'italic', marginTop: 3 }}>E. &amp; O.E</div>
            </div>

            {/* Tax note */}
            <div style={{ padding: '7px 24px', borderBottom: `1.5px solid ${border}`, fontSize: 11 }}>
              <span style={{ fontWeight: 700, color: labelC }}>Tax Amount (in words):</span>{' '}
              <span style={{ color: '#555' }}>NIL</span>
            </div>

            {/* ── DECLARATION + SIGNATURE ───────────────────────────── */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
              <div style={{ padding: '14px 24px', borderRight: `1px solid ${border}` }}>
                <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, color: labelC, marginBottom: 6 }}>Declaration</div>
                <p style={{ fontSize: 11, color: '#555', lineHeight: 1.65, margin: 0 }}>
                  We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct.
                </p>
              </div>
              <div style={{ padding: '14px 24px', display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: green }}>for NAYE HAVELI</div>
                <img
                  src={signatureImg}
                  alt="Signature"
                  style={{ height: 56, objectFit: 'contain', maxWidth: 160, margin: '8px 0' }}
                />
                <div style={{ borderTop: `1.5px solid ${green}`, paddingTop: 6, textAlign: 'right', width: '100%' }}>
                  <div style={{ fontWeight: 700, fontSize: 12, color: '#111' }}>Authorised Signatory</div>
                  <div style={{ fontSize: 11, color: '#666', marginTop: 2 }}>Arindam Mondal</div>
                </div>
              </div>
            </div>

            {/* Bottom rule + footer */}
            <div style={{ height: 3, background: green }} />
            <div style={{ textAlign: 'center', padding: '6px 0', fontSize: 10, color: '#999', letterSpacing: 1, background: stripe }}>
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

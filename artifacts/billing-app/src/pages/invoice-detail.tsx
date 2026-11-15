import { useState } from 'react';
import { useParams, Link, useLocation } from 'wouter';
import {
  useGetInvoice,
  useDeleteInvoice,
  getListInvoicesQueryKey,
  getGetInvoiceStatsQueryKey,
} from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { Layout } from '@/components/layout';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, Download, Pencil, Printer, Trash2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { InvoiceDocument } from '@/components/invoice-document';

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
          queryClient.invalidateQueries({ queryKey: ['/api/invoices/directory'] });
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

    const win = window.open('', '_blank', 'width=920,height=700,left=100,top=80');
    if (!win) {
      alert('Popups are blocked — please allow popups for this page, then try again.\nAlternatively, use the Print button and choose "Save as PDF".');
      return;
    }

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
    .print-page {
      position: relative;
      width: 194mm;
      height: 280mm;
      overflow: hidden;
    }
    #invoice-content {
      width: 100% !important;
      max-width: none !important;
      min-width: 0 !important;
      margin: 0 !important;
      box-shadow: none !important;
      border: none !important;
      transform: translateX(var(--print-offset, 0px)) scale(var(--print-scale, 1));
      transform-origin: top left;
    }
    table { border-collapse: collapse; width: 100%; }
    img { display: block; }
  </style>
</head>
<body>
<div class="print-page">${el.outerHTML}</div>
<script>
  window.addEventListener('load', function () {
    var page = document.querySelector('.print-page');
    var invoice = document.getElementById('invoice-content');
    var images = Array.prototype.slice.call(document.images);
    var imagePromises = images.map(function (image) {
      if (image.complete) return Promise.resolve();
      return new Promise(function (resolve) {
        image.addEventListener('load', resolve, { once: true });
        image.addEventListener('error', resolve, { once: true });
      });
    });
    var fontsReady = document.fonts && document.fonts.ready
      ? document.fonts.ready
      : Promise.resolve();

    Promise.all(imagePromises.concat([fontsReady])).then(function () {
      requestAnimationFrame(function () {
        if (page && invoice) {
          invoice.style.setProperty('--print-scale', '1');
          var widthScale = page.clientWidth / invoice.scrollWidth;
          var heightScale = page.clientHeight / invoice.scrollHeight;
          var scale = Math.min(1, widthScale, heightScale);
          invoice.style.setProperty('--print-scale', String(scale));
          var offset = Math.max(0, (page.clientWidth - invoice.scrollWidth * scale) / 2);
          invoice.style.setProperty('--print-offset', offset + 'px');
        }
        requestAnimationFrame(function () {
          window.print();
        });
      });
    });
  });
  window.onafterprint = function () { window.close(); };
<\/script>
</body>
</html>`);
    win.document.close();
  };

  const handlePrint = () => {
    handleDownloadPdf();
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

  return (
    <Layout>
      <div className="p-3 md:p-6 space-y-3 md:space-y-4">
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
              onClick={handlePrint}
              variant="outline"
              size="sm"
              data-testid="button-print-invoice"
            >
              <Printer className="w-4 h-4 mr-1" />
              Print
            </Button>
            <Link href={`/invoices/${invoiceId}/edit`}>
              <Button size="sm" variant="outline" data-testid="button-edit">
                <Pencil className="w-4 h-4 mr-1" />Edit
              </Button>
            </Link>
            <Link href={`/invoices/new?duplicate=${invoice.id}`}>
              <Button size="sm" variant="outline" data-testid="button-duplicate">Duplicate</Button>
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

        <div className="overflow-x-auto -mx-3 md:mx-0 px-3 md:px-0">
          <InvoiceDocument invoice={invoice} />
        </div>
      </div>

      <style>{`
        @media print {
          @page { size: A4 portrait; margin: 8mm; }
          html, body { height: auto !important; overflow: visible !important;
            print-color-adjust: exact; -webkit-print-color-adjust: exact; }
          body > #root { display: block !important; }
          #root > div { display: block !important; min-height: 0 !important; }
          #root main {
            display: block !important;
            min-width: 0 !important;
            overflow: visible !important;
            padding-top: 0 !important;
          }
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
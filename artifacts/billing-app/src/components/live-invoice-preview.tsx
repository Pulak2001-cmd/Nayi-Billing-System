import { useEffect, useRef, useState } from 'react';
import type { Invoice } from '@workspace/api-client-react';
import { Eye } from 'lucide-react';
import { InvoiceDocument } from '@/components/invoice-document';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const INVOICE_WIDTH = 860;

interface LiveInvoicePreviewProps {
  invoice: Invoice;
}

export function LiveInvoicePreview({ invoice }: LiveInvoicePreviewProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const documentRef = useRef<HTMLDivElement>(null);
  const [viewportWidth, setViewportWidth] = useState(INVOICE_WIDTH);
  const [documentHeight, setDocumentHeight] = useState(1080);

  useEffect(() => {
    const viewport = viewportRef.current;
    const documentElement = documentRef.current;
    if (!viewport || !documentElement) return;

    const measure = () => {
      setViewportWidth(viewport.clientWidth);
      setDocumentHeight(documentElement.offsetHeight);
    };
    measure();

    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    observer.observe(documentElement);
    return () => observer.disconnect();
  }, []);

  const scale = Math.min(1, viewportWidth / INVOICE_WIDTH);

  return (
    <Card
      className="border-card-border bg-card xl:sticky xl:top-6"
      data-testid="live-invoice-preview"
    >
      <CardHeader className="border-b py-4">
        <CardTitle className="flex items-center gap-2 font-serif text-xl">
          <Eye className="h-5 w-5 text-primary" />
          Live Invoice Preview
        </CardTitle>
        <p className="text-xs text-muted-foreground">
          Updates automatically as you change the invoice.
        </p>
      </CardHeader>
      <CardContent className="p-3">
        <div
          ref={viewportRef}
          className="max-h-[calc(100dvh-11rem)] overflow-auto rounded-md bg-muted/40"
        >
          <div style={{ height: documentHeight * scale, minHeight: 480 * scale }}>
            <div
              ref={documentRef}
              style={{
                width: INVOICE_WIDTH,
                transform: `scale(${scale})`,
                transformOrigin: 'top left',
              }}
            >
              <InvoiceDocument
                invoice={invoice}
                id="live-invoice-preview-document"
                className="shadow-none"
              />
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
import type { InvoiceGstOption } from '@workspace/api-client-react';

export const GST_OPTIONS: Array<{
  value: InvoiceGstOption;
  label: string;
}> = [
  { value: 'none', label: 'No GST' },
  { value: 'split_18', label: '9% CGST + 9% SGST' },
  { value: 'flat_18', label: '18% GST' },
  { value: 'igst_18', label: '18% IGST' },
];

function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function getGstBreakdown(
  subtotalValue: number,
  gstOption: InvoiceGstOption,
) {
  const subtotal = roundCurrency(subtotalValue);
  const cgst = gstOption === 'split_18' ? roundCurrency(subtotal * 0.09) : 0;
  const sgst = gstOption === 'split_18' ? roundCurrency(subtotal * 0.09) : 0;
  const flatGst = gstOption === 'flat_18' ? roundCurrency(subtotal * 0.18) : 0;
  const igst = gstOption === 'igst_18' ? roundCurrency(subtotal * 0.18) : 0;
  const tax = roundCurrency(cgst + sgst + flatGst + igst);

  return {
    subtotal,
    cgst,
    sgst,
    flatGst,
    igst,
    tax,
    total: roundCurrency(subtotal + tax),
  };
}

export function formatQuantity(quantity: number): string {
  return quantity.toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  });
}
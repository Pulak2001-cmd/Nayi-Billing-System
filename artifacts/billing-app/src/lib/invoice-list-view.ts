import { z } from 'zod';

const invoiceListViewSchema = z.object({
  currentPage: z.number().int().positive(),
  pageSize: z.union([z.literal(10), z.literal(25), z.literal(50), z.literal(100)]),
  searchQuery: z.string(),
  showAdvancedFilters: z.boolean(),
  organizationFilter: z.string(),
  dateFrom: z.string(),
  dateTo: z.string(),
  amountMin: z.string(),
  amountMax: z.string(),
  sortKey: z.enum([
    'invoiceNumber', 'organization', 'dated', 'buyerName',
    'consigneeName', 'totalAmount', 'createdAt',
  ]),
  sortDirection: z.enum(['asc', 'desc']),
  columnVisibility: z.object({
    company: z.boolean(),
    date: z.boolean(),
    buyer: z.boolean(),
    consignee: z.boolean(),
    amount: z.boolean(),
  }),
});

export type InvoiceListView = z.infer<typeof invoiceListViewSchema>;

function storageKey(userId: number) {
  return `invoice-list-view:${userId}`;
}

export function readInvoiceListView(userId: number | undefined): InvoiceListView | null {
  if (userId === undefined) return null;
  try {
    const raw = sessionStorage.getItem(storageKey(userId));
    if (!raw) return null;
    const result = invoiceListViewSchema.safeParse(JSON.parse(raw));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export function saveInvoiceListView(userId: number | undefined, view: InvoiceListView) {
  if (userId === undefined) return;
  try {
    sessionStorage.setItem(storageKey(userId), JSON.stringify(view));
  } catch {
    // Navigation must still work when browser storage is unavailable.
  }
}

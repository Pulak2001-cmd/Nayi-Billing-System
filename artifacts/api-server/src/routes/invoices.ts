import { Router, type IRouter } from "express";
import { eq, desc, sql } from "drizzle-orm";
import { db, invoicesTable, invoiceItemsTable } from "@workspace/db";
import {
  CreateInvoiceBody,
  UpdateInvoiceBody,
  GetInvoiceParams,
  UpdateInvoiceParams,
  DeleteInvoiceParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

// Helper: convert number to Indian words
function numberToWords(num: number): string {
  if (num === 0) return "Zero";

  const ones = [
    "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
    "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
    "Seventeen", "Eighteen", "Nineteen",
  ];
  const tens = [
    "", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety",
  ];

  function convertBelow1000(n: number): string {
    if (n < 20) return ones[n];
    if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 ? " " + ones[n % 10] : "");
    return ones[Math.floor(n / 100)] + " Hundred" + (n % 100 ? " " + convertBelow1000(n % 100) : "");
  }

  const intPart = Math.floor(num);
  const decPart = Math.round((num - intPart) * 100);

  let result = "";
  let n = intPart;

  if (n >= 10000000) { result += convertBelow1000(Math.floor(n / 10000000)) + " Crore "; n %= 10000000; }
  if (n >= 100000) { result += convertBelow1000(Math.floor(n / 100000)) + " Lakh "; n %= 100000; }
  if (n >= 1000) { result += convertBelow1000(Math.floor(n / 1000)) + " Thousand "; n %= 1000; }
  if (n > 0) { result += convertBelow1000(n); }

  result = result.trim();
  if (decPart > 0) { result += " and " + convertBelow1000(decPart) + " Paise"; }
  return "INR " + result + " Only";
}

// Normalize a raw DB invoice row + items into API shape
function normalizeInvoice(inv: any): any {
  return {
    ...inv,
    totalAmount: parseFloat(inv.totalAmount ?? "0"),
    createdAt: inv.createdAt instanceof Date ? inv.createdAt.toISOString() : inv.createdAt,
    items: (inv.items ?? []).map((item: any) => ({
      ...item,
      quantity: parseFloat(item.quantity ?? "0"),
      rate: parseFloat(item.rate ?? "0"),
      amount: parseFloat(item.amount ?? "0"),
    })),
  };
}

// Helper: build full invoice with items
async function getInvoiceWithItems(id: number) {
  const invoice = await db.query.invoicesTable.findFirst({
    where: eq(invoicesTable.id, id),
    with: { items: true },
  });
  return invoice ? normalizeInvoice(invoice) : null;
}

// Helper: current financial year string e.g. "2025-2026"
function currentFinancialYear(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1; // 1-based
  const startYear = m >= 4 ? y : y - 1;
  return `${startYear}-${startYear + 1}`;
}

// GET /invoices/next-number — must be before /invoices/:id
router.get("/invoices/next-number", async (req, res): Promise<void> => {
  const fy = currentFinancialYear();
  const prefix = `NH/${fy}/`;

  // Find all invoice numbers matching current FY prefix, extract the numeric suffix
  const rows = await db
    .select({ invoiceNumber: invoicesTable.invoiceNumber })
    .from(invoicesTable);

  const numbers = rows
    .map((r) => {
      if (!r.invoiceNumber.startsWith(prefix)) return null;
      const suffix = r.invoiceNumber.slice(prefix.length);
      const n = parseInt(suffix, 10);
      return isNaN(n) ? null : n;
    })
    .filter((n): n is number => n !== null);

  const START = 400; // "0400"
  const next = numbers.length > 0 ? Math.max(...numbers) + 1 : START;
  const invoiceNumber = `${prefix}${String(next).padStart(4, "0")}`;

  res.json({ invoiceNumber });
});

// GET /invoices
router.get("/invoices", async (req, res): Promise<void> => {
  const invoices = await db.query.invoicesTable.findMany({
    orderBy: [desc(invoicesTable.createdAt)],
    with: { items: true },
  });
  res.json(invoices.map(normalizeInvoice));
});

// GET /invoices/stats — must be before /invoices/:id
router.get("/invoices/stats", async (req, res): Promise<void> => {
  const now = new Date();
  const firstOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const [totals] = await db
    .select({
      totalInvoices: sql<number>`count(*)::int`,
      totalRevenue: sql<number>`coalesce(sum(${invoicesTable.totalAmount}), 0)::float`,
    })
    .from(invoicesTable);

  const [monthTotals] = await db
    .select({
      thisMonthInvoices: sql<number>`count(*)::int`,
      thisMonthRevenue: sql<number>`coalesce(sum(${invoicesTable.totalAmount}), 0)::float`,
    })
    .from(invoicesTable)
    .where(sql`${invoicesTable.createdAt} >= ${firstOfMonth}`);

  const recentInvoicesRaw = await db.query.invoicesTable.findMany({
    orderBy: [desc(invoicesTable.createdAt)],
    limit: 5,
    with: { items: true },
  });

  res.json({
    totalInvoices: totals.totalInvoices ?? 0,
    totalRevenue: totals.totalRevenue ?? 0,
    thisMonthInvoices: monthTotals.thisMonthInvoices ?? 0,
    thisMonthRevenue: monthTotals.thisMonthRevenue ?? 0,
    recentInvoices: recentInvoicesRaw.map(normalizeInvoice),
  });
});

// GET /invoices/:id
router.get("/invoices/:id", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const invoice = await getInvoiceWithItems(id);
  if (!invoice) { res.status(404).json({ error: "Invoice not found" }); return; }
  res.json(invoice);
});

// POST /invoices
router.post("/invoices", async (req, res): Promise<void> => {
  const parsed = CreateInvoiceBody.safeParse(req.body);
  if (!parsed.success) {
    req.log.warn({ errors: parsed.error.message }, "Invalid invoice body");
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { items, ...invoiceData } = parsed.data;
  const total = (items ?? []).reduce((sum, item) => sum + item.quantity * item.rate, 0);
  const amountInWords = numberToWords(total);

  const [newInvoice] = await db
    .insert(invoicesTable)
    .values({ ...invoiceData, totalAmount: String(total), amountInWords })
    .returning();

  if (items && items.length > 0) {
    await db.insert(invoiceItemsTable).values(
      items.map((item) => ({
        invoiceId: newInvoice.id,
        description: item.description,
        hsnSac: item.hsnSac ?? null,
        quantity: String(item.quantity),
        unit: item.unit,
        rate: String(item.rate),
        amount: String(item.quantity * item.rate),
      })),
    );
  }

  const created = await getInvoiceWithItems(newInvoice.id);
  res.status(201).json(created);
});

// PATCH /invoices/:id
router.patch("/invoices/:id", async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(rawId, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const bodyParsed = UpdateInvoiceBody.safeParse(req.body);
  if (!bodyParsed.success) {
    res.status(400).json({ error: bodyParsed.error.message });
    return;
  }

  const existing = await db.query.invoicesTable.findFirst({ where: eq(invoicesTable.id, id) });
  if (!existing) { res.status(404).json({ error: "Invoice not found" }); return; }

  const { items, ...invoiceData } = bodyParsed.data;
  const updatePayload: Partial<typeof invoicesTable.$inferInsert> = { ...invoiceData };

  if (items !== undefined) {
    const total = items.reduce((sum, item) => sum + item.quantity * item.rate, 0);
    updatePayload.totalAmount = String(total);
    updatePayload.amountInWords = numberToWords(total);

    await db.delete(invoiceItemsTable).where(eq(invoiceItemsTable.invoiceId, id));
    if (items.length > 0) {
      await db.insert(invoiceItemsTable).values(
        items.map((item) => ({
          invoiceId: id,
          description: item.description,
          hsnSac: item.hsnSac ?? null,
          quantity: String(item.quantity),
          unit: item.unit,
          rate: String(item.rate),
          amount: String(item.quantity * item.rate),
        })),
      );
    }
  }

  if (Object.keys(updatePayload).length > 0) {
    await db.update(invoicesTable).set(updatePayload).where(eq(invoicesTable.id, id));
  }

  const updated = await getInvoiceWithItems(id);
  res.json(updated);
});

// DELETE /invoices/:id
router.delete("/invoices/:id", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const existing = await db.query.invoicesTable.findFirst({ where: eq(invoicesTable.id, id) });
  if (!existing) { res.status(404).json({ error: "Invoice not found" }); return; }

  await db.delete(invoicesTable).where(eq(invoicesTable.id, id));
  res.status(204).send();
});

export default router;

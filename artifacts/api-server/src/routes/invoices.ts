import { Router, type IRouter } from "express";
import { eq, desc, sql } from "drizzle-orm";
import multer from "multer";
import { openai } from "@workspace/integrations-openai-ai-server";
import { db, invoicesTable, invoiceItemsTable } from "@workspace/db";
import {
  CreateInvoiceBody,
  ImportOrderFromPdfResponse,
  UpdateInvoiceBody,
  GetInvoiceParams,
  UpdateInvoiceParams,
  DeleteInvoiceParams,
} from "@workspace/api-zod";

const router: IRouter = Router();
const MAX_ORDER_PDF_SIZE = 10 * 1024 * 1024;
const ORDER_IMPORT_WINDOW_MS = 10 * 60 * 1000;
const ORDER_IMPORT_LIMIT = 5;
const ORDER_IMPORT_MAX_CONCURRENCY = 2;
const orderImportAttempts = new Map<string, number[]>();
let activeOrderImports = 0;
const orderPdfUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_ORDER_PDF_SIZE,
    files: 1,
    fields: 1,
    parts: 2,
  },
});

const orderExtractionSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    consigneeName: { type: ["string", "null"] },
    consigneeAddress: { type: ["string", "null"] },
    consigneeState: { type: ["string", "null"] },
    consigneePin: { type: ["string", "null"] },
    buyerName: { type: ["string", "null"] },
    buyerAddress: { type: ["string", "null"] },
    buyerState: { type: ["string", "null"] },
    buyerPin: { type: ["string", "null"] },
    buyerOrderNo: { type: ["string", "null"] },
    buyerOrderDate: { type: ["string", "null"] },
    purpose: { type: ["string", "null"] },
    termsOfDelivery: { type: ["string", "null"] },
    modeOfPayment: { type: ["string", "null"] },
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          description: { type: "string" },
          hsnSac: { type: ["string", "null"] },
          quantity: { type: ["number", "null"] },
          unit: { type: ["string", "null"] },
          rate: { type: ["number", "null"] },
        },
        required: ["description", "hsnSac", "quantity", "unit", "rate"],
      },
    },
    warnings: { type: "array", items: { type: "string" } },
  },
  required: [
    "consigneeName",
    "consigneeAddress",
    "consigneeState",
    "consigneePin",
    "buyerName",
    "buyerAddress",
    "buyerState",
    "buyerPin",
    "buyerOrderNo",
    "buyerOrderDate",
    "purpose",
    "termsOfDelivery",
    "modeOfPayment",
    "items",
    "warnings",
  ],
} as const;

function nullableText(value: string | null): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function consumeOrderImportAttempt(clientKey: string): boolean {
  const now = Date.now();
  const recentAttempts = (orderImportAttempts.get(clientKey) ?? []).filter(
    (timestamp) => now - timestamp < ORDER_IMPORT_WINDOW_MS,
  );

  if (recentAttempts.length >= ORDER_IMPORT_LIMIT) {
    orderImportAttempts.set(clientKey, recentAttempts);
    return false;
  }

  recentAttempts.push(now);
  orderImportAttempts.set(clientKey, recentAttempts);

  if (orderImportAttempts.size > 1_000) {
    for (const [key, attempts] of orderImportAttempts) {
      if (
        attempts.every(
          (timestamp) => now - timestamp >= ORDER_IMPORT_WINDOW_MS,
        )
      ) {
        orderImportAttempts.delete(key);
      }
    }
  }

  return true;
}

function normalizeOrderExtraction(
  data: ReturnType<typeof ImportOrderFromPdfResponse.parse>,
) {
  const warnings = [...data.warnings];
  const items = data.items
    .map((item) => ({
      description: item.description.trim(),
      hsnSac: nullableText(item.hsnSac),
      quantity:
        typeof item.quantity === "number" && Number.isFinite(item.quantity)
          ? item.quantity
          : null,
      unit: nullableText(item.unit),
      rate:
        typeof item.rate === "number" && Number.isFinite(item.rate)
          ? item.rate
          : null,
    }))
    .filter((item) => item.description.length > 0);

  if (items.length === 0) {
    throw new Error("No line items were found in the order PDF");
  }

  if (
    items.some(
      (item) =>
        item.quantity === null || item.rate === null || item.unit === null,
    )
  ) {
    warnings.push(
      "One or more line items are missing quantity, unit, or rate. Please verify them before creating the invoice.",
    );
  }

  return {
    ...data,
    consigneeName: nullableText(data.consigneeName),
    consigneeAddress: nullableText(data.consigneeAddress),
    consigneeState: nullableText(data.consigneeState),
    consigneePin: nullableText(data.consigneePin),
    buyerName: nullableText(data.buyerName),
    buyerAddress: nullableText(data.buyerAddress),
    buyerState: nullableText(data.buyerState),
    buyerPin: nullableText(data.buyerPin),
    buyerOrderNo: nullableText(data.buyerOrderNo),
    buyerOrderDate: nullableText(data.buyerOrderDate),
    purpose: nullableText(data.purpose),
    termsOfDelivery: nullableText(data.termsOfDelivery),
    modeOfPayment: nullableText(data.modeOfPayment),
    items,
    warnings: [...new Set(warnings.filter(Boolean))],
  };
}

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

// POST /invoices/import-order — must be before /invoices/:id
router.post("/invoices/import-order", (req, res): void => {
  orderPdfUpload.single("file")(req, res, async (uploadError) => {
    if (uploadError) {
      const message =
        uploadError instanceof multer.MulterError &&
        uploadError.code === "LIMIT_FILE_SIZE"
          ? "The PDF is too large. Please upload a file smaller than 10 MB."
          : "The PDF upload could not be processed.";
      req.log.warn({ err: uploadError }, "Order PDF upload failed");
      res.status(400).json({ error: message });
      return;
    }

    const file = req.file;
    if (!file) {
      res.status(400).json({ error: "Please select a PDF file to upload." });
      return;
    }

    const hasPdfExtension = file.originalname.toLowerCase().endsWith(".pdf");
    const hasPdfSignature =
      file.buffer.subarray(0, 5).toString("utf8") === "%PDF-";
    if (
      file.mimetype !== "application/pdf" ||
      !hasPdfExtension ||
      !hasPdfSignature
    ) {
      res.status(400).json({ error: "Only valid PDF files are supported." });
      return;
    }

    if (activeOrderImports >= ORDER_IMPORT_MAX_CONCURRENCY) {
      res.status(429).json({
        error:
          "The AI importer is busy. Please wait for the current import to finish and try again.",
      });
      return;
    }

    const clientKey = req.ip || req.socket.remoteAddress || "unknown";
    if (!consumeOrderImportAttempt(clientKey)) {
      res.status(429).json({
        error:
          "Too many PDF imports were requested. Please wait a few minutes and try again.",
      });
      return;
    }

    activeOrderImports += 1;
    try {
      const response = await openai.responses.create({
        model: "gpt-5-mini",
        input: [
          {
            role: "user",
            content: [
              {
                type: "input_file",
                filename: file.originalname,
                file_data: `data:application/pdf;base64,${file.buffer.toString("base64")}`,
              },
              {
                type: "input_text",
                text: [
                  "Extract invoice-ready data from this purchase order or order copy for Naye Haveli.",
                  "Use only information explicitly present in the document. Never guess names, addresses, codes, quantities, rates, or dates.",
                  "Return null for missing scalar fields and add a concise warning for each important missing or ambiguous value.",
                  "Keep dates in the wording used by the source document when possible.",
                  "For consignee, use the delivery/ship-to party. For buyer, use the bill-to/customer/ordering party.",
                  "For purpose, capture the event, service, supply description, or stated reason for the order.",
                  "For every ordered line, extract description, HSN/SAC, quantity, unit, and rate. Do not calculate or invent a rate from a total unless the unit rate is explicit.",
                  "Do not include taxes, subtotals, freight, or grand totals as line items.",
                  "If a field is unreadable or uncertain, return null and mention it in warnings.",
                ].join("\n"),
              },
            ],
          },
        ],
        text: {
          format: {
            type: "json_schema",
            name: "order_pdf_invoice_extraction",
            strict: true,
            schema: orderExtractionSchema,
          },
        },
      });

      if (!response.output_text?.trim()) {
        res.status(422).json({
          error:
            "No readable order data was found in this PDF. Please try a clearer copy or enter the invoice manually.",
        });
        return;
      }

      let modelOutput: unknown;
      try {
        modelOutput = JSON.parse(response.output_text);
      } catch {
        req.log.warn("OpenAI returned non-JSON order extraction output");
        res.status(422).json({
          error:
            "The order could not be converted into invoice fields. Please try again.",
        });
        return;
      }

      const parsed = ImportOrderFromPdfResponse.safeParse(modelOutput);
      if (!parsed.success) {
        req.log.warn(
          { errors: parsed.error.message },
          "OpenAI returned invalid order extraction data",
        );
        res.status(422).json({
          error:
            "The extracted order data was incomplete. Please try again or enter it manually.",
        });
        return;
      }

      try {
        res.json(normalizeOrderExtraction(parsed.data));
      } catch (normalizationError) {
        req.log.info(
          { err: normalizationError },
          "No invoice line items found in order PDF",
        );
        res.status(422).json({
          error:
            "No invoice line items were found in this PDF. Please try another file or enter the items manually.",
        });
      }
    } catch (error) {
      req.log.error({ err: error }, "Order PDF extraction failed");
      res.status(502).json({
        error: "The PDF could not be analyzed right now. Please try again.",
      });
    } finally {
      activeOrderImports = Math.max(0, activeOrderImports - 1);
    }
  });
});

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

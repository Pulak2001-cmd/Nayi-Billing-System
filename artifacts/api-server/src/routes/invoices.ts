import { Router, type IRouter } from "express";
import { and, eq, desc, inArray, sql } from "drizzle-orm";
import multer from "multer";
import { randomUUID } from "node:crypto";
import { open, readFile, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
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
import {
  ensureDefaultCompanies,
  findCompany,
  normalizeCompany,
  listCompanyRows,
} from "../lib/company-data";
import { canAccessCompany, type AuthUser } from "../lib/auth";

const router: IRouter = Router();
const MAX_ORDER_PDF_SIZE = 10 * 1024 * 1024;
const MAX_BATCH_ORDER_PDFS = 50;
const MAX_BATCH_ORDER_PDF_BYTES = 200 * 1024 * 1024;
const MAX_BATCH_MULTIPART_BYTES = MAX_BATCH_ORDER_PDF_BYTES + 1024 * 1024;
const MAX_CONCURRENT_BATCH_UPLOADS = 2;
const ORDER_IMPORT_WINDOW_MS = 10 * 60 * 1000;
const ORDER_IMPORT_LIMIT = 100;
const ORDER_IMPORT_MAX_CONCURRENCY = 6;
const orderImportAttempts = new Map<string, number[]>();
let activeOrderImports = 0;
let activeBatchUploads = 0;
const orderImportWaiters: Array<() => void> = [];
const orderPdfUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_ORDER_PDF_SIZE,
    files: 1,
    fields: 1,
    parts: 2,
  },
});
const orderPdfsUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, callback) => callback(null, tmpdir()),
    filename: (_req, _file, callback) =>
      callback(null, `nayi-haveli-order-${randomUUID()}.pdf`),
  }),
  limits: {
    fileSize: MAX_ORDER_PDF_SIZE,
    files: MAX_BATCH_ORDER_PDFS,
    fields: 1,
    parts: MAX_BATCH_ORDER_PDFS + 1,
  },
});

async function withOrderImportSlot<T>(work: () => Promise<T>): Promise<T> {
  if (activeOrderImports >= ORDER_IMPORT_MAX_CONCURRENCY) {
    await new Promise<void>((resolve) => orderImportWaiters.push(resolve));
  } else {
    activeOrderImports += 1;
  }

  try {
    return await work();
  } finally {
    const nextWaiter = orderImportWaiters.shift();
    if (nextWaiter) {
      nextWaiter();
    } else {
      activeOrderImports = Math.max(0, activeOrderImports - 1);
    }
  }
}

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

function consumeOrderImportAttempts(
  clientKey: string,
  count: number,
): boolean {
  const now = Date.now();
  const recentAttempts = (orderImportAttempts.get(clientKey) ?? []).filter(
    (timestamp) => now - timestamp < ORDER_IMPORT_WINDOW_MS,
  );

  if (recentAttempts.length + count > ORDER_IMPORT_LIMIT) {
    orderImportAttempts.set(clientKey, recentAttempts);
    return false;
  }

  recentAttempts.push(...Array.from({ length: count }, () => now));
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

function consumeOrderImportAttempt(clientKey: string): boolean {
  return consumeOrderImportAttempts(clientKey, 1);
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

class OrderPdfExtractionError extends Error {
  constructor(
    message: string,
    readonly statusCode: 422 | 502 = 422,
  ) {
    super(message);
  }
}

class DuplicateInvoiceNumberError extends Error {}

async function extractOrderFromPdf(file: {
  originalname: string;
  buffer: Buffer;
}): Promise<ReturnType<typeof normalizeOrderExtraction>> {
  let response;
  try {
    response = await openai.responses.create({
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
  } catch {
    throw new OrderPdfExtractionError(
      "The PDF could not be analyzed right now. Please try again.",
      502,
    );
  }

  if (!response.output_text?.trim()) {
    throw new OrderPdfExtractionError(
      "No readable order data was found in this PDF. Please try a clearer copy or enter the invoice manually.",
    );
  }

  let modelOutput: unknown;
  try {
    modelOutput = JSON.parse(response.output_text);
  } catch {
    throw new OrderPdfExtractionError(
      "The order could not be converted into invoice fields. Please try again.",
    );
  }

  const parsed = ImportOrderFromPdfResponse.safeParse(modelOutput);
  if (!parsed.success) {
    throw new OrderPdfExtractionError(
      "The extracted order data was incomplete. Please try again or enter it manually.",
    );
  }

  try {
    return normalizeOrderExtraction(parsed.data);
  } catch {
    throw new OrderPdfExtractionError(
      "No invoice line items were found in this PDF. Please try another file or enter the items manually.",
    );
  }
}

function hasValidOrderPdfMetadata(file: Express.Multer.File): boolean {
  return (
    file.mimetype === "application/pdf" &&
    file.originalname.toLowerCase().endsWith(".pdf")
  );
}

function isValidOrderPdf(file: Express.Multer.File): boolean {
  return (
    hasValidOrderPdfMetadata(file) &&
    file.buffer.subarray(0, 5).toString("utf8") === "%PDF-"
  );
}

async function hasValidBatchOrderPdfSignature(
  file: Express.Multer.File,
): Promise<boolean> {
  if (!hasValidOrderPdfMetadata(file) || !file.path) return false;

  const handle = await open(file.path, "r");
  try {
    const signature = Buffer.alloc(5);
    const { bytesRead } = await handle.read(signature, 0, 5, 0);
    return bytesRead === 5 && signature.toString("utf8") === "%PDF-";
  } finally {
    await handle.close();
  }
}

async function cleanupBatchOrderPdfs(
  files: Express.Multer.File[],
): Promise<void> {
  await Promise.allSettled(
    files
      .filter((file) => Boolean(file.path))
      .map((file) => unlink(file.path)),
  );
}

function uploadErrorMessage(
  uploadError: unknown,
  isBatch = false,
): string {
  if (
    uploadError instanceof multer.MulterError &&
    uploadError.code === "LIMIT_FILE_SIZE"
  ) {
    return "Each PDF must be smaller than 10 MB.";
  }
  if (
    isBatch &&
    uploadError instanceof multer.MulterError &&
    (uploadError.code === "LIMIT_FILE_COUNT" ||
      uploadError.code === "LIMIT_UNEXPECTED_FILE")
  ) {
    return `You can upload up to ${MAX_BATCH_ORDER_PDFS} PDFs at a time.`;
  }
  return "The PDF upload could not be processed.";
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

function roundDecimal(value: number, decimalPlaces: number): number {
  const factor = 10 ** decimalPlaces;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function canonicalizeInvoiceItems(
  items: Array<{
    description: string;
    hsnSac?: string | null;
    quantity: number;
    unit: string;
    rate: number;
  }>,
) {
  return items.map((item) => ({
    ...item,
    quantity: roundDecimal(item.quantity, 3),
    rate: roundDecimal(item.rate, 2),
  }));
}

type GstOption = "none" | "split_18" | "flat_18" | "igst_18";

function calculateInvoiceTotal(
  items: Array<{ quantity: number; rate: number }>,
  gstOption: GstOption,
): number {
  const subtotal = roundDecimal(
    items.reduce((sum, item) => sum + item.quantity * item.rate, 0),
    2,
  );
  const tax = gstOption === "none" ? 0 : roundDecimal(subtotal * 0.18, 2);
  return roundDecimal(subtotal + tax, 2);
}

function isUniqueViolation(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 5; depth += 1) {
    if (typeof current !== "object" || current === null) {
      return false;
    }
    if ("code" in current && current.code === "23505") {
      return true;
    }
    current = "cause" in current ? current.cause : null;
  }
  return false;
}

// Normalize a raw DB invoice row + items into API shape
function normalizeInvoice(inv: any): any {
  return {
    ...inv,
    organization: inv.organization ?? "naye_haveli",
    gstOption: inv.gstOption ?? "none",
    company: inv.company ? normalizeCompany(inv.company) : null,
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
async function getInvoiceWithItems(id: number, user?: AuthUser) {
  await ensureDefaultCompanies();
  const invoice = await db.query.invoicesTable.findFirst({
    where: eq(invoicesTable.id, id),
    with: { items: true, company: true },
  });
  if (invoice && user && !(await canAccessCompany(user, invoice.organization))) {
    return null;
  }
  return invoice ? normalizeInvoice(invoice) : null;
}

// POST /invoices/import-order — must be before /invoices/:id
router.post("/invoices/import-order", (req, res): void => {
  orderPdfUpload.single("file")(req, res, async (uploadError) => {
    if (uploadError) {
      const message = uploadErrorMessage(uploadError);
      req.log.warn({ err: uploadError }, "Order PDF upload failed");
      res.status(400).json({ error: message });
      return;
    }

    const file = req.file;
    if (!file) {
      res.status(400).json({ error: "Please select a PDF file to upload." });
      return;
    }

    if (!isValidOrderPdf(file)) {
      res.status(400).json({ error: "Only valid PDF files are supported." });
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

    try {
      res.json(
        await withOrderImportSlot(() => extractOrderFromPdf(file)),
      );
    } catch (error) {
      req.log.error({ err: error }, "Order PDF extraction failed");
      if (error instanceof OrderPdfExtractionError) {
        res.status(error.statusCode).json({ error: error.message });
      } else {
        res.status(502).json({
          error: "The PDF could not be analyzed right now. Please try again.",
        });
      }
    }
  });
});

// POST /invoices/import-orders — batch order import, one independent draft per PDF
router.post("/invoices/import-orders", (req, res): void => {
  const contentLength = Number(req.headers["content-length"] ?? 0);
  if (
    Number.isFinite(contentLength) &&
    contentLength > MAX_BATCH_MULTIPART_BYTES
  ) {
    res.status(413).json({
      error: "The combined PDF upload must be 200 MB or smaller.",
    });
    return;
  }

  if (activeBatchUploads >= MAX_CONCURRENT_BATCH_UPLOADS) {
    res.status(429).json({
      error:
        "Two PDF batches are already being processed. Please try again shortly.",
    });
    return;
  }

  activeBatchUploads += 1;
  orderPdfsUpload.array("files", MAX_BATCH_ORDER_PDFS)(
    req,
    res,
    async (uploadError) => {
      const files = (req.files ?? []) as Express.Multer.File[];
      try {
        if (uploadError) {
          const message = uploadErrorMessage(uploadError, true);
          req.log.warn({ err: uploadError }, "Batch order PDF upload failed");
          res.status(400).json({ error: message });
          return;
        }

        if (files.length === 0) {
          res.status(400).json({ error: "Please select at least one PDF file." });
          return;
        }

        const combinedSize = files.reduce((total, file) => total + file.size, 0);
        if (combinedSize > MAX_BATCH_ORDER_PDF_BYTES) {
          res.status(413).json({
            error: "The combined PDF upload must be 200 MB or smaller.",
          });
          return;
        }

        const candidateFiles = files.filter(hasValidOrderPdfMetadata);
        const clientKey = req.ip || req.socket.remoteAddress || "unknown";
        if (
          candidateFiles.length > 0 &&
          !consumeOrderImportAttempts(clientKey, candidateFiles.length)
        ) {
          res.status(429).json({
            error:
              "Too many PDF imports were requested. Please wait a few minutes and try again.",
          });
          return;
        }

        const results = new Array(files.length);
        let nextFileIndex = 0;
        const processNextFile = async () => {
          while (true) {
            const index = nextFileIndex++;
            if (index >= files.length) return;

            const file = files[index];
            let hasValidSignature = false;
            try {
              hasValidSignature = await hasValidBatchOrderPdfSignature(file);
            } catch (error) {
              req.log.warn(
                { err: error, fileName: file.originalname },
                "Batch order PDF validation failed",
              );
            }

            if (!hasValidSignature) {
              results[index] = {
                fileName: file.originalname,
                data: null,
                error: "Only valid PDF files are supported.",
              };
              continue;
            }

            results[index] = await withOrderImportSlot(async () => {
              try {
                return {
                  fileName: file.originalname,
                  data: await extractOrderFromPdf({
                    originalname: file.originalname,
                    buffer: await readFile(file.path),
                  }),
                  error: null,
                };
              } catch (error) {
                req.log.warn(
                  { err: error, fileName: file.originalname },
                  "Batch order PDF extraction failed",
                );
                return {
                  fileName: file.originalname,
                  data: null,
                  error:
                    error instanceof OrderPdfExtractionError
                      ? error.message
                      : "The PDF could not be analyzed right now. Please try again.",
                };
              }
            });
          }
        };

        await Promise.all(
          Array.from(
            { length: Math.min(ORDER_IMPORT_MAX_CONCURRENCY, files.length) },
            () => processNextFile(),
          ),
        );

        res.json({ results });
      } finally {
        activeBatchUploads = Math.max(0, activeBatchUploads - 1);
        await cleanupBatchOrderPdfs(files);
      }
    },
  );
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
  const user = res.locals.authUser as AuthUser;
  const organizationQuery = Array.isArray(req.query.organization)
    ? req.query.organization[0]
    : req.query.organization;
  const organization =
    typeof organizationQuery === "string" && organizationQuery.trim()
      ? organizationQuery.trim()
      : "naye_haveli";
  const company = await findCompany(organization);
  if (!company) {
    res.status(400).json({ error: "Invalid invoice organization" });
    return;
  }
  if (!(await canAccessCompany(user, organization))) {
    res.status(403).json({ error: "You do not have access to this company." });
    return;
  }

  const fy = currentFinancialYear();
  const isNayeHaveli = organization === "naye_haveli";
  const prefix = isNayeHaveli
    ? `NH/${fy}/`
    : `${company.invoicePrefix} / ${fy} / `;

  const rows = await db
    .select({ invoiceNumber: invoicesTable.invoiceNumber })
    .from(invoicesTable)
    .where(eq(invoicesTable.organization, organization));

  const numbers = rows
    .map((r) => {
      if (!r.invoiceNumber.startsWith(prefix)) return null;
      const suffix = r.invoiceNumber.slice(prefix.length);
      const n = parseInt(suffix, 10);
      return isNaN(n) ? null : n;
    })
    .filter((n): n is number => n !== null);

  const START = isNayeHaveli ? 400 : 1;
  const next = numbers.length > 0 ? Math.max(...numbers) + 1 : START;
  const invoiceNumber = `${prefix}${String(next).padStart(
    isNayeHaveli ? 4 : 3,
    "0",
  )}`;

  res.json({ invoiceNumber });
});

// GET /invoices
router.get("/invoices", async (req, res): Promise<void> => {
  const user = res.locals.authUser as AuthUser;
  await ensureDefaultCompanies();
  const invoices = await db.query.invoicesTable.findMany({
    where:
      user.role === "admin"
        ? undefined
        : inArray(invoicesTable.organization, user.companyKeys),
    orderBy: [desc(invoicesTable.createdAt)],
    with: { items: true, company: true },
  });
  res.json(invoices.map(normalizeInvoice));
});

// GET /invoices/stats — must be before /invoices/:id
router.get("/invoices/directory", async (req, res): Promise<void> => {
  const user = res.locals.authUser as AuthUser;
  const organization = typeof req.query.organization === "string" ? req.query.organization : "";
  if (!organization) { res.status(400).json({ error: "Company is required" }); return; }
  if (!(await canAccessCompany(user, organization))) {
    res.status(403).json({ error: "Company access denied" }); return;
  }
  const history = await db.query.invoicesTable.findMany({
    where: eq(invoicesTable.organization, organization),
    orderBy: [desc(invoicesTable.createdAt), desc(invoicesTable.id)],
    with: { items: true },
  });
  const customers = new Map<string, { name: string; address: string; state: string; pin: string }>();
  const items = new Map<string, { description: string; hsnSac: string; unit: string; rate: number }>();
  for (const invoice of history) {
    for (const kind of ["buyer", "consignee"] as const) {
      const name = invoice[`${kind}Name`]?.trim();
      if (name && !customers.has(name.toLocaleLowerCase())) {
        customers.set(name.toLocaleLowerCase(), {
          name, address: invoice[`${kind}Address`] ?? "",
          state: invoice[`${kind}State`] ?? "", pin: invoice[`${kind}Pin`] ?? "",
        });
      }
    }
    for (const item of invoice.items) {
      const description = item.description.trim();
      const key = description.toLocaleLowerCase();
      if (description && !items.has(key)) {
        items.set(key, { description, hsnSac: item.hsnSac ?? "", unit: item.unit, rate: Number(item.rate) });
      }
    }
  }
  res.json({ customers: [...customers.values()], items: [...items.values()] });
});

router.get("/invoices/stats", async (req, res): Promise<void> => {
  const user = res.locals.authUser as AuthUser;
  await ensureDefaultCompanies();
  const organization = typeof req.query.organization === "string" ? req.query.organization : "";
  if (organization && !(await canAccessCompany(user, organization))) {
    res.status(403).json({ error: "Company access denied" }); return;
  }
  // created_at is a timestamp without time zone stored in UTC; compare using IST month boundaries.
  const monthFilter = sql`${invoicesTable.createdAt} >= (date_trunc('month', now() AT TIME ZONE 'Asia/Kolkata') - interval '5 hours 30 minutes')`;
  const companyAccessFilter = organization
    ? eq(invoicesTable.organization, organization)
    : user.role === "admin" ? undefined : inArray(invoicesTable.organization, user.companyKeys);
  const workspaceAccessFilter = user.role === "admin"
    ? undefined : inArray(invoicesTable.organization, user.companyKeys);

  const [totals] = await db
    .select({
      totalInvoices: sql<number>`count(*)::int`,
      totalRevenue: sql<number>`coalesce(sum(${invoicesTable.totalAmount}), 0)::float`,
      uniqueCustomers: sql<number>`count(distinct nullif(lower(trim(${invoicesTable.buyerName})), ''))::int`,
    })
    .from(invoicesTable)
    .where(companyAccessFilter);

  const [monthTotals] = await db
    .select({
      thisMonthInvoices: sql<number>`count(*)::int`,
      thisMonthRevenue: sql<number>`coalesce(sum(${invoicesTable.totalAmount}), 0)::float`,
    })
    .from(invoicesTable)
    .where(
      companyAccessFilter
        ? and(companyAccessFilter, monthFilter)
        : monthFilter,
    );

  const recentInvoicesRaw = await db.query.invoicesTable.findMany({
    where: companyAccessFilter,
    orderBy: [desc(invoicesTable.createdAt)],
    limit: 5,
    with: { items: true, company: true },
  });

  const currentMonthIst = sql`date_trunc('month', now() AT TIME ZONE 'Asia/Kolkata')`;
  const currentMonthStart = sql`(${currentMonthIst} - interval '5 hours 30 minutes')`;
  const previousMonthFilter = and(
    sql`${invoicesTable.createdAt} >= (${currentMonthIst} - interval '1 month' - interval '5 hours 30 minutes')`,
    sql`${invoicesTable.createdAt} < ${currentMonthStart}`,
  );
  const monthKey = sql<string>`to_char(${invoicesTable.createdAt} + interval '5 hours 30 minutes', 'YYYY-MM')`;
  const customerKey = sql<string>`lower(trim(${invoicesTable.buyerName}))`;
  const sixMonthFilter = sql`${invoicesTable.createdAt} >= (${currentMonthIst} - interval '5 months' - interval '5 hours 30 minutes')`;
  const [previousRows, monthRows, companyRows, customerRows, allCompanies] = await Promise.all([
    db.select({
      invoiceCount: sql<number>`count(*)::int`,
      billedAmount: sql<number>`coalesce(sum(${invoicesTable.totalAmount}), 0)::float`,
    }).from(invoicesTable).where(and(companyAccessFilter, previousMonthFilter)),
    db.select({
      month: monthKey,
      invoiceCount: sql<number>`count(*)::int`,
      billedAmount: sql<number>`coalesce(sum(${invoicesTable.totalAmount}), 0)::float`,
    }).from(invoicesTable).where(and(companyAccessFilter, sixMonthFilter)).groupBy(monthKey),
    db.select({
      key: invoicesTable.organization,
      invoiceCount: sql<number>`count(*)::int`,
      billedAmount: sql<number>`coalesce(sum(${invoicesTable.totalAmount}), 0)::float`,
    }).from(invoicesTable).where(workspaceAccessFilter).groupBy(invoicesTable.organization),
    db.select({
      name: sql<string>`min(trim(${invoicesTable.buyerName}))`,
      invoiceCount: sql<number>`count(*)::int`,
      billedAmount: sql<number>`coalesce(sum(${invoicesTable.totalAmount}), 0)::float`,
    }).from(invoicesTable)
      .where(and(companyAccessFilter, sql`nullif(trim(${invoicesTable.buyerName}), '') is not null`))
      .groupBy(customerKey)
      .orderBy(sql`sum(${invoicesTable.totalAmount}) desc`, customerKey).limit(5),
    listCompanyRows(),
  ]);
  const istNow = new Date(Date.now() + 330 * 60_000);
  const monthlyBilling = Array.from({ length: 6 }, (_, index) => {
    const month = new Date(Date.UTC(istNow.getUTCFullYear(), istNow.getUTCMonth() - 5 + index, 1))
      .toISOString().slice(0, 7);
    return monthRows.find(row => row.month === month) ?? { month, invoiceCount: 0, billedAmount: 0 };
  });
  const companySummaries = allCompanies
    .filter(company => user.role === "admin" || user.companyKeys.includes(company.key))
    .map(company => {
      const row = companyRows.find(row => row.key === company.key);
      return { key: company.key, name: company.name, invoiceCount: row?.invoiceCount ?? 0, billedAmount: row?.billedAmount ?? 0 };
    });

  res.json({
    totalInvoices: totals.totalInvoices ?? 0,
    totalRevenue: totals.totalRevenue ?? 0,
    thisMonthInvoices: monthTotals.thisMonthInvoices ?? 0,
    thisMonthRevenue: monthTotals.thisMonthRevenue ?? 0,
    recentInvoices: recentInvoicesRaw.map(normalizeInvoice),
    uniqueCustomers: totals.uniqueCustomers ?? 0,
    averageInvoiceValue: totals.totalInvoices ? Math.round((totals.totalRevenue / totals.totalInvoices) * 100) / 100 : 0,
    previousMonthInvoices: previousRows[0]?.invoiceCount ?? 0,
    previousMonthRevenue: previousRows[0]?.billedAmount ?? 0,
    monthlyBilling,
    companySummaries,
    topCustomers: customerRows,
  });
});

// GET /invoices/:id
router.get("/invoices/:id", async (req, res): Promise<void> => {
  const user = res.locals.authUser as AuthUser;
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const invoice = await getInvoiceWithItems(id, user);
  if (!invoice) { res.status(404).json({ error: "Invoice not found" }); return; }
  res.json(invoice);
});

// POST /invoices
router.post("/invoices", async (req, res): Promise<void> => {
  const user = res.locals.authUser as AuthUser;
  const parsed = CreateInvoiceBody.safeParse(req.body);
  if (!parsed.success) {
    req.log.warn({ errors: parsed.error.message }, "Invalid invoice body");
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { items, ...invoiceData } = parsed.data;
  const company = await findCompany(invoiceData.organization);
  if (!company) {
    res.status(400).json({ error: "Please select a valid company." });
    return;
  }
  if (!(await canAccessCompany(user, invoiceData.organization))) {
    res.status(403).json({ error: "You do not have access to this company." });
    return;
  }
  const canonicalItems = canonicalizeInvoiceItems(items);
  const total = calculateInvoiceTotal(
    canonicalItems,
    invoiceData.gstOption as GstOption,
  );
  const amountInWords = numberToWords(total);

  try {
    const newInvoiceId = await db.transaction(async (tx) => {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext('nayi-haveli-invoice-create'))`,
      );

      const duplicate = await tx.query.invoicesTable.findFirst({
        where: eq(invoicesTable.invoiceNumber, invoiceData.invoiceNumber),
      });
      if (duplicate) {
        const duplicateItems = await tx
          .select()
          .from(invoiceItemsTable)
          .where(eq(invoiceItemsTable.invoiceId, duplicate.id))
          .orderBy(invoiceItemsTable.id);
        const nullableFieldsMatch =
          duplicate.organization === invoiceData.organization &&
          (duplicate.consigneeName ?? null) ===
            (invoiceData.consigneeName ?? null) &&
          (duplicate.consigneeAddress ?? null) ===
            (invoiceData.consigneeAddress ?? null) &&
          (duplicate.consigneeState ?? null) ===
            (invoiceData.consigneeState ?? null) &&
          (duplicate.consigneePin ?? null) ===
            (invoiceData.consigneePin ?? null) &&
          (duplicate.buyerName ?? null) === (invoiceData.buyerName ?? null) &&
          (duplicate.buyerAddress ?? null) ===
            (invoiceData.buyerAddress ?? null) &&
          (duplicate.buyerState ?? null) === (invoiceData.buyerState ?? null) &&
          (duplicate.buyerPin ?? null) === (invoiceData.buyerPin ?? null) &&
          (duplicate.buyerOrderNo ?? null) ===
            (invoiceData.buyerOrderNo ?? null) &&
          (duplicate.buyerOrderDate ?? null) ===
            (invoiceData.buyerOrderDate ?? null) &&
          (duplicate.purpose ?? null) === (invoiceData.purpose ?? null) &&
          (duplicate.termsOfDelivery ?? null) ===
            (invoiceData.termsOfDelivery ?? null) &&
          (duplicate.modeOfPayment ?? null) ===
            (invoiceData.modeOfPayment ?? null) &&
          (duplicate.gstOption ?? "none") === invoiceData.gstOption;
        const itemsMatch =
          duplicateItems.length === canonicalItems.length &&
          duplicateItems.every((existingItem, index) => {
            const requestedItem = canonicalItems[index];
            return (
              requestedItem !== undefined &&
              existingItem.description === requestedItem.description &&
              (existingItem.hsnSac ?? null) ===
                (requestedItem.hsnSac ?? null) &&
              Number(existingItem.quantity) === requestedItem.quantity &&
              existingItem.unit === requestedItem.unit &&
              Number(existingItem.rate) === requestedItem.rate
            );
          });

        if (
          duplicate.dated === invoiceData.dated &&
          nullableFieldsMatch &&
          itemsMatch
        ) {
          return { invoiceId: duplicate.id, wasReplay: true };
        }

        throw new DuplicateInvoiceNumberError();
      }

      const [newInvoice] = await tx
        .insert(invoicesTable)
        .values({ ...invoiceData, totalAmount: String(total), amountInWords })
        .returning();

      if (canonicalItems.length > 0) {
        await tx.insert(invoiceItemsTable).values(
          canonicalItems.map((item) => ({
            invoiceId: newInvoice.id,
            description: item.description,
            hsnSac: item.hsnSac ?? null,
            quantity: String(item.quantity),
            unit: item.unit,
            rate: String(item.rate),
            amount: String(roundDecimal(item.quantity * item.rate, 2)),
          })),
        );
      }

      return { invoiceId: newInvoice.id, wasReplay: false };
    });

    if (newInvoiceId.wasReplay) {
      req.log.info(
        { invoiceId: newInvoiceId.invoiceId },
        "Returning existing invoice for repeated create request",
      );
    }
    const created = await getInvoiceWithItems(newInvoiceId.invoiceId, user);
    res.status(201).json(created);
  } catch (error) {
    if (error instanceof DuplicateInvoiceNumberError || isUniqueViolation(error)) {
      res.status(409).json({
        error:
          "This invoice number was already used. Refresh the number and try again.",
      });
      return;
    }
    throw error;
  }
});

// PATCH /invoices/:id
router.patch("/invoices/:id", async (req, res): Promise<void> => {
  const user = res.locals.authUser as AuthUser;
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(rawId, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const bodyParsed = UpdateInvoiceBody.safeParse(req.body);
  if (!bodyParsed.success) {
    res.status(400).json({ error: bodyParsed.error.message });
    return;
  }

  const existing = await db.query.invoicesTable.findFirst({ where: eq(invoicesTable.id, id) });
  if (!existing || !(await canAccessCompany(user, existing.organization))) {
    res.status(404).json({ error: "Invoice not found" });
    return;
  }

  const { items, ...invoiceData } = bodyParsed.data;
  if (
    invoiceData.organization !== undefined &&
    !(await canAccessCompany(user, invoiceData.organization))
  ) {
    res.status(403).json({ error: "You do not have access to this company." });
    return;
  }
  const updatePayload: Partial<typeof invoicesTable.$inferInsert> = { ...invoiceData };
  const canonicalItems =
    items === undefined ? undefined : canonicalizeInvoiceItems(items);

  if (canonicalItems !== undefined || invoiceData.gstOption !== undefined) {
    const totalItems =
      canonicalItems ??
      (await db
        .select({
          quantity: invoiceItemsTable.quantity,
          rate: invoiceItemsTable.rate,
        })
        .from(invoiceItemsTable)
        .where(eq(invoiceItemsTable.invoiceId, id)))
        .map((item) => ({
          quantity: Number(item.quantity),
          rate: Number(item.rate),
        }));
    const gstOption = (invoiceData.gstOption ??
      existing.gstOption ??
      "none") as GstOption;
    const total = calculateInvoiceTotal(totalItems, gstOption);
    updatePayload.totalAmount = String(total);
    updatePayload.amountInWords = numberToWords(total);
  }

  try {
    await db.transaction(async (tx) => {
      if (invoiceData.invoiceNumber !== undefined) {
        await tx.execute(
          sql`select pg_advisory_xact_lock(hashtext('nayi-haveli-invoice-create'))`,
        );
      }

      if (canonicalItems !== undefined) {
        await tx
          .delete(invoiceItemsTable)
          .where(eq(invoiceItemsTable.invoiceId, id));
        if (canonicalItems.length > 0) {
          await tx.insert(invoiceItemsTable).values(
            canonicalItems.map((item) => ({
              invoiceId: id,
              description: item.description,
              hsnSac: item.hsnSac ?? null,
              quantity: String(item.quantity),
              unit: item.unit,
              rate: String(item.rate),
              amount: String(roundDecimal(item.quantity * item.rate, 2)),
            })),
          );
        }
      }

      if (Object.keys(updatePayload).length > 0) {
        await tx
          .update(invoicesTable)
          .set(updatePayload)
          .where(eq(invoicesTable.id, id));
      }
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      res.status(409).json({
        error: "This invoice number is already used by another invoice.",
      });
      return;
    }
    throw error;
  }

  const updated = await getInvoiceWithItems(id, user);
  res.json(updated);
});

// DELETE /invoices/:id
router.delete("/invoices/:id", async (req, res): Promise<void> => {
  const user = res.locals.authUser as AuthUser;
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const existing = await db.query.invoicesTable.findFirst({ where: eq(invoicesTable.id, id) });
  if (!existing || !(await canAccessCompany(user, existing.organization))) {
    res.status(404).json({ error: "Invoice not found" });
    return;
  }

  await db.delete(invoicesTable).where(eq(invoicesTable.id, id));
  res.status(204).send();
});

export default router;

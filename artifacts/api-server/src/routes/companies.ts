import { Router, type IRouter } from "express";
import { CreateCompanyBody } from "@workspace/api-zod";
import { companiesTable, db, userCompanyAccessTable } from "@workspace/db";
import {
  listCompanyRows,
  normalizeCompany,
} from "../lib/company-data";
import { type AuthUser } from "../lib/auth";

const router: IRouter = Router();

function slugify(value: string): string {
  const base = value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 64);
  return base || `company_${Date.now()}`;
}

function isUniqueViolation(error: unknown): boolean {
  return Boolean(
    error &&
      typeof error === "object" &&
      "cause" in error &&
      (error.cause as { code?: string } | null)?.code === "23505",
  );
}

router.get("/companies", async (_req, res) => {
  const user = res.locals.authUser as AuthUser;
  const rows = await listCompanyRows();
  const visibleRows =
    user.role === "admin"
      ? rows
      : rows.filter((company) => user.companyKeys.includes(company.key));
  res.json(visibleRows.map(normalizeCompany));
});

router.post("/companies", async (req, res): Promise<void> => {
  const parsed = CreateCompanyBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Please complete every company field." });
    return;
  }
  const input = parsed.data;
  const logoPath = input.logoPath.trim();
  const signaturePath = input.signaturePath.trim();
  if (
    !/^\/objects\/company-assets\/[a-f0-9-]+$/i.test(logoPath) ||
    !/^\/objects\/company-assets\/[a-f0-9-]+$/i.test(signaturePath)
  ) {
    res.status(400).json({ error: "Please upload a valid logo and signature." });
    return;
  }

  try {
    const creator = res.locals.authUser as AuthUser;
    const created = await db.transaction(async (tx) => {
      const [company] = await tx
        .insert(companiesTable)
        .values({
          key: slugify(input.name),
          name: input.name.trim(),
          address: input.address.trim(),
          gstin: input.gstin.trim().toUpperCase(),
          accountNumber: input.accountNumber.trim(),
          ifscCode: input.ifscCode.trim().toUpperCase(),
          bankName: input.bankName.trim(),
          invoicePrefix: input.invoicePrefix.trim().toUpperCase(),
          logoPath,
          signaturePath,
        })
        .returning();
      if (!company) throw new Error("Company creation did not return a company.");
      if (creator.role !== "admin") {
        await tx.insert(userCompanyAccessTable).values({
          userId: creator.id,
          companyKey: company.key,
        });
      }
      return company;
    });
    res.status(201).json(normalizeCompany(created));
  } catch (error) {
    if (isUniqueViolation(error)) {
      res.status(409).json({
        error: "A company with this name or invoice prefix already exists.",
      });
      return;
    }
    throw error;
  }
});

export default router;
import { canAttachAsset } from "../lib/object-storage";
import { Router, type IRouter } from "express";
import { CreateCompanyBody, UpdateCompanyBody, UpdateCompanyBrandingBody } from "@workspace/api-zod";
import { eq } from "drizzle-orm";
import { companiesTable, db, userCompanyAccessTable } from "@workspace/db";
import {
  listCompanyRows,
  normalizeCompany,
} from "../lib/company-data";
import { canAccessCompany, type AuthUser } from "../lib/auth";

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
    if (!(await canAttachAsset(logoPath, creator.id)) || !(await canAttachAsset(signaturePath, creator.id))) {
      res.status(400).json({error:"Upload your own logo and signature first."}); return;
    }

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
          logoBackground: input.logoBackground ?? "dark",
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

router.patch("/companies/:companyKey", async (req, res): Promise<void> => {
  const user = res.locals.authUser as AuthUser;
  const companyKey = req.params.companyKey;
  if (!(await canAccessCompany(user, companyKey))) {
    res.status(403).json({ error: "You do not have access to this company." });
    return;
  }
  const body = req.body && typeof req.body === "object" && !Array.isArray(req.body)
    ? Object.fromEntries(Object.entries(req.body).map(([key, value]) => [
        key, typeof value === "string" ? value.trim() : value,
      ]))
    : req.body;
  const parsed = UpdateCompanyBody.safeParse(body);
  if (!parsed.success) {
    res.status(400).json({ error: "Please complete every company field and check image uploads." });
    return;
  }
  try {
    const current = await db.query.companiesTable.findFirst({where:eq(companiesTable.key,companyKey)});
    if (!current) { res.sendStatus(404); return; }
    for (const field of ["logoPath", "signaturePath"] as const) {
      const path = parsed.data[field];
      if (path !== undefined && path !== current[field] && (typeof path !== "string" || !(await canAttachAsset(path,user.id)))) {
        res.status(400).json({error:"Upload your own image first."}); return;
      }
    }
    const [company] = await db.update(companiesTable)
      .set({
        ...parsed.data,
        gstin: parsed.data.gstin.toUpperCase(),
        ifscCode: parsed.data.ifscCode.toUpperCase(),
        invoicePrefix: parsed.data.invoicePrefix.toUpperCase(),
      })
      .where(eq(companiesTable.key, companyKey))
      .returning();
    if (!company) {
      res.status(404).json({ error: "Company not found." });
      return;
    }
    res.json(normalizeCompany(company));
  } catch (error) {
    if (isUniqueViolation(error)) {
      res.status(409).json({ error: "A company with this name or invoice prefix already exists." });
      return;
    }
    throw error;
  }
});

router.patch("/companies/:companyKey/branding", async (req, res): Promise<void> => {
  const user = res.locals.authUser as AuthUser;
  const companyKey = req.params.companyKey;
  if (!(await canAccessCompany(user, companyKey))) {
    res.status(403).json({ error: "You do not have access to this company." });
    return;
  }
  const parsed = UpdateCompanyBrandingBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Select a dark or light logo background." });
    return;
  }
  const [company] = await db.update(companiesTable)
    .set({ logoBackground: parsed.data.logoBackground })
    .where(eq(companiesTable.key, companyKey))
    .returning();
  if (!company) {
    res.status(404).json({ error: "Company not found." });
    return;
  }
  res.json(normalizeCompany(company));
});

export default router;
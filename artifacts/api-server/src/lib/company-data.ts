import { db, companiesTable } from "@workspace/db";
import { asc, eq } from "drizzle-orm";

const DEFAULT_COMPANIES: Array<typeof companiesTable.$inferInsert> = [
  {
    key: "naye_haveli",
    name: "Naye Haveli",
    address:
      "50-60/1 Dr. Rejaul Karim M.M.C Market, Berhampore, Murshidabad – 742101",
    state: "West Bengal",
    gstin: "19XXXXXXXXXXXXXXX",
    accountNumber: "3331 0500 6445",
    ifscCode: "ICIC0003331",
    bankName: "ICICI Bank",
    invoicePrefix: "NH",
    businessType: "",
    tagline: "",
    primaryColor: "#1a3a2a",
    accentColor: "#b8860b",
  },
  {
    key: "arindam_mondal",
    name: "Arindam Mondal",
    address:
      "Stall no 1, Shakti Mandir Market Complex, Near Rabindrasadan opposite to Shakti Mandir Math, Berhampore, 742101",
    state: "West Bengal",
    gstin: "19BCPPM0790M1ZU",
    accountNumber: "333105002924",
    ifscCode: "ICIC0003331",
    bankName: "ICICI Bank",
    invoicePrefix: "AM",
    businessType: "Proprietor Firm",
    tagline: "Govt. Contractor · General Order Supplier",
    primaryColor: "#082b5c",
    accentColor: "#ad7c05",
  },
];

export async function ensureDefaultCompanies(): Promise<void> {
  for (const company of DEFAULT_COMPANIES) {
    await db
      .insert(companiesTable)
      .values(company)
      .onConflictDoUpdate({
        target: companiesTable.key,
        set: {
          name: company.name,
          address: company.address,
          state: company.state,
          gstin: company.gstin,
          accountNumber: company.accountNumber,
          ifscCode: company.ifscCode,
          bankName: company.bankName,
          invoicePrefix: company.invoicePrefix,
          businessType: company.businessType,
          tagline: company.tagline,
          primaryColor: company.primaryColor,
          accentColor: company.accentColor,
        },
      });
  }
}

export function companyAssetUrl(path: string | null): string | null {
  return path ? `/api/storage${path}` : null;
}

export function normalizeCompany(company: typeof companiesTable.$inferSelect) {
  return {
    ...company,
    logoBackground: company.logoBackground ?? (company.key === "arindam_mondal" ? "light" : "dark"),
    createdAt:
      company.createdAt instanceof Date
        ? company.createdAt.toISOString()
        : company.createdAt,
    logoUrl: companyAssetUrl(company.logoPath),
    signatureUrl: companyAssetUrl(company.signaturePath),
  };
}

export async function findCompany(key: string) {
  await ensureDefaultCompanies();
  return db.query.companiesTable.findFirst({
    where: eq(companiesTable.key, key),
  });
}

export async function listCompanyRows() {
  await ensureDefaultCompanies();
  return db.query.companiesTable.findMany({
    orderBy: [asc(companiesTable.name)],
  });
}
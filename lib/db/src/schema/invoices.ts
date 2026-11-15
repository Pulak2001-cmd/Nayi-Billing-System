import { pgTable, text, serial, numeric, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const companiesTable = pgTable(
  "companies",
  {
    key: text("key").primaryKey(),
    name: text("name").notNull(),
    address: text("address").notNull(),
    state: text("state").notNull().default("West Bengal"),
    gstin: text("gstin").notNull(),
    accountNumber: text("account_number").notNull(),
    ifscCode: text("ifsc_code").notNull(),
    bankName: text("bank_name").notNull(),
    invoicePrefix: text("invoice_prefix").notNull(),
    logoPath: text("logo_path"),
    logoBackground: text("logo_background", { enum: ["dark", "light"] }),
    signaturePath: text("signature_path"),
    businessType: text("business_type").notNull().default(""),
    tagline: text("tagline").notNull().default(""),
    primaryColor: text("primary_color").notNull().default("#1a3a2a"),
    accentColor: text("accent_color").notNull().default("#b8860b"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("companies_name_unique").on(table.name),
    uniqueIndex("companies_invoice_prefix_unique").on(table.invoicePrefix),
  ],
);

export const invoicesTable = pgTable(
  "invoices",
  {
    id: serial("id").primaryKey(),
    organization: text("organization").notNull().default("naye_haveli"),
    invoiceNumber: text("invoice_number").notNull(),
    dated: text("dated").notNull(),
    consigneeName: text("consignee_name"),
    consigneeAddress: text("consignee_address"),
    consigneeState: text("consignee_state"),
    consigneePin: text("consignee_pin"),
    buyerName: text("buyer_name"),
    buyerAddress: text("buyer_address"),
    buyerState: text("buyer_state"),
    buyerPin: text("buyer_pin"),
    buyerOrderNo: text("buyer_order_no"),
    buyerOrderDate: text("buyer_order_date"),
    purpose: text("purpose"),
    termsOfDelivery: text("terms_of_delivery"),
    modeOfPayment: text("mode_of_payment"),
    gstOption: text("gst_option").notNull().default("none"),
    totalAmount: numeric("total_amount", { precision: 12, scale: 2 }).notNull().default("0"),
    amountInWords: text("amount_in_words").notNull().default(""),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("invoices_invoice_number_unique").on(table.invoiceNumber),
  ],
);

export const invoiceItemsTable = pgTable("invoice_items", {
  id: serial("id").primaryKey(),
  invoiceId: serial("invoice_id").references(() => invoicesTable.id, { onDelete: "cascade" }).notNull(),
  description: text("description").notNull(),
  hsnSac: text("hsn_sac"),
  quantity: numeric("quantity", { precision: 10, scale: 3 }).notNull(),
  unit: text("unit").notNull().default("NOS."),
  rate: numeric("rate", { precision: 12, scale: 2 }).notNull(),
  amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
});

export const companiesRelations = relations(companiesTable, ({ many }) => ({
  invoices: many(invoicesTable),
}));

export const invoicesRelations = relations(invoicesTable, ({ many, one }) => ({
  items: many(invoiceItemsTable),
  company: one(companiesTable, {
    fields: [invoicesTable.organization],
    references: [companiesTable.key],
  }),
}));

export const invoiceItemsRelations = relations(invoiceItemsTable, ({ one }) => ({
  invoice: one(invoicesTable, {
    fields: [invoiceItemsTable.invoiceId],
    references: [invoicesTable.id],
  }),
}));

export const insertInvoiceSchema = createInsertSchema(invoicesTable).omit({ id: true, createdAt: true });
export const insertInvoiceItemSchema = createInsertSchema(invoiceItemsTable).omit({ id: true });
export const insertCompanySchema = createInsertSchema(companiesTable).omit({ createdAt: true });

export type InsertInvoice = z.infer<typeof insertInvoiceSchema>;
export type Invoice = typeof invoicesTable.$inferSelect;
export type InsertInvoiceItem = z.infer<typeof insertInvoiceItemSchema>;
export type InvoiceItem = typeof invoiceItemsTable.$inferSelect;
export type Company = typeof companiesTable.$inferSelect;
export type InsertCompany = z.infer<typeof insertCompanySchema>;

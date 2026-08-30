import { pgTable, text, serial, numeric, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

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

export const invoicesRelations = relations(invoicesTable, ({ many }) => ({
  items: many(invoiceItemsTable),
}));

export const invoiceItemsRelations = relations(invoiceItemsTable, ({ one }) => ({
  invoice: one(invoicesTable, {
    fields: [invoiceItemsTable.invoiceId],
    references: [invoicesTable.id],
  }),
}));

export const insertInvoiceSchema = createInsertSchema(invoicesTable).omit({ id: true, createdAt: true });
export const insertInvoiceItemSchema = createInsertSchema(invoiceItemsTable).omit({ id: true });

export type InsertInvoice = z.infer<typeof insertInvoiceSchema>;
export type Invoice = typeof invoicesTable.$inferSelect;
export type InsertInvoiceItem = z.infer<typeof insertInvoiceItemSchema>;
export type InvoiceItem = typeof invoiceItemsTable.$inferSelect;

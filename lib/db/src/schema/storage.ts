import {
  pgTable,
  uuid,
  integer,
  text,
  timestamp,
  check,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const storageAssetsTable = pgTable(
  "storage_assets",
  {
    id: uuid("id").primaryKey(),
    ownerId: integer("owner_id").notNull(),
    byteSize: integer("byte_size").notNull(),
    contentType: text("content_type").notNull(),
    expiresAt: timestamp("expires_at", {
      withTimezone: true,
    }).notNull(),
    uploadedAt: timestamp("uploaded_at", {
      withTimezone: true,
    }),
  },
  (table) => [
    check(
      "storage_assets_byte_size_check",
      sql`${table.byteSize} BETWEEN 1 AND 5242880`
    ),
    check(
      "storage_assets_content_type_check",
      sql`${table.contentType} IN ('image/png','image/jpeg','image/webp')`
    ),
  ]
);

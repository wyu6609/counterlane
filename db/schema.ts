import {
  sqliteTable,
  text,
  integer,
  uniqueIndex,
  index,
} from "drizzle-orm/sqlite-core";
export const merchants = sqliteTable("merchants", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull().unique(),
  name: text("name").notNull(),
  taxBps: integer("tax_bps").notNull().default(0),
  revision: integer("revision").notNull().default(0),
  lockToken: text("lock_token").notNull().default(""),
});
export const products = sqliteTable(
  "products",
  {
    id: text("id").primaryKey(),
    merchantId: text("merchant_id")
      .notNull()
      .references(() => merchants.id, { onDelete: "cascade" }),
    barcode: text("barcode").notNull(),
    body: text("body").notNull(),
  },
  (t) => [uniqueIndex("products_merchant_barcode").on(t.merchantId, t.barcode)],
);
export const sales = sqliteTable(
  "sales",
  {
    id: text("id").primaryKey(),
    merchantId: text("merchant_id")
      .notNull()
      .references(() => merchants.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("sales_merchant_created").on(t.merchantId, t.createdAt)],
);

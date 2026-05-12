import { integer, jsonb, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";

export const pnicSettings = pgTable("pnic_settings", {
  id: text().primaryKey().default("pnic2026"),
  pond: jsonb().notNull().default({ amb: 33, soc: 33, eco: 34 }),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const pnicJurors = pgTable("pnic_jurors", {
  name: text().primaryKey(),
  sortOrder: integer("sort_order").notNull().default(0),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const pnicVotes = pgTable(
  "pnic_votes",
  {
    jurorName: text("juror_name").notNull().references(() => pnicJurors.name, { onDelete: "cascade", onUpdate: "cascade" }),
    categoryId: text("category_id").notNull(),
    inventionId: integer("invention_id").notNull(),
    amb: integer().notNull().default(0),
    soc: integer().notNull().default(0),
    eco: integer().notNull().default(0),
    oa: text().notNull().default(""),
    os: text().notNull().default(""),
    oe: text().notNull().default(""),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.jurorName, table.categoryId, table.inventionId] }),
  ],
);

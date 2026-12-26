import { desc, sql } from "drizzle-orm";
import {
  pgTable,
  serial,
  smallserial,
  bigserial,
  varchar,
  text,
  boolean,
  smallint,
  integer,
  bigint,
  date,
  timestamp,
  jsonb,
  index,
  unique,
  check,
} from "drizzle-orm/pg-core";

export type EntityType = "shop1" | "shop2" | "family" | "shared";
export type AllocatedEntityType = "shop1" | "shop2" | "family";
export type TransactionType = "income" | "expense" | "transfer";
export type PaymentMethod = "cash" | "bank";
export type TransactionSource = "web" | "shift_close" | "recurring" | "babysitter" | "bot";

export interface ServiceBreakdown {
  nail?: number;
  lash?: number;
  wash?: number;
}

export const appSettings = pgTable("app_settings", {
  key: varchar("key", { length: 100 }).primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const users = pgTable("users", {
  id: smallserial("id").primaryKey(),
  username: varchar("username", { length: 50 }).notNull().unique(),
  displayName: varchar("display_name", { length: 50 }).notNull(),
  passwordHash: text("password_hash").notNull(),
  role: varchar("role", { length: 20 }).$type<"husband" | "wife">().notNull(),
  defaultEntity: varchar("default_entity", { length: 20 })
    .$type<EntityType>()
    .notNull()
    .default("family"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  slug: varchar("slug", { length: 50 }).unique(),
  name: varchar("name", { length: 100 }).notNull(),
  icon: varchar("icon", { length: 50 }).notNull(),
  type: varchar("type", { length: 20 }).$type<"income" | "expense">().notNull(),
  defaultEntity: varchar("default_entity", { length: 20 }).$type<EntityType>().notNull(),
  askShopPicker: boolean("ask_shop_picker").notNull().default(false),
  defaultAmortizeMonths: smallint("default_amortize_months").notNull().default(1),
  sortOrder: smallint("sort_order").notNull().default(0),
  isActive: boolean("is_active").notNull().default(true),
});

export const allocationRules = pgTable(
  "allocation_rules",
  {
    id: serial("id").primaryKey(),
    categoryId: integer("category_id")
      .unique()
      .references(() => categories.id, { onDelete: "cascade" }),
    shop1Pct: smallint("shop1_pct").notNull().default(0),
    shop2Pct: smallint("shop2_pct").notNull().default(0),
    familyPct: smallint("family_pct").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check("chk_pct_sum_100", sql`${t.shop1Pct} + ${t.shop2Pct} + ${t.familyPct} = 100`)]
);

export const transactions = pgTable(
  "transactions",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    userId: smallint("user_id")
      .notNull()
      .references(() => users.id),
    txnDate: date("txn_date", { mode: "string" }).notNull(),
    type: varchar("type", { length: 20 }).$type<TransactionType>().notNull(),
    entity: varchar("entity", { length: 20 }).$type<EntityType>().notNull(),
    categoryId: integer("category_id").references(() => categories.id),
    amount: bigint("amount", { mode: "number" }).notNull(),
    paymentMethod: varchar("payment_method", { length: 20 })
      .$type<PaymentMethod>()
      .notNull()
      .default("cash"),
    amortizeMonths: smallint("amortize_months").notNull().default(1),
    serviceBreakdown: jsonb("service_breakdown").$type<ServiceBreakdown | null>(),
    note: text("note"),
    source: varchar("source", { length: 20 })
      .$type<TransactionSource>()
      .notNull()
      .default("web"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [
    index("idx_txn_date_id_active")
      .on(desc(t.txnDate), desc(t.id))
      .where(sql`${t.deletedAt} IS NULL`),
    index("idx_txn_source_date_active")
      .on(t.source, desc(t.txnDate), desc(t.id))
      .where(sql`${t.deletedAt} IS NULL`),
    index("idx_txn_dup_check")
      .on(t.amount, t.categoryId, desc(t.createdAt))
      .where(sql`${t.deletedAt} IS NULL`),
    index("idx_txn_category_id").on(t.categoryId),
    index("idx_txn_user_id").on(t.userId),
  ]
);

export const transactionAllocations = pgTable(
  "transaction_allocations",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    transactionId: bigint("transaction_id", { mode: "number" })
      .notNull()
      .references(() => transactions.id, { onDelete: "cascade" }),
    targetMonth: date("target_month", { mode: "string" }).notNull(),
    entity: varchar("entity", { length: 20 }).$type<AllocatedEntityType>().notNull(),
    allocatedAmount: bigint("allocated_amount", { mode: "number" }).notNull(),
    pctApplied: smallint("pct_applied").notNull(),
  },
  (t) => [
    unique("uq_alloc_txn_month_entity").on(t.transactionId, t.targetMonth, t.entity),
    index("idx_alloc_month_entity").on(t.targetMonth, t.entity),
    check("chk_first_day_of_month", sql`EXTRACT(DAY FROM ${t.targetMonth}) = 1`),
  ]
);

export const recurringRules = pgTable(
  "recurring_rules",
  {
    id: serial("id").primaryKey(),
    name: varchar("name", { length: 100 }).notNull(),
    type: varchar("type", { length: 20 }).$type<"income" | "expense">().notNull(),
    entity: varchar("entity", { length: 20 }).$type<EntityType>().notNull(),
    categoryId: integer("category_id")
      .notNull()
      .references(() => categories.id),
    amount: bigint("amount", { mode: "number" }).notNull(),
    paymentMethod: varchar("payment_method", { length: 20 })
      .$type<PaymentMethod>()
      .notNull()
      .default("bank"),
    intervalMonths: smallint("interval_months").notNull().default(1),
    amortizeMonths: smallint("amortize_months").notNull().default(1),
    dayOfMonth: smallint("day_of_month").notNull(),
    nextDueDate: date("next_due_date", { mode: "string" }).notNull(),
    isActive: boolean("is_active").notNull().default(true),
  },
  (t) => [
    index("idx_recurring_category_id").on(t.categoryId),
    index("idx_recurring_active_due")
      .on(t.nextDueDate, t.id)
      .where(sql`${t.isActive} = TRUE`),
  ]
);

export const babysitterLogs = pgTable(
  "babysitter_logs",
  {
    id: serial("id").primaryKey(),
    logDate: date("log_date", { mode: "string" }).notNull().unique(),
    baseFee: bigint("base_fee", { mode: "number" }).notNull().default(0),
    mealFee: bigint("meal_fee", { mode: "number" }).notNull().default(0),
    note: varchar("note", { length: 200 }),
    isSettled: boolean("is_settled").notNull().default(false),
    settledTransactionId: bigint("settled_transaction_id", { mode: "number" }).references(
      () => transactions.id,
      { onDelete: "set null" }
    ),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("idx_babysitter_settled_txn_id").on(t.settledTransactionId)]
);

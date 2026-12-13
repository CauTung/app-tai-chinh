import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { categories, transactions, users } from "@/db/schema";
import { formatISOOffsetVN, getTodayVN } from "@/lib/domain/date";

export async function getRecentTodayTransactions(limit = 5) {
  const today = getTodayVN();
  const rows = await db
    .select({
      id: transactions.id,
      txnDate: transactions.txnDate,
      type: transactions.type,
      entity: transactions.entity,
      categoryId: transactions.categoryId,
      categoryName: categories.name,
      categoryIcon: categories.icon,
      amount: transactions.amount,
      paymentMethod: transactions.paymentMethod,
      amortizeMonths: transactions.amortizeMonths,
      note: transactions.note,
      source: transactions.source,
      createdBy: users.displayName,
      createdByRole: users.role,
      createdAt: transactions.createdAt,
    })
    .from(transactions)
    .innerJoin(users, eq(transactions.userId, users.id))
    .leftJoin(categories, eq(transactions.categoryId, categories.id))
    .where(and(eq(transactions.txnDate, today), isNull(transactions.deletedAt)))
    .orderBy(desc(transactions.createdAt), desc(transactions.id))
    .limit(limit);

  return rows.map((r) => ({
    id: r.id,
    txn_date: r.txnDate,
    type: r.type,
    entity: r.entity,
    category_id: r.categoryId,
    category_name: r.categoryName ?? (r.type === "transfer" ? "Chuyển nội bộ" : "Khác"),
    category_icon: r.categoryIcon ?? "arrow-left-right",
    amount: r.amount,
    payment_method: r.paymentMethod,
    amortize_months: r.amortizeMonths,
    note: r.note,
    source: r.source,
    created_by: r.createdBy,
    created_by_role: r.createdByRole,
    created_at: formatISOOffsetVN(r.createdAt),
  }));
}

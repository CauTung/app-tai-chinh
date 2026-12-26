import { and, desc, eq, gte, isNull, lt, lte, or, type SQL } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { categories, transactionAllocations, transactions, users } from "@/db/schema";
import {
  ApiError,
  handleApiError,
  parseDateParam,
  parseMonthParam,
  readJsonBody,
} from "@/lib/api-response";
import { requireSession } from "@/lib/auth";
import {
  formatISOOffsetVN,
  getCurrentMonthVN,
  getMonthDateRange,
  getTodayVN,
  toMonthStart,
} from "@/lib/domain/date";
import { getRecentTodayTransactions } from "@/lib/queries/recent-today";
import {
  assertCategoryMatchesType,
  insertAllocations,
  resolveAndBuildAllocations,
} from "@/lib/services/transactions";

const createTxnSchema = z.object({
  txn_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày phải có định dạng YYYY-MM-DD")
    .optional(),
  type: z.enum(["income", "expense", "transfer"]),
  entity: z.enum(["shop1", "shop2", "family", "shared"]),
  category_id: z.number().int().positive().nullable().optional(),
  amount: z.number().int().positive("Số tiền phải là số nguyên dương"),
  payment_method: z.enum(["cash", "bank"]).default("cash"),
  amortize_months: z.number().int().min(1).max(24).default(1),
  note: z.string().max(500).nullable().optional(),
  force: z.boolean().optional().default(false),
});

export async function GET(request: Request) {
  try {
    await requireSession();
    const { searchParams } = new URL(request.url);
    const month = parseMonthParam(searchParams.get("month"), getCurrentMonthVN());
    const entity = searchParams.get("entity") || "all";
    const allocatedEntity = searchParams.get("allocated_entity");
    const type = searchParams.get("type") || "all";
    const source = searchParams.get("source");
    const hasTxnDate = searchParams.has("txn_date");
    const txnDateParam = searchParams.get("txn_date");
    const limitParam = Number(searchParams.get("limit") || "30");
    const limit = Math.min(Math.max(Number.isFinite(limitParam) ? limitParam : 30, 1), 100);
    const cursorParam = searchParams.get("cursor");

    const buildCursorCondition = (raw: string | null): SQL | null => {
      if (!raw) return null;
      if (raw.includes("|")) {
        const [cDate, cIdStr] = raw.split("|");
        const cId = Number(cIdStr);
        if (/^\d{4}-\d{2}-\d{2}$/.test(cDate) && Number.isInteger(cId) && cId > 0) {
          return (
            or(
              lt(transactions.txnDate, cDate),
              and(eq(transactions.txnDate, cDate), lt(transactions.id, cId))
            ) ?? null
          );
        }
      }
      const cId = Number(raw);
      if (Number.isInteger(cId) && cId > 0) {
        return lt(transactions.id, cId);
      }
      return null;
    };
    const cursorCond = buildCursorCondition(cursorParam);

    // Drill-down by allocated entity on P&L card (reads transaction_allocations)
    if (
      allocatedEntity === "shop1" ||
      allocatedEntity === "shop2" ||
      allocatedEntity === "family"
    ) {
      const targetMonth = toMonthStart(month);
      const conditions: SQL[] = [
        eq(transactionAllocations.targetMonth, targetMonth),
        eq(transactionAllocations.entity, allocatedEntity),
        isNull(transactions.deletedAt),
      ];
      if (type === "income" || type === "expense") {
        conditions.push(eq(transactions.type, type));
      }
      if (cursorCond) {
        conditions.push(cursorCond);
      }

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
          allocatedAmount: transactionAllocations.allocatedAmount,
          pctApplied: transactionAllocations.pctApplied,
          paymentMethod: transactions.paymentMethod,
          amortizeMonths: transactions.amortizeMonths,
          note: transactions.note,
          source: transactions.source,
          createdBy: users.displayName,
          createdAt: transactions.createdAt,
        })
        .from(transactionAllocations)
        .innerJoin(transactions, eq(transactionAllocations.transactionId, transactions.id))
        .innerJoin(users, eq(transactions.userId, users.id))
        .leftJoin(categories, eq(transactions.categoryId, categories.id))
        .where(and(...conditions))
        .orderBy(desc(transactions.txnDate), desc(transactions.id))
        .limit(limit + 1);

      const hasMore = rows.length > limit;
      const items = rows.slice(0, limit).map((r) => ({
        id: r.id,
        txn_date: r.txnDate,
        type: r.type,
        entity: r.entity,
        category_id: r.categoryId,
        category_name: r.categoryName ?? "Khác",
        category_icon: r.categoryIcon ?? "receipt",
        amount: r.amount,
        allocated_amount: r.allocatedAmount,
        pct_applied: r.pctApplied,
        payment_method: r.paymentMethod,
        amortize_months: r.amortizeMonths,
        note: r.note,
        source: r.source,
        created_by: r.createdBy,
        created_at: formatISOOffsetVN(r.createdAt),
      }));

      const lastItem = items[items.length - 1];
      return NextResponse.json({
        items,
        next_cursor: hasMore && lastItem ? `${lastItem.txn_date}|${lastItem.id}` : null,
      });
    }

    // Standard ledger query on transactions
    const { start, end } = getMonthDateRange(month);
    const conditions: SQL[] = [isNull(transactions.deletedAt)];

    if (hasTxnDate) {
      const validDate = parseDateParam(txnDateParam ?? "", "Tham số txn_date");
      conditions.push(eq(transactions.txnDate, validDate));
    } else {
      conditions.push(gte(transactions.txnDate, start), lte(transactions.txnDate, end));
    }

    if (entity === "shop1" || entity === "shop2" || entity === "family" || entity === "shared") {
      conditions.push(eq(transactions.entity, entity));
    }
    if (type === "income" || type === "expense" || type === "transfer") {
      conditions.push(eq(transactions.type, type));
    }
    if (
      source === "web" ||
      source === "shift_close" ||
      source === "recurring" ||
      source === "babysitter" ||
      source === "bot"
    ) {
      conditions.push(eq(transactions.source, source));
    }
    if (cursorCond) {
      conditions.push(cursorCond);
    }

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
        createdAt: transactions.createdAt,
      })
      .from(transactions)
      .innerJoin(users, eq(transactions.userId, users.id))
      .leftJoin(categories, eq(transactions.categoryId, categories.id))
      .where(and(...conditions))
      .orderBy(desc(transactions.txnDate), desc(transactions.id))
      .limit(limit + 1);

    const hasMore = rows.length > limit;
    const items = rows.slice(0, limit).map((r) => ({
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
      created_at: formatISOOffsetVN(r.createdAt),
    }));

    const lastItem = items[items.length - 1];
    return NextResponse.json({
      items,
      next_cursor: hasMore && lastItem ? `${lastItem.txn_date}|${lastItem.id}` : null,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession();
    const body = await readJsonBody(request);
    const parsed = createTxnSchema.parse(body);

    const txnDate = parsed.txn_date
      ? parseDateParam(parsed.txn_date, "Ngày giao dịch")
      : getTodayVN();
    const categoryId = parsed.type === "transfer" ? null : (parsed.category_id ?? null);

    if (parsed.type !== "transfer") {
      if (!categoryId) {
        throw new ApiError(400, "VALIDATION_ERROR", "Vui lòng chọn danh mục");
      }
      await assertCategoryMatchesType(db, categoryId, parsed.type);
    }

    // Soft duplicate guard: 30 minutes window for expenses with same amount & category_id
    if (parsed.type === "expense" && !parsed.force && categoryId) {
      const thirtyMinsAgo = new Date(Date.now() - 30 * 60 * 1000);
      const [dup] = await db
        .select({
          id: transactions.id,
          amount: transactions.amount,
          note: transactions.note,
          createdAt: transactions.createdAt,
          createdBy: users.displayName,
          categoryName: categories.name,
        })
        .from(transactions)
        .innerJoin(users, eq(transactions.userId, users.id))
        .leftJoin(categories, eq(transactions.categoryId, categories.id))
        .where(
          and(
            eq(transactions.type, "expense"),
            eq(transactions.amount, parsed.amount),
            eq(transactions.categoryId, categoryId),
            gte(transactions.createdAt, thirtyMinsAgo),
            isNull(transactions.deletedAt)
          )
        )
        .orderBy(desc(transactions.createdAt))
        .limit(1);

      if (dup) {
        const diffMins = Math.max(
          1,
          Math.round((Date.now() - new Date(dup.createdAt).getTime()) / 60000)
        );
        throw new ApiError(
          409,
          "DUPLICATE_SUSPECTED",
          `${dup.createdBy} vừa nhập khoản tương tự cách đây ${diffMins} phút. Bạn vẫn muốn lưu?`,
          {
            existing_transaction: {
              id: dup.id,
              amount: dup.amount,
              category_name: dup.categoryName ?? "",
              created_by: dup.createdBy,
              created_at: formatISOOffsetVN(dup.createdAt),
              note: dup.note,
            },
          }
        );
      }
    }

    const result = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(transactions)
        .values({
          userId: session.userId,
          txnDate,
          type: parsed.type,
          entity: parsed.entity,
          categoryId,
          amount: parsed.amount,
          paymentMethod: parsed.payment_method,
          amortizeMonths: parsed.type === "transfer" ? 1 : parsed.amortize_months,
          note: parsed.note?.trim() || null,
          source: "web",
        })
        .returning();

      const allocRows = await resolveAndBuildAllocations(tx, {
        txnDate: created.txnDate,
        type: created.type,
        entity: created.entity,
        categoryId: created.categoryId,
        amount: created.amount,
        amortizeMonths: created.amortizeMonths,
      });

      const allocations = await insertAllocations(tx, created.id, allocRows);

      return { created, allocations };
    });

    const recentToday = await getRecentTodayTransactions(5);

    return NextResponse.json(
      {
        transaction: {
          id: result.created.id,
          txn_date: result.created.txnDate,
          type: result.created.type,
          entity: result.created.entity,
          category_id: result.created.categoryId,
          amount: result.created.amount,
          payment_method: result.created.paymentMethod,
          amortize_months: result.created.amortizeMonths,
          note: result.created.note,
          created_by: session.displayName,
        },
        allocations: result.allocations,
        recent_today: recentToday,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}

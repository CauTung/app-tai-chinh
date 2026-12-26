import { eq } from "drizzle-orm";
import { db } from "@/db";
import {
  allocationRules,
  categories,
  transactionAllocations,
  type EntityType,
  type TransactionType,
} from "@/db/schema";
import { ApiError } from "@/lib/api-response";
import { buildAllocations, type AllocationRow } from "@/lib/domain/allocations";

type DbExecutor = Parameters<Parameters<typeof db.transaction>[0]>[0] | typeof db;

export async function assertCategoryMatchesType(
  executor: DbExecutor,
  categoryId: number,
  expectedType: "income" | "expense"
): Promise<void> {
  const [cat] = await executor
    .select({ id: categories.id, type: categories.type, name: categories.name })
    .from(categories)
    .where(eq(categories.id, categoryId))
    .limit(1);

  if (!cat) {
    throw new ApiError(400, "REFERENCE_ERROR", "Danh mục không tồn tại");
  }
  if (cat.type !== expectedType) {
    const expectedLabel = expectedType === "income" ? "Thu" : "Chi";
    throw new ApiError(
      400,
      "CATEGORY_TYPE_MISMATCH",
      `Danh mục "${cat.name}" không thuộc loại ${expectedLabel}`
    );
  }
}

export async function resolveAndBuildAllocations(
  executor: DbExecutor,
  params: {
    txnDate: string;
    type: TransactionType;
    entity: EntityType;
    categoryId: number | null;
    amount: number;
    amortizeMonths: number;
  }
): Promise<AllocationRow[]> {
  if (params.type === "transfer") {
    return [];
  }

  let rule: { shop1Pct: number; shop2Pct: number; familyPct: number } | null = null;
  if (params.entity === "shared") {
    if (!params.categoryId) {
      throw new ApiError(400, "VALIDATION_ERROR", "Giao dịch chia chung (shared) phải chọn danh mục");
    }
    const [foundRule] = await executor
      .select()
      .from(allocationRules)
      .where(eq(allocationRules.categoryId, params.categoryId))
      .limit(1);

    if (!foundRule) {
      throw new ApiError(
        400,
        "ALLOCATION_RULE_MISSING",
        "Danh mục này chưa có quy tắc chia tỷ lệ %"
      );
    }
    rule = {
      shop1Pct: foundRule.shop1Pct,
      shop2Pct: foundRule.shop2Pct,
      familyPct: foundRule.familyPct,
    };
  }

  return buildAllocations(
    {
      txnDate: params.txnDate,
      type: params.type,
      entity: params.entity,
      amount: params.amount,
      amortizeMonths: params.amortizeMonths,
    },
    rule
  );
}

export async function insertAllocations(
  executor: DbExecutor,
  transactionId: number,
  rows: AllocationRow[]
) {
  if (rows.length === 0) return [];
  const inserted = await executor
    .insert(transactionAllocations)
    .values(
      rows.map((r) => ({
        transactionId,
        targetMonth: r.targetMonth,
        entity: r.entity,
        allocatedAmount: r.allocatedAmount,
        pctApplied: r.pctApplied,
      }))
    )
    .returning();

  return inserted.map((a) => ({
    target_month: a.targetMonth,
    entity: a.entity,
    allocated_amount: a.allocatedAmount,
    pct_applied: a.pctApplied,
  }));
}

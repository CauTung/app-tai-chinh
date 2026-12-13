import { addMonthsFirstDay, parseDateYMD } from "./date";
import type { AllocatedEntityType, EntityType, TransactionType } from "@/db/schema";

export interface AllocationRuleInput {
  shop1Pct: number;
  shop2Pct: number;
  familyPct: number;
}

export interface BuildAllocationInput {
  txnDate: string; // YYYY-MM-DD
  type: TransactionType;
  entity: EntityType;
  amount: number;
  amortizeMonths: number;
}

export interface AllocationRow {
  targetMonth: string; // YYYY-MM-01
  entity: AllocatedEntityType;
  allocatedAmount: number;
  pctApplied: number;
}

/**
 * Pure Ledger -> Allocation Projection engine with Zero-Drift Rounding.
 * Guarantee: For income/expense, sum(allocatedAmount) === input.amount.
 * For transfer, returns [].
 */
export function buildAllocations(
  input: BuildAllocationInput,
  rule?: AllocationRuleInput | null
): AllocationRow[] {
  if (input.type === "transfer") {
    return [];
  }

  if (!Number.isInteger(input.amount) || input.amount <= 0) {
    throw new Error("Transaction amount must be a positive integer");
  }
  if (!Number.isInteger(input.amortizeMonths) || input.amortizeMonths < 1 || input.amortizeMonths > 24) {
    throw new Error("amortizeMonths must be an integer between 1 and 24");
  }

  const { year, month } = parseDateYMD(input.txnDate);

  // Step 1: Split across entities
  const entitySlices: Array<{ entity: AllocatedEntityType; amount: number; pct: number }> = [];

  if (input.entity === "shared") {
    if (!rule) {
      throw new Error("Allocation rule is required when entity is 'shared'");
    }
    const pctSum = rule.shop1Pct + rule.shop2Pct + rule.familyPct;
    if (pctSum !== 100) {
      throw new Error(`Allocation rule percentages must sum to 100 (got ${pctSum})`);
    }

    const candidates: Array<{ entity: AllocatedEntityType; pct: number }> = (
      [
        { entity: "shop1", pct: rule.shop1Pct },
        { entity: "shop2", pct: rule.shop2Pct },
        { entity: "family", pct: rule.familyPct },
      ] satisfies Array<{ entity: AllocatedEntityType; pct: number }>
    ).filter((c) => c.pct > 0);

    let runningSum = 0;
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      const isLast = i === candidates.length - 1;
      const sliceAmount = isLast
        ? input.amount - runningSum
        : Math.floor((input.amount * c.pct) / 100);
      runningSum += sliceAmount;
      if (sliceAmount > 0) {
        entitySlices.push({
          entity: c.entity,
          amount: sliceAmount,
          pct: c.pct,
        });
      }
    }
  } else {
    entitySlices.push({
      entity: input.entity,
      amount: input.amount,
      pct: 100,
    });
  }

  // Step 2: Amortize each entity slice across N months, putting remainder on month_offset = 0
  const rows: AllocationRow[] = [];
  const n = input.amortizeMonths;

  for (const slice of entitySlices) {
    const base = Math.floor(slice.amount / n);
    const rem = slice.amount - base * n;

    for (let offset = 0; offset < n; offset++) {
      const allocatedAmount = offset === 0 ? base + rem : base;
      if (allocatedAmount <= 0) continue;
      rows.push({
        targetMonth: addMonthsFirstDay(year, month, offset),
        entity: slice.entity,
        allocatedAmount,
        pctApplied: slice.pct,
      });
    }
  }

  return rows;
}

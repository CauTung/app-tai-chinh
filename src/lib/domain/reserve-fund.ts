import { parseDateYMD, parseYearMonth } from "./date";

export interface RecurringRuleForReserve {
  id: number;
  name: string;
  type: "income" | "expense";
  amount: number;
  intervalMonths: number;
  nextDueDate: string; // YYYY-MM-DD
  isActive: boolean;
}

export interface ReserveFundItem {
  recurring_rule_id: number;
  name: string;
  full_amount: number;
  next_due_date: string;
  reserved_so_far: number;
}

export interface ReserveFundSummary {
  total_required: number;
  items: ReserveFundItem[];
}

/**
 * Computes reserve fund requirement for active multi-month expense recurring rules
 * using whole-month comparison against `referenceMonth` (YYYY-MM).
 */
export function calculateReserveFund(
  rules: RecurringRuleForReserve[],
  referenceMonth: string
): ReserveFundSummary {
  const { year: refYear, month: refMonth } = parseYearMonth(referenceMonth);
  const items: ReserveFundItem[] = [];

  for (const rule of rules) {
    if (!rule.isActive || rule.type !== "expense" || rule.intervalMonths <= 1) {
      continue;
    }

    const { year: dueYear, month: dueMonth } = parseDateYMD(rule.nextDueDate);
    const rawDiff = (dueYear - refYear) * 12 + (dueMonth - refMonth);
    const monthsRemaining = Math.max(0, Math.min(rule.intervalMonths, rawDiff));
    const reservedSoFar = Math.round(
      (rule.amount * (rule.intervalMonths - monthsRemaining)) / rule.intervalMonths
    );

    items.push({
      recurring_rule_id: rule.id,
      name: rule.name,
      full_amount: rule.amount,
      next_due_date: rule.nextDueDate,
      reserved_so_far: reservedSoFar,
    });
  }

  const total_required = items.reduce((sum, item) => sum + item.reserved_so_far, 0);
  return { total_required, items };
}

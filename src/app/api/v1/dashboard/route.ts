import { and, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { categories, recurringRules, transactionAllocations, transactions } from "@/db/schema";
import { handleApiError, parseMonthParam } from "@/lib/api-response";
import { requireSession } from "@/lib/auth";
import {
  getCurrentMonthVN,
  getMonthDateRange,
  getPrevMonth,
  toMonthStart,
} from "@/lib/domain/date";
import { calculateReserveFund } from "@/lib/domain/reserve-fund";

type EntityPnl = {
  income: number;
  expense: number;
  net_profit: number;
};

type PnlMap = Record<"shop1" | "shop2" | "family", EntityPnl>;

function emptyPnlMap(): PnlMap {
  return {
    shop1: { income: 0, expense: 0, net_profit: 0 },
    shop2: { income: 0, expense: 0, net_profit: 0 },
    family: { income: 0, expense: 0, net_profit: 0 },
  };
}

async function getPnlForMonths(
  targetMonth: string,
  prevTargetMonth: string
): Promise<{ current: PnlMap; previous: PnlMap }> {
  const rows = await db
    .select({
      targetMonth: transactionAllocations.targetMonth,
      entity: transactionAllocations.entity,
      income: sql<string>`COALESCE(SUM(CASE WHEN ${transactions.type} = 'income' THEN ${transactionAllocations.allocatedAmount} ELSE 0 END), 0)`,
      expense: sql<string>`COALESCE(SUM(CASE WHEN ${transactions.type} = 'expense' THEN ${transactionAllocations.allocatedAmount} ELSE 0 END), 0)`,
    })
    .from(transactionAllocations)
    .innerJoin(transactions, eq(transactionAllocations.transactionId, transactions.id))
    .where(
      and(
        inArray(transactionAllocations.targetMonth, [targetMonth, prevTargetMonth]),
        isNull(transactions.deletedAt),
        inArray(transactions.type, ["income", "expense"])
      )
    )
    .groupBy(transactionAllocations.targetMonth, transactionAllocations.entity);

  const current = emptyPnlMap();
  const previous = emptyPnlMap();

  for (const r of rows) {
    const inc = Number(r.income);
    const exp = Number(r.expense);
    const bucket = r.targetMonth === targetMonth ? current : previous;
    bucket[r.entity] = {
      income: inc,
      expense: exp,
      net_profit: inc - exp,
    };
  }

  return { current, previous };
}

async function getTopExpensesBreakdown(targetMonth: string) {
  const rows = await db
    .select({
      entity: transactionAllocations.entity,
      categoryId: categories.id,
      name: categories.name,
      amount: sql<string>`COALESCE(SUM(${transactionAllocations.allocatedAmount}), 0)`,
    })
    .from(transactionAllocations)
    .innerJoin(transactions, eq(transactionAllocations.transactionId, transactions.id))
    .innerJoin(categories, eq(transactions.categoryId, categories.id))
    .where(
      and(
        eq(transactionAllocations.targetMonth, targetMonth),
        eq(transactions.type, "expense"),
        isNull(transactions.deletedAt)
      )
    )
    .groupBy(transactionAllocations.entity, categories.id, categories.name);

  const byEntity: Record<"family" | "shop1" | "shop2", Map<number, { category_id: number; name: string; amount: number }>> = {
    family: new Map(),
    shop1: new Map(),
    shop2: new Map(),
  };
  const shopsMap = new Map<number, { category_id: number; name: string; amount: number }>();

  for (const r of rows) {
    const amt = Number(r.amount);
    if (amt <= 0) continue;
    const item = { category_id: r.categoryId, name: r.name, amount: amt };
    byEntity[r.entity].set(r.categoryId, item);
    if (r.entity === "shop1" || r.entity === "shop2") {
      const existing = shopsMap.get(r.categoryId);
      if (existing) {
        existing.amount += amt;
      } else {
        shopsMap.set(r.categoryId, { ...item });
      }
    }
  }

  const top5 = (m: Map<number, { category_id: number; name: string; amount: number }>) =>
    Array.from(m.values())
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5);

  return {
    family: top5(byEntity.family),
    shops: top5(shopsMap),
    shop1: top5(byEntity.shop1),
    shop2: top5(byEntity.shop2),
  };
}

export async function GET(request: Request) {
  try {
    await requireSession();
    const { searchParams } = new URL(request.url);
    const month = parseMonthParam(searchParams.get("month"), getCurrentMonthVN());
    const prevMonth = getPrevMonth(month);

    const targetMonth = toMonthStart(month);
    const prevTargetMonth = toMonthStart(prevMonth);
    const { start, end } = getMonthDateRange(month);

    const [pnl, cashflowRows, activeRecurring, topExpenses] = await Promise.all([
      getPnlForMonths(targetMonth, prevTargetMonth),
      db
        .select({
          actualIn: sql<string>`COALESCE(SUM(CASE WHEN ${transactions.type} = 'income' THEN ${transactions.amount} ELSE 0 END), 0)`,
          actualOut: sql<string>`COALESCE(SUM(CASE WHEN ${transactions.type} = 'expense' THEN ${transactions.amount} ELSE 0 END), 0)`,
          cashIn: sql<string>`COALESCE(SUM(CASE WHEN ${transactions.type} = 'income' AND ${transactions.paymentMethod} = 'cash' THEN ${transactions.amount} ELSE 0 END), 0)`,
          cashOut: sql<string>`COALESCE(SUM(CASE WHEN ${transactions.type} = 'expense' AND ${transactions.paymentMethod} = 'cash' THEN ${transactions.amount} ELSE 0 END), 0)`,
          bankIn: sql<string>`COALESCE(SUM(CASE WHEN ${transactions.type} = 'income' AND ${transactions.paymentMethod} = 'bank' THEN ${transactions.amount} ELSE 0 END), 0)`,
          bankOut: sql<string>`COALESCE(SUM(CASE WHEN ${transactions.type} = 'expense' AND ${transactions.paymentMethod} = 'bank' THEN ${transactions.amount} ELSE 0 END), 0)`,
        })
        .from(transactions)
        .where(
          and(
            gte(transactions.txnDate, start),
            lte(transactions.txnDate, end),
            isNull(transactions.deletedAt),
            inArray(transactions.type, ["income", "expense"])
          )
        ),
      db.select().from(recurringRules).where(eq(recurringRules.isActive, true)),
      getTopExpensesBreakdown(targetMonth),
    ]);

    const entities = pnl.current;
    const prevEntities = pnl.previous;

    const totalBusinessProfit = entities.shop1.net_profit + entities.shop2.net_profit;
    const familyNetSavings = totalBusinessProfit + entities.family.net_profit;

    const prevNetSavings =
      prevEntities.shop1.net_profit +
      prevEntities.shop2.net_profit +
      prevEntities.family.net_profit;

    const momChangePct =
      prevNetSavings === 0
        ? null
        : Number(
            (((familyNetSavings - prevNetSavings) / Math.abs(prevNetSavings)) * 100).toFixed(1)
          );

    const cf = cashflowRows[0];
    const actualIn = Number(cf?.actualIn ?? 0);
    const actualOut = Number(cf?.actualOut ?? 0);
    const cashNet = Number(cf?.cashIn ?? 0) - Number(cf?.cashOut ?? 0);
    const bankNet = Number(cf?.bankIn ?? 0) - Number(cf?.bankOut ?? 0);

    const reserveFund = calculateReserveFund(
      activeRecurring.map((r) => ({
        id: r.id,
        name: r.name,
        type: r.type,
        amount: r.amount,
        intervalMonths: r.intervalMonths,
        nextDueDate: r.nextDueDate,
        isActive: r.isActive,
      })),
      month
    );

    return NextResponse.json({
      month,
      summary: {
        total_business_profit: totalBusinessProfit,
        family_net_savings: familyNetSavings,
        prev_month_net_savings: prevNetSavings,
        mom_change_pct: momChangePct,
      },
      entities,
      cashflow: {
        actual_in: actualIn,
        actual_out: actualOut,
        actual_net: actualIn - actualOut,
        by_method: {
          cash_net: cashNet,
          bank_net: bankNet,
        },
      },
      reserve_fund: reserveFund,
      top_expenses: topExpenses,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

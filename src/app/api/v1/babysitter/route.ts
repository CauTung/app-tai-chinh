import { and, desc, eq, gte, lte } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { appSettings, babysitterLogs } from "@/db/schema";
import { handleApiError, parseMonthParam } from "@/lib/api-response";
import { requireSession } from "@/lib/auth";
import { getCurrentMonthVN, getMonthDateRange } from "@/lib/domain/date";

export async function GET(request: Request) {
  try {
    await requireSession();
    const { searchParams } = new URL(request.url);
    const month = parseMonthParam(searchParams.get("month"), getCurrentMonthVN());
    const { start, end } = getMonthDateRange(month);

    const [monthLogs, allUnsettled, settingsRows] = await Promise.all([
      db
        .select()
        .from(babysitterLogs)
        .where(and(gte(babysitterLogs.logDate, start), lte(babysitterLogs.logDate, end)))
        .orderBy(desc(babysitterLogs.logDate)),
      db
        .select()
        .from(babysitterLogs)
        .where(eq(babysitterLogs.isSettled, false))
        .orderBy(desc(babysitterLogs.logDate)),
      db.select().from(appSettings),
    ]);

    const settingsMap = new Map(settingsRows.map((s) => [s.key, s.value]));
    const defaultBaseFee = Number(settingsMap.get("babysitter_base_fee") ?? "50000");
    const defaultMealFee = Number(settingsMap.get("babysitter_meal_fee") ?? "30000");

    const mapLog = (l: typeof babysitterLogs.$inferSelect) => ({
      id: l.id,
      log_date: l.logDate,
      base_fee: l.baseFee,
      meal_fee: l.mealFee,
      total: l.baseFee + l.mealFee,
      note: l.note,
      is_settled: l.isSettled,
      settled_transaction_id: l.settledTransactionId,
    });

    const unsettledAmount = allUnsettled.reduce((sum, l) => sum + l.baseFee + l.mealFee, 0);

    return NextResponse.json({
      month,
      defaults: {
        base_fee: defaultBaseFee,
        meal_fee: defaultMealFee,
      },
      logs: monthLogs.map(mapLog),
      unsettled_logs: allUnsettled.map(mapLog),
      unsettled_count: allUnsettled.length,
      unsettled_amount: unsettledAmount,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

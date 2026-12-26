import { and, eq, gte, lte, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { babysitterLogs } from "@/db/schema";
import { ApiError, handleApiError, parseDateParam, readJsonBody } from "@/lib/api-response";
import { requireSession } from "@/lib/auth";
import { getMonthDateRange, getTodayVN } from "@/lib/domain/date";

const logSchema = z.object({
  log_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày phải có định dạng YYYY-MM-DD")
    .optional(),
  base_fee: z.number().int().min(0),
  meal_fee: z.number().int().min(0).default(0),
  note: z.string().max(200).nullable().optional(),
});

export async function POST(request: Request) {
  try {
    await requireSession();
    const body = await readJsonBody(request);
    const parsed = logSchema.parse(body);
    const logDate = parsed.log_date
      ? parseDateParam(parsed.log_date, "Ngày chấm công")
      : getTodayVN();

    const [existing] = await db
      .select()
      .from(babysitterLogs)
      .where(eq(babysitterLogs.logDate, logDate))
      .limit(1);

    if (existing?.isSettled) {
      throw new ApiError(
        400,
        "ALREADY_SETTLED",
        `Ngày ${logDate} đã được chốt thanh toán, không thể ghi đè`
      );
    }

    const [saved] = await db
      .insert(babysitterLogs)
      .values({
        logDate,
        baseFee: parsed.base_fee,
        mealFee: parsed.meal_fee,
        note: parsed.note?.trim() || null,
        isSettled: false,
      })
      .onConflictDoUpdate({
        target: babysitterLogs.logDate,
        set: {
          baseFee: parsed.base_fee,
          mealFee: parsed.meal_fee,
          note: parsed.note?.trim() || null,
        },
      })
      .returning();

    const ym = logDate.slice(0, 7);
    const { start, end } = getMonthDateRange(ym);
    const [sumRow] = await db
      .select({
        total: sql<string>`COALESCE(SUM(${babysitterLogs.baseFee} + ${babysitterLogs.mealFee}), 0)`,
      })
      .from(babysitterLogs)
      .where(
        and(
          gte(babysitterLogs.logDate, start),
          lte(babysitterLogs.logDate, end),
          eq(babysitterLogs.isSettled, false)
        )
      );

    return NextResponse.json({
      log: {
        id: saved.id,
        log_date: saved.logDate,
        base_fee: saved.baseFee,
        meal_fee: saved.mealFee,
        total: saved.baseFee + saved.mealFee,
        note: saved.note,
        is_settled: saved.isSettled,
      },
      month_unsettled_total: Number(sumRow?.total ?? 0),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

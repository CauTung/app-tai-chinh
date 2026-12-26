import { and, eq, inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { babysitterLogs, categories, transactions } from "@/db/schema";
import { ApiError, handleApiError, parseDateParam, readJsonBody } from "@/lib/api-response";
import { requireSession } from "@/lib/auth";
import { getTodayVN } from "@/lib/domain/date";
import { insertAllocations, resolveAndBuildAllocations } from "@/lib/services/transactions";

const settleSchema = z.object({
  log_ids: z.array(z.number().int().positive()).min(1, "Chọn ít nhất 1 buổi để chốt"),
  payment_method: z.enum(["cash", "bank"]).default("bank"),
  txn_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày phải có định dạng YYYY-MM-DD")
    .optional(),
  note: z.string().max(500).nullable().optional(),
});

export async function POST(request: Request) {
  try {
    const session = await requireSession();
    const body = await readJsonBody(request);
    const parsed = settleSchema.parse(body);
    const uniqueIds = Array.from(new Set(parsed.log_ids));
    const txnDate = parsed.txn_date
      ? parseDateParam(parsed.txn_date, "Ngày thanh toán")
      : getTodayVN();

    const candidateCats = await db
      .select()
      .from(categories)
      .where(inArray(categories.slug, ["babysitter_evening", "kids"]));
    const babysitterCat =
      candidateCats.find((c) => c.slug === "babysitter_evening") ??
      candidateCats.find((c) => c.slug === "kids");

    if (!babysitterCat) {
      throw new ApiError(
        500,
        "MISSING_SYSTEM_CATEGORY",
        "Không tìm thấy danh mục 'Đón & trông con tối' hoặc 'Con cái'"
      );
    }

    const result = await db.transaction(async (tx) => {
      const targetLogs = await tx
        .select()
        .from(babysitterLogs)
        .where(and(inArray(babysitterLogs.id, uniqueIds), eq(babysitterLogs.isSettled, false)));

      if (targetLogs.length !== uniqueIds.length) {
        throw new ApiError(
          400,
          "INVALID_LOGS",
          "Một số buổi đã được chốt thanh toán trước đó hoặc không tồn tại"
        );
      }

      const totalAmount = targetLogs.reduce((sum, l) => sum + l.baseFee + l.mealFee, 0);
      if (totalAmount <= 0) {
        throw new ApiError(400, "VALIDATION_ERROR", "Tổng tiền thanh toán phải lớn hơn 0");
      }

      const [created] = await tx
        .insert(transactions)
        .values({
          userId: session.userId,
          txnDate,
          type: "expense",
          entity: "family",
          categoryId: babysitterCat.id,
          amount: totalAmount,
          paymentMethod: parsed.payment_method,
          amortizeMonths: 1,
          note:
            parsed.note?.trim() ||
            `Thanh toán công đón con (${targetLogs.length} buổi)`,
          source: "babysitter",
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
      await insertAllocations(tx, created.id, allocRows);

      await tx
        .update(babysitterLogs)
        .set({
          isSettled: true,
          settledTransactionId: created.id,
        })
        .where(inArray(babysitterLogs.id, uniqueIds));

      return {
        transaction_id: created.id,
        settled_count: targetLogs.length,
        total_amount: totalAmount,
      };
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

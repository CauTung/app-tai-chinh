import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { recurringRules, transactions } from "@/db/schema";
import { ApiError, handleApiError } from "@/lib/api-response";
import { requireSession } from "@/lib/auth";
import { addMonthsToDate, getTodayVN } from "@/lib/domain/date";
import { insertAllocations, resolveAndBuildAllocations } from "@/lib/services/transactions";

const confirmSchema = z.object({
  txn_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  amount: z.number().int().positive().optional(),
  payment_method: z.enum(["cash", "bank"]).optional(),
  note: z.string().max(500).nullable().optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireSession();
    const { id: idStr } = await context.params;
    const id = Number(idStr);
    if (!Number.isInteger(id) || id <= 0) {
      throw new ApiError(400, "INVALID_ID", "ID khoản định kỳ không hợp lệ");
    }

    const body = await request.json().catch(() => ({}));
    const parsed = confirmSchema.parse(body);

    const result = await db.transaction(async (tx) => {
      const [rule] = await tx
        .select()
        .from(recurringRules)
        .where(eq(recurringRules.id, id))
        .limit(1);

      if (!rule || !rule.isActive) {
        throw new ApiError(404, "NOT_FOUND", "Không tìm thấy khoản định kỳ đang hoạt động");
      }

      const txnDate = parsed.txn_date ?? getTodayVN();
      const amount = parsed.amount ?? rule.amount;
      const paymentMethod = parsed.payment_method ?? rule.paymentMethod;
      const note = parsed.note?.trim() || rule.name;

      const [created] = await tx
        .insert(transactions)
        .values({
          userId: session.userId,
          txnDate,
          type: rule.type,
          entity: rule.entity,
          categoryId: rule.categoryId,
          amount,
          paymentMethod,
          amortizeMonths: rule.amortizeMonths,
          note,
          source: "recurring",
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

      const nextDueDate = addMonthsToDate(
        rule.nextDueDate,
        rule.intervalMonths,
        rule.dayOfMonth
      );

      await tx
        .update(recurringRules)
        .set({ nextDueDate })
        .where(eq(recurringRules.id, rule.id));

      return {
        transaction_id: created.id,
        next_due_date: nextDueDate,
      };
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

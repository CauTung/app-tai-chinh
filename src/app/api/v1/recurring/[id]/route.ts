import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { allocationRules, recurringRules } from "@/db/schema";
import { ApiError, handleApiError, parseDateParam, readJsonBody } from "@/lib/api-response";
import { requireSession } from "@/lib/auth";
import { assertCategoryMatchesType } from "@/lib/services/transactions";

const patchRecurringSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  type: z.enum(["income", "expense"]).optional(),
  entity: z.enum(["shop1", "shop2", "family", "shared"]).optional(),
  category_id: z.number().int().positive().optional(),
  amount: z.number().int().positive().optional(),
  payment_method: z.enum(["cash", "bank"]).optional(),
  interval_months: z.number().int().min(1).max(24).optional(),
  amortize_months: z.number().int().min(1).max(24).optional(),
  day_of_month: z.number().int().min(1).max(28).optional(),
  next_due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  is_active: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireSession();
    const { id: idStr } = await context.params;
    const id = Number(idStr);
    if (!Number.isInteger(id) || id <= 0) {
      throw new ApiError(400, "INVALID_ID", "ID khoản định kỳ không hợp lệ");
    }

    const body = await readJsonBody(request);
    const parsed = patchRecurringSchema.parse(body);

    const [existing] = await db
      .select()
      .from(recurringRules)
      .where(eq(recurringRules.id, id))
      .limit(1);

    if (!existing) {
      throw new ApiError(404, "NOT_FOUND", "Không tìm thấy khoản định kỳ");
    }

    const nextType = parsed.type ?? existing.type;
    const nextEntity = parsed.entity ?? existing.entity;
    const nextCategoryId = parsed.category_id ?? existing.categoryId;
    const nextDueDate = parsed.next_due_date
      ? parseDateParam(parsed.next_due_date, "Ngày đến hạn tiếp theo")
      : existing.nextDueDate;

    await assertCategoryMatchesType(db, nextCategoryId, nextType);
    if (nextEntity === "shared") {
      const [rule] = await db
        .select({ id: allocationRules.id })
        .from(allocationRules)
        .where(eq(allocationRules.categoryId, nextCategoryId))
        .limit(1);
      if (!rule) {
        throw new ApiError(
          400,
          "ALLOCATION_RULE_MISSING",
          "Danh mục này chưa có quy tắc chia tỷ lệ % cho giỏ Chung"
        );
      }
    }

    const [updated] = await db
      .update(recurringRules)
      .set({
        name: parsed.name ?? existing.name,
        type: parsed.type ?? existing.type,
        entity: parsed.entity ?? existing.entity,
        categoryId: parsed.category_id ?? existing.categoryId,
        amount: parsed.amount ?? existing.amount,
        paymentMethod: parsed.payment_method ?? existing.paymentMethod,
        intervalMonths: parsed.interval_months ?? existing.intervalMonths,
        amortizeMonths: parsed.amortize_months ?? existing.amortizeMonths,
        dayOfMonth: parsed.day_of_month ?? existing.dayOfMonth,
        nextDueDate,
        isActive: parsed.is_active ?? existing.isActive,
      })
      .where(eq(recurringRules.id, id))
      .returning();

    return NextResponse.json({
      id: updated.id,
      name: updated.name,
      type: updated.type,
      entity: updated.entity,
      category_id: updated.categoryId,
      amount: updated.amount,
      payment_method: updated.paymentMethod,
      interval_months: updated.intervalMonths,
      amortize_months: updated.amortizeMonths,
      day_of_month: updated.dayOfMonth,
      next_due_date: updated.nextDueDate,
      is_active: updated.isActive,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireSession();
    const { id: idStr } = await context.params;
    const id = Number(idStr);
    if (!Number.isInteger(id) || id <= 0) {
      throw new ApiError(400, "INVALID_ID", "ID khoản định kỳ không hợp lệ");
    }

    const [updated] = await db
      .update(recurringRules)
      .set({ isActive: false })
      .where(eq(recurringRules.id, id))
      .returning({ id: recurringRules.id });

    if (!updated) {
      throw new ApiError(404, "NOT_FOUND", "Không tìm thấy khoản định kỳ");
    }

    return new NextResponse(null, { status: 204 });
  } catch (err) {
    return handleApiError(err);
  }
}

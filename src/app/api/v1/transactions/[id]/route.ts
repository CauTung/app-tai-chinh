import { and, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { babysitterLogs, transactionAllocations, transactions } from "@/db/schema";
import { ApiError, handleApiError, parseDateParam, readJsonBody } from "@/lib/api-response";
import { requireSession } from "@/lib/auth";
import {
  assertCategoryMatchesType,
  insertAllocations,
  resolveAndBuildAllocations,
} from "@/lib/services/transactions";

const patchTxnSchema = z.object({
  txn_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày phải có định dạng YYYY-MM-DD")
    .optional(),
  type: z.enum(["income", "expense", "transfer"]).optional(),
  entity: z.enum(["shop1", "shop2", "family", "shared"]).optional(),
  category_id: z.number().int().positive().nullable().optional(),
  amount: z.number().int().positive("Số tiền phải là số nguyên dương").optional(),
  payment_method: z.enum(["cash", "bank"]).optional(),
  amortize_months: z.number().int().min(1).max(24).optional(),
  note: z.string().max(500).nullable().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireSession();
    const { id: idStr } = await context.params;
    const id = Number(idStr);
    if (!Number.isInteger(id) || id <= 0) {
      throw new ApiError(400, "INVALID_ID", "ID giao dịch không hợp lệ");
    }

    const body = await readJsonBody(request);
    const parsed = patchTxnSchema.parse(body);

    const result = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(transactions)
        .where(and(eq(transactions.id, id), isNull(transactions.deletedAt)))
        .limit(1);

      if (!existing) {
        throw new ApiError(404, "NOT_FOUND", "Không tìm thấy giao dịch");
      }

      const nextType = parsed.type ?? existing.type;
      const nextEntity = parsed.entity ?? existing.entity;
      const nextTxnDate = parsed.txn_date
        ? parseDateParam(parsed.txn_date, "Ngày giao dịch")
        : existing.txnDate;
      const nextAmount = parsed.amount ?? existing.amount;
      const nextPaymentMethod = parsed.payment_method ?? existing.paymentMethod;
      const nextAmortizeMonths =
        nextType === "transfer" ? 1 : (parsed.amortize_months ?? existing.amortizeMonths);
      const nextCategoryId =
        nextType === "transfer"
          ? null
          : parsed.category_id !== undefined
            ? parsed.category_id
            : existing.categoryId;
      const nextNote =
        parsed.note !== undefined ? (parsed.note?.trim() || null) : existing.note;

      if (nextType !== "transfer") {
        if (!nextCategoryId) {
          throw new ApiError(400, "VALIDATION_ERROR", "Giao dịch thu/chi phải có danh mục");
        }
        await assertCategoryMatchesType(tx, nextCategoryId, nextType);
      }

      const [updated] = await tx
        .update(transactions)
        .set({
          txnDate: nextTxnDate,
          type: nextType,
          entity: nextEntity,
          categoryId: nextCategoryId,
          amount: nextAmount,
          paymentMethod: nextPaymentMethod,
          amortizeMonths: nextAmortizeMonths,
          note: nextNote,
          updatedAt: new Date(),
        })
        .where(eq(transactions.id, id))
        .returning();

      // Rebuild allocations atomically
      await tx
        .delete(transactionAllocations)
        .where(eq(transactionAllocations.transactionId, id));

      const allocRows = await resolveAndBuildAllocations(tx, {
        txnDate: updated.txnDate,
        type: updated.type,
        entity: updated.entity,
        categoryId: updated.categoryId,
        amount: updated.amount,
        amortizeMonths: updated.amortizeMonths,
      });

      const allocations = await insertAllocations(tx, updated.id, allocRows);

      return { updated, allocations };
    });

    return NextResponse.json({
      transaction: {
        id: result.updated.id,
        txn_date: result.updated.txnDate,
        type: result.updated.type,
        entity: result.updated.entity,
        category_id: result.updated.categoryId,
        amount: result.updated.amount,
        payment_method: result.updated.paymentMethod,
        amortize_months: result.updated.amortizeMonths,
        note: result.updated.note,
        updated_by: session.displayName,
      },
      allocations: result.allocations,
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
      throw new ApiError(400, "INVALID_ID", "ID giao dịch không hợp lệ");
    }

    await db.transaction(async (tx) => {
      const [deleted] = await tx
        .update(transactions)
        .set({
          deletedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(and(eq(transactions.id, id), isNull(transactions.deletedAt)))
        .returning({ id: transactions.id });

      if (!deleted) {
        throw new ApiError(404, "NOT_FOUND", "Không tìm thấy giao dịch");
      }

      // Clean up projection rows so transaction_allocations stays strictly active-only
      await tx
        .delete(transactionAllocations)
        .where(eq(transactionAllocations.transactionId, id));

      // Reset babysitter logs linked to this transaction
      await tx
        .update(babysitterLogs)
        .set({
          isSettled: false,
          settledTransactionId: null,
        })
        .where(eq(babysitterLogs.settledTransactionId, id));
    });

    return new NextResponse(null, { status: 204 });
  } catch (err) {
    return handleApiError(err);
  }
}

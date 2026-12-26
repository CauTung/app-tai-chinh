import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { categories, transactions, type ServiceBreakdown } from "@/db/schema";
import { ApiError, handleApiError, parseDateParam, readJsonBody } from "@/lib/api-response";
import { requireSession } from "@/lib/auth";
import { getTodayVN } from "@/lib/domain/date";
import { insertAllocations, resolveAndBuildAllocations } from "@/lib/services/transactions";

const shiftCloseSchema = z.object({
  txn_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày phải có định dạng YYYY-MM-DD")
    .optional(),
  entity: z.enum(["shop1", "shop2"]),
  cash_amount: z.number().int().min(0).default(0),
  bank_amount: z.number().int().min(0).default(0),
  service_breakdown: z
    .object({
      nail: z.number().int().min(0).optional(),
      lash: z.number().int().min(0).optional(),
      wash: z.number().int().min(0).optional(),
    })
    .nullable()
    .optional(),
  note: z.string().max(500).nullable().optional(),
});

export async function POST(request: Request) {
  try {
    const session = await requireSession();
    const body = await readJsonBody(request);
    const parsed = shiftCloseSchema.parse(body);

    const totalRevenue = parsed.cash_amount + parsed.bank_amount;
    if (totalRevenue <= 0) {
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "Tổng doanh thu Tiền mặt + Chuyển khoản phải lớn hơn 0"
      );
    }

    const txnDate = parsed.txn_date
      ? parseDateParam(parsed.txn_date, "Ngày chốt ca")
      : getTodayVN();

    const [revenueCat] = await db
      .select()
      .from(categories)
      .where(eq(categories.slug, "shop_revenue"))
      .limit(1);

    if (!revenueCat) {
      throw new ApiError(
        500,
        "MISSING_SYSTEM_CATEGORY",
        "Không tìm thấy danh mục 'Doanh thu tiệm' (slug: shop_revenue)"
      );
    }

    const breakdown: ServiceBreakdown | null =
      parsed.service_breakdown &&
      ((parsed.service_breakdown.nail ?? 0) > 0 ||
        (parsed.service_breakdown.lash ?? 0) > 0 ||
        (parsed.service_breakdown.wash ?? 0) > 0)
        ? parsed.service_breakdown
        : null;

    const parts: Array<{ method: "cash" | "bank"; amount: number }> = [];
    if (parsed.cash_amount > 0) parts.push({ method: "cash", amount: parsed.cash_amount });
    if (parsed.bank_amount > 0) parts.push({ method: "bank", amount: parsed.bank_amount });

    const createdIds = await db.transaction(async (tx) => {
      const ids: number[] = [];

      for (let i = 0; i < parts.length; i++) {
        const part = parts[i];
        const [created] = await tx
          .insert(transactions)
          .values({
            userId: session.userId,
            txnDate,
            type: "income",
            entity: parsed.entity,
            categoryId: revenueCat.id,
            amount: part.amount,
            paymentMethod: part.method,
            amortizeMonths: 1,
            // Attach service_breakdown only once to avoid double-counting when querying JSONB
            serviceBreakdown: i === 0 ? breakdown : null,
            note: parsed.note?.trim() || `Chốt ca ${part.method === "cash" ? "Tiền mặt" : "CK"}`,
            source: "shift_close",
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
        ids.push(created.id);
      }

      return ids;
    });

    return NextResponse.json(
      {
        total_revenue: totalRevenue,
        created_transaction_ids: createdIds,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}

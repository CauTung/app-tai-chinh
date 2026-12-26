import { asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { allocationRules, categories, recurringRules } from "@/db/schema";
import { ApiError, handleApiError, parseDateParam, readJsonBody } from "@/lib/api-response";
import { requireSession } from "@/lib/auth";
import { getTodayVN, parseDateYMD } from "@/lib/domain/date";
import { assertCategoryMatchesType } from "@/lib/services/transactions";

function computeRecurringStatus(nextDueDate: string, today: string): "overdue" | "due_soon" | "upcoming" {
  if (nextDueDate < today) return "overdue";
  const d1 = parseDateYMD(today);
  const d2 = parseDateYMD(nextDueDate);
  const ms1 = Date.UTC(d1.year, d1.month - 1, d1.day);
  const ms2 = Date.UTC(d2.year, d2.month - 1, d2.day);
  const diffDays = Math.round((ms2 - ms1) / 86400000);
  if (diffDays <= 7) return "due_soon";
  return "upcoming";
}

const createRecurringSchema = z.object({
  name: z.string().trim().min(1, "Tên khoản định kỳ không được trống").max(100),
  type: z.enum(["income", "expense"]),
  entity: z.enum(["shop1", "shop2", "family", "shared"]),
  category_id: z.number().int().positive(),
  amount: z.number().int().positive("Số tiền phải lớn hơn 0"),
  payment_method: z.enum(["cash", "bank"]).default("bank"),
  interval_months: z.number().int().min(1).max(24).default(1),
  amortize_months: z.number().int().min(1).max(24).default(1),
  day_of_month: z.number().int().min(1).max(28),
  next_due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export async function GET(request: Request) {
  try {
    await requireSession();
    const { searchParams } = new URL(request.url);
    const includeInactive = searchParams.get("include_inactive") === "true";
    const today = getTodayVN();

    const query = db
      .select({
        id: recurringRules.id,
        name: recurringRules.name,
        type: recurringRules.type,
        entity: recurringRules.entity,
        categoryId: recurringRules.categoryId,
        categoryName: categories.name,
        categoryIcon: categories.icon,
        amount: recurringRules.amount,
        paymentMethod: recurringRules.paymentMethod,
        intervalMonths: recurringRules.intervalMonths,
        amortizeMonths: recurringRules.amortizeMonths,
        dayOfMonth: recurringRules.dayOfMonth,
        nextDueDate: recurringRules.nextDueDate,
        isActive: recurringRules.isActive,
      })
      .from(recurringRules)
      .innerJoin(categories, eq(recurringRules.categoryId, categories.id));

    const rows = includeInactive
      ? await query.orderBy(asc(recurringRules.nextDueDate), asc(recurringRules.id))
      : await query
          .where(eq(recurringRules.isActive, true))
          .orderBy(asc(recurringRules.nextDueDate), asc(recurringRules.id));

    return NextResponse.json({
      today,
      items: rows.map((r) => ({
        id: r.id,
        name: r.name,
        type: r.type,
        entity: r.entity,
        category_id: r.categoryId,
        category_name: r.categoryName,
        category_icon: r.categoryIcon,
        amount: r.amount,
        payment_method: r.paymentMethod,
        interval_months: r.intervalMonths,
        amortize_months: r.amortizeMonths,
        day_of_month: r.dayOfMonth,
        next_due_date: r.nextDueDate,
        is_active: r.isActive,
        status: computeRecurringStatus(r.nextDueDate, today),
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    await requireSession();
    const body = await readJsonBody(request);
    const parsed = createRecurringSchema.parse(body);
    const nextDueDate = parseDateParam(parsed.next_due_date, "Ngày đến hạn tiếp theo");
    await assertCategoryMatchesType(db, parsed.category_id, parsed.type);

    if (parsed.entity === "shared") {
      const [rule] = await db
        .select({ id: allocationRules.id })
        .from(allocationRules)
        .where(eq(allocationRules.categoryId, parsed.category_id))
        .limit(1);
      if (!rule) {
        throw new ApiError(
          400,
          "ALLOCATION_RULE_MISSING",
          "Danh mục này chưa có quy tắc chia tỷ lệ % cho giỏ Chung"
        );
      }
    }

    const [created] = await db
      .insert(recurringRules)
      .values({
        name: parsed.name,
        type: parsed.type,
        entity: parsed.entity,
        categoryId: parsed.category_id,
        amount: parsed.amount,
        paymentMethod: parsed.payment_method,
        intervalMonths: parsed.interval_months,
        amortizeMonths: parsed.amortize_months,
        dayOfMonth: parsed.day_of_month,
        nextDueDate,
        isActive: true,
      })
      .returning();

    return NextResponse.json(
      {
        id: created.id,
        name: created.name,
        type: created.type,
        entity: created.entity,
        category_id: created.categoryId,
        amount: created.amount,
        payment_method: created.paymentMethod,
        interval_months: created.intervalMonths,
        amortize_months: created.amortizeMonths,
        day_of_month: created.dayOfMonth,
        next_due_date: created.nextDueDate,
        is_active: created.isActive,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}

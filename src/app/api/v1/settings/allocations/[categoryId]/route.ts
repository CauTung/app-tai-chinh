import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { allocationRules, categories } from "@/db/schema";
import { ApiError, handleApiError, readJsonBody } from "@/lib/api-response";
import { requireSession } from "@/lib/auth";
import { formatISOOffsetVN } from "@/lib/domain/date";

const allocationSchema = z
  .object({
    shop1_pct: z.number().int().min(0).max(100),
    shop2_pct: z.number().int().min(0).max(100),
    family_pct: z.number().int().min(0).max(100),
  })
  .refine((d) => d.shop1_pct + d.shop2_pct + d.family_pct === 100, {
    message: "Tổng tỷ lệ phân bổ phải bằng 100%",
  });

export async function PUT(
  request: Request,
  context: { params: Promise<{ categoryId: string }> }
) {
  try {
    await requireSession();
    const { categoryId: catIdStr } = await context.params;
    const categoryId = Number(catIdStr);
    if (!Number.isInteger(categoryId) || categoryId <= 0) {
      throw new ApiError(400, "INVALID_ID", "ID danh mục không hợp lệ");
    }

    const body = await readJsonBody(request);
    const parsed = allocationSchema.parse(body);

    const [cat] = await db
      .select()
      .from(categories)
      .where(eq(categories.id, categoryId))
      .limit(1);

    if (!cat) {
      throw new ApiError(404, "NOT_FOUND", "Không tìm thấy danh mục");
    }

    const [saved] = await db
      .insert(allocationRules)
      .values({
        categoryId,
        shop1Pct: parsed.shop1_pct,
        shop2Pct: parsed.shop2_pct,
        familyPct: parsed.family_pct,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: allocationRules.categoryId,
        set: {
          shop1Pct: parsed.shop1_pct,
          shop2Pct: parsed.shop2_pct,
          familyPct: parsed.family_pct,
          updatedAt: new Date(),
        },
      })
      .returning();

    return NextResponse.json({
      category_id: saved.categoryId,
      shop1_pct: saved.shop1Pct,
      shop2_pct: saved.shop2Pct,
      family_pct: saved.familyPct,
      updated_at: formatISOOffsetVN(saved.updatedAt),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

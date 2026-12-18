import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { allocationRules, categories } from "@/db/schema";
import { ApiError, handleApiError, readJsonBody } from "@/lib/api-response";
import { requireSession } from "@/lib/auth";

const patchCategorySchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  icon: z.string().trim().min(1).max(50).optional(),
  default_entity: z.enum(["shop1", "shop2", "family", "shared"]).optional(),
  ask_shop_picker: z.boolean().optional(),
  default_amortize_months: z.number().int().min(1).max(24).optional(),
  sort_order: z.number().int().min(0).max(9999).optional(),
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
      throw new ApiError(400, "INVALID_ID", "ID danh mục không hợp lệ");
    }

    const body = await readJsonBody(request);
    const parsed = patchCategorySchema.parse(body);

    const updated = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(categories)
        .where(eq(categories.id, id))
        .limit(1);

      if (!existing) {
        throw new ApiError(404, "NOT_FOUND", "Không tìm thấy danh mục");
      }

      const nextEntity = parsed.default_entity ?? existing.defaultEntity;

      const [row] = await tx
        .update(categories)
        .set({
          name: parsed.name ?? existing.name,
          icon: parsed.icon ?? existing.icon,
          defaultEntity: nextEntity,
          askShopPicker: parsed.ask_shop_picker ?? existing.askShopPicker,
          defaultAmortizeMonths: parsed.default_amortize_months ?? existing.defaultAmortizeMonths,
          sortOrder: parsed.sort_order ?? existing.sortOrder,
          isActive: parsed.is_active ?? existing.isActive,
        })
        .where(eq(categories.id, id))
        .returning();

      if (nextEntity === "shared") {
        const [rule] = await tx
          .select()
          .from(allocationRules)
          .where(eq(allocationRules.categoryId, id))
          .limit(1);
        if (!rule) {
          await tx.insert(allocationRules).values({
            categoryId: id,
            shop1Pct: 50,
            shop2Pct: 0,
            familyPct: 50,
          });
        }
      }

      return row;
    });

    return NextResponse.json({
      id: updated.id,
      slug: updated.slug,
      name: updated.name,
      icon: updated.icon,
      type: updated.type,
      default_entity: updated.defaultEntity,
      ask_shop_picker: updated.askShopPicker,
      default_amortize_months: updated.defaultAmortizeMonths,
      sort_order: updated.sortOrder,
      is_active: updated.isActive,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

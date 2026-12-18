import { asc } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { allocationRules, categories } from "@/db/schema";
import { handleApiError, readJsonBody } from "@/lib/api-response";
import { requireSession } from "@/lib/auth";

const createCategorySchema = z.object({
  name: z.string().trim().min(1, "Tên danh mục không được trống").max(100),
  icon: z.string().trim().min(1).max(50).default("tag"),
  type: z.enum(["income", "expense"]),
  default_entity: z.enum(["shop1", "shop2", "family", "shared"]),
  ask_shop_picker: z.boolean().default(false),
  default_amortize_months: z.number().int().min(1).max(24).default(1),
  sort_order: z.number().int().min(0).max(9999).default(500),
  allocation_rule: z
    .object({
      shop1_pct: z.number().int().min(0).max(100),
      shop2_pct: z.number().int().min(0).max(100),
      family_pct: z.number().int().min(0).max(100),
    })
    .refine((r) => r.shop1_pct + r.shop2_pct + r.family_pct === 100, {
      message: "Tổng tỷ lệ phân bổ phải bằng 100%",
    })
    .optional(),
});

export async function GET() {
  try {
    await requireSession();
    const [catRows, ruleRows] = await Promise.all([
      db.select().from(categories).orderBy(asc(categories.sortOrder), asc(categories.id)),
      db.select().from(allocationRules),
    ]);

    const ruleMap = new Map(
      ruleRows.map((r) => [
        r.categoryId,
        {
          shop1_pct: r.shop1Pct,
          shop2_pct: r.shop2Pct,
          family_pct: r.familyPct,
        },
      ])
    );

    return NextResponse.json({
      categories: catRows.map((c) => ({
        id: c.id,
        slug: c.slug,
        name: c.name,
        icon: c.icon,
        type: c.type,
        default_entity: c.defaultEntity,
        ask_shop_picker: c.askShopPicker,
        default_amortize_months: c.defaultAmortizeMonths,
        sort_order: c.sortOrder,
        is_active: c.isActive,
        allocation_rule: ruleMap.get(c.id) ?? null,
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
    const parsed = createCategorySchema.parse(body);

    const result = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(categories)
        .values({
          name: parsed.name,
          icon: parsed.icon,
          type: parsed.type,
          defaultEntity: parsed.default_entity,
          askShopPicker: parsed.ask_shop_picker,
          defaultAmortizeMonths: parsed.default_amortize_months,
          sortOrder: parsed.sort_order,
          isActive: true,
        })
        .returning();

      let ruleOut: { shop1_pct: number; shop2_pct: number; family_pct: number } | null = null;
      if (parsed.default_entity === "shared") {
        const rule = parsed.allocation_rule ?? { shop1_pct: 50, shop2_pct: 0, family_pct: 50 };
        await tx.insert(allocationRules).values({
          categoryId: created.id,
          shop1Pct: rule.shop1_pct,
          shop2Pct: rule.shop2_pct,
          familyPct: rule.family_pct,
        });
        ruleOut = rule;
      }

      return { created, ruleOut };
    });

    return NextResponse.json(
      {
        id: result.created.id,
        slug: result.created.slug,
        name: result.created.name,
        icon: result.created.icon,
        type: result.created.type,
        default_entity: result.created.defaultEntity,
        ask_shop_picker: result.created.askShopPicker,
        default_amortize_months: result.created.defaultAmortizeMonths,
        sort_order: result.created.sortOrder,
        is_active: result.created.isActive,
        allocation_rule: result.ruleOut,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}

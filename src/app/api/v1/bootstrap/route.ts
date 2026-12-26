import { asc } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { allocationRules, categories } from "@/db/schema";
import { handleApiError } from "@/lib/api-response";
import { requireSession } from "@/lib/auth";
import { getRecentTodayTransactions } from "@/lib/queries/recent-today";

export async function GET(request: Request) {
  try {
    const session = await requireSession();
    const { searchParams } = new URL(request.url);
    const isLite = searchParams.get("lite") === "1";

    const [catRows, ruleRows, recentToday] = await Promise.all([
      db.select().from(categories).orderBy(asc(categories.sortOrder), asc(categories.id)),
      db.select().from(allocationRules),
      isLite ? Promise.resolve([]) : getRecentTodayTransactions(5),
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
      user: {
        id: session.userId,
        username: session.username,
        display_name: session.displayName,
        role: session.role,
        default_entity: session.defaultEntity,
      },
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
        allocation_rule: c.defaultEntity === "shared" ? (ruleMap.get(c.id) ?? null) : null,
      })),
      recent_today: recentToday,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

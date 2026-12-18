import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { appSettings } from "@/db/schema";
import { handleApiError, readJsonBody } from "@/lib/api-response";
import { requireSession } from "@/lib/auth";

const updateAppSettingsSchema = z.object({
  babysitter_base_fee: z.number().int().min(0).optional(),
  babysitter_meal_fee: z.number().int().min(0).optional(),
});

export async function PATCH(request: Request) {
  try {
    await requireSession();
    const body = await readJsonBody(request);
    const parsed = updateAppSettingsSchema.parse(body);

    const updates: Array<{ key: string; value: string }> = [];
    if (parsed.babysitter_base_fee !== undefined) {
      updates.push({
        key: "babysitter_base_fee",
        value: String(parsed.babysitter_base_fee),
      });
    }
    if (parsed.babysitter_meal_fee !== undefined) {
      updates.push({
        key: "babysitter_meal_fee",
        value: String(parsed.babysitter_meal_fee),
      });
    }

    for (const u of updates) {
      await db
        .insert(appSettings)
        .values({ key: u.key, value: u.value, updatedAt: new Date() })
        .onConflictDoUpdate({
          target: appSettings.key,
          set: { value: u.value, updatedAt: new Date() },
        });
    }

    const rows = await db.select().from(appSettings);
    const map = new Map(rows.map((r) => [r.key, r.value]));

    return NextResponse.json({
      babysitter_base_fee: Number(map.get("babysitter_base_fee") ?? "50000"),
      babysitter_meal_fee: Number(map.get("babysitter_meal_fee") ?? "30000"),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

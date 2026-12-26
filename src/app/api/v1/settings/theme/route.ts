import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { appSettings } from "@/db/schema";
import { handleApiError, readJsonBody } from "@/lib/api-response";
import { requireSession } from "@/lib/auth";
import { getThemeSettingKey, resolveThemeId, THEME_IDS } from "@/lib/theme";

const updateThemeSchema = z.object({
  theme: z.enum(THEME_IDS, {
    error: "Tông màu không hợp lệ",
  }),
});

export async function GET() {
  try {
    const session = await requireSession();
    const settingKey = getThemeSettingKey(session.userId);
    const [row] = await db
      .select({ value: appSettings.value })
      .from(appSettings)
      .where(eq(appSettings.key, settingKey))
      .limit(1);

    return NextResponse.json({
      theme: resolveThemeId(row?.value),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(request: Request) {
  try {
    const session = await requireSession();
    const body = await readJsonBody(request);
    const { theme } = updateThemeSchema.parse(body);
    const settingKey = getThemeSettingKey(session.userId);

    await db
      .insert(appSettings)
      .values({ key: settingKey, value: theme, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: appSettings.key,
        set: { value: theme, updatedAt: new Date() },
      });

    return NextResponse.json({ theme });
  } catch (err) {
    return handleApiError(err);
  }
}

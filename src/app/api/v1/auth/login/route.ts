import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { appSettings, users } from "@/db/schema";
import { ApiError, handleApiError, readJsonBody } from "@/lib/api-response";
import { setSessionCookie, signSession } from "@/lib/auth";
import {
  checkLoginRateLimit,
  clearLoginFailures,
  recordLoginFailure,
} from "@/lib/rate-limit";
import { getThemeSettingKey, resolveThemeId } from "@/lib/theme";

const loginSchema = z.object({
  username: z.string().trim().min(1, "Vui lòng chọn tài khoản"),
  password: z.string().min(1, "Vui lòng nhập mật khẩu"),
});

function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

export async function POST(request: Request) {
  try {
    const body = await readJsonBody(request);
    const { username, password } = loginSchema.parse(body);
    const normalizedUser = username.toLowerCase();
    const rateKey = `${getClientIp(request)}:${normalizedUser}`;

    const limit = checkLoginRateLimit(rateKey);
    if (!limit.allowed) {
      return NextResponse.json(
        {
          error: {
            code: "TOO_MANY_REQUESTS",
            message: `Thử đăng nhập quá nhiều lần. Vui lòng thử lại sau ${Math.ceil(limit.retryAfterSeconds / 60)} phút`,
            details: { retry_after_seconds: limit.retryAfterSeconds },
          },
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(limit.retryAfterSeconds),
            "Cache-Control": "private, no-store, max-age=0",
          },
        }
      );
    }

    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.username, normalizedUser))
      .limit(1);

    if (!user) {
      recordLoginFailure(rateKey);
      throw new ApiError(401, "INVALID_CREDENTIALS", "Tài khoản hoặc mật khẩu không đúng");
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      recordLoginFailure(rateKey);
      throw new ApiError(401, "INVALID_CREDENTIALS", "Tài khoản hoặc mật khẩu không đúng");
    }

    clearLoginFailures(rateKey);

    const [themeRow] = await db
      .select({ value: appSettings.value })
      .from(appSettings)
      .where(eq(appSettings.key, getThemeSettingKey(user.id)))
      .limit(1);

    const token = await signSession({
      userId: user.id,
      username: user.username,
      displayName: user.displayName,
      role: user.role,
      defaultEntity: user.defaultEntity,
    });

    const res = NextResponse.json({
      user: {
        id: user.id,
        username: user.username,
        display_name: user.displayName,
        role: user.role,
        default_entity: user.defaultEntity,
        theme: resolveThemeId(themeRow?.value),
      },
    });
    setSessionCookie(res, token);
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}

import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { users } from "@/db/schema";
import { ApiError, handleApiError, readJsonBody } from "@/lib/api-response";
import { setSessionCookie, signSession } from "@/lib/auth";

const loginSchema = z.object({
  username: z.string().trim().min(1, "Vui lòng chọn tài khoản"),
  password: z.string().min(1, "Vui lòng nhập mật khẩu"),
});

export async function POST(request: Request) {
  try {
    const body = await readJsonBody(request);
    const { username, password } = loginSchema.parse(body);

    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.username, username.toLowerCase()))
      .limit(1);

    if (!user) {
      throw new ApiError(401, "INVALID_CREDENTIALS", "Tài khoản hoặc mật khẩu không đúng");
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      throw new ApiError(401, "INVALID_CREDENTIALS", "Tài khoản hoặc mật khẩu không đúng");
    }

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
      },
    });
    setSessionCookie(res, token);
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}

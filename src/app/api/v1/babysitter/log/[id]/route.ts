import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { babysitterLogs } from "@/db/schema";
import { ApiError, handleApiError } from "@/lib/api-response";
import { requireSession } from "@/lib/auth";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireSession();
    const { id: idStr } = await context.params;
    const id = Number(idStr);
    if (!Number.isInteger(id) || id <= 0) {
      throw new ApiError(400, "INVALID_ID", "ID chấm công không hợp lệ");
    }

    const [existing] = await db
      .select()
      .from(babysitterLogs)
      .where(eq(babysitterLogs.id, id))
      .limit(1);

    if (!existing) {
      throw new ApiError(404, "NOT_FOUND", "Không tìm thấy ngày chấm công");
    }
    if (existing.isSettled) {
      throw new ApiError(400, "ALREADY_SETTLED", "Ngày đã chốt thanh toán, không thể xóa");
    }

    await db.delete(babysitterLogs).where(eq(babysitterLogs.id, id));
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    return handleApiError(err);
  }
}

import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { parseDateYMD } from "./domain/date";

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details: Record<string, unknown>;

  constructor(
    status: number,
    code: string,
    message: string,
    details: Record<string, unknown> = {}
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function jsonError(
  status: number,
  code: string,
  message: string,
  details: Record<string, unknown> = {}
): NextResponse {
  return NextResponse.json(
    {
      error: {
        code,
        message,
        details,
      },
    },
    { status }
  );
}

export async function readJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new ApiError(400, "INVALID_JSON", "Dữ liệu gửi lên không đúng định dạng JSON");
  }
}

export function parseMonthParam(raw: string | null, fallback: string): string {
  const value = raw?.trim() || fallback;
  const match = /^(\d{4})-(\d{2})$/.exec(value);
  const monthNum = match ? Number(match[2]) : 0;
  if (!match || monthNum < 1 || monthNum > 12) {
    throw new ApiError(400, "VALIDATION_ERROR", "Tham số tháng phải có định dạng YYYY-MM");
  }
  return value;
}

export function parseDateParam(raw: string, fieldLabel = "Ngày"): string {
  const value = raw.trim();
  try {
    parseDateYMD(value);
    return value;
  } catch {
    throw new ApiError(
      400,
      "VALIDATION_ERROR",
      `${fieldLabel} không hợp lệ (cần đúng lịch và định dạng YYYY-MM-DD)`
    );
  }
}

export function handleApiError(err: unknown): NextResponse {
  if (err instanceof ApiError) {
    return jsonError(err.status, err.code, err.message, err.details);
  }

  if (err instanceof ZodError) {
    return jsonError(400, "VALIDATION_ERROR", err.issues[0]?.message ?? "Dữ liệu không hợp lệ", {
      issues: err.issues,
    });
  }

  const cause = (err as { cause?: unknown })?.cause;
  const pgSource = cause && typeof cause === "object" ? cause : err;
  const pgErr = pgSource as { code?: string; message?: string; detail?: string; name?: string };

  if (pgErr?.code === "23505") {
    return jsonError(409, "CONFLICT", "Dữ liệu đã tồn tại", { detail: pgErr.detail });
  }
  if (pgErr?.code === "23503") {
    return jsonError(400, "REFERENCE_ERROR", "Tham chiếu dữ liệu không tồn tại", {
      detail: pgErr.detail,
    });
  }
  if (pgErr?.code === "23514") {
    return jsonError(400, "CONSTRAINT_ERROR", "Dữ liệu vi phạm ràng buộc hệ thống", {
      detail: pgErr.detail,
    });
  }
  if (pgErr?.code === "22007" || pgErr?.code === "22008" || pgErr?.code === "22P02") {
    return jsonError(400, "VALIDATION_ERROR", "Định dạng ngày hoặc tham số không hợp lệ");
  }

  console.error("Unhandled API error:", err);

  const rawMsg =
    pgErr?.message || (err instanceof Error ? err.message : String(err ?? ""));
  const lowerMsg = rawMsg.toLowerCase();
  const errCode =
    pgErr?.code ||
    pgErr?.name ||
    (err instanceof Error ? err.name : "UNKNOWN");

  if (
    pgErr?.code === "53300" ||
    lowerMsg.includes("emaxconnsession") ||
    lowerMsg.includes("max clients reached") ||
    lowerMsg.includes("maxclients") ||
    lowerMsg.includes("too many clients")
  ) {
    return jsonError(
      503,
      "DB_POOL_EXHAUSTED",
      "Kết nối CSDL đang quá tải, vui lòng thử lại sau vài giây",
      { errCode }
    );
  }

  if (
    lowerMsg.includes("timeout") ||
    lowerMsg.includes("etimedout") ||
    lowerMsg.includes("econnrefused") ||
    lowerMsg.includes("enotfound") ||
    lowerMsg.includes("connection terminated")
  ) {
    return jsonError(
      503,
      "DB_CONNECTION_ERROR",
      `Không kết nối được CSDL (${errCode})`,
      { errCode }
    );
  }

  // Strip potential connection URLs before surfacing a short diagnostic summary
  const safeMsg = rawMsg
    .replace(/postgres(?:ql)?:\/\/[^\s]+/gi, "[db-url]")
    .slice(0, 120)
    .trim();

  return jsonError(
    500,
    "INTERNAL_ERROR",
    safeMsg ? `Lỗi máy chủ (${errCode}): ${safeMsg}` : `Lỗi máy chủ (${errCode})`,
    { errCode }
  );
}

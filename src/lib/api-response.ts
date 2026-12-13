import { NextResponse } from "next/server";
import { ZodError } from "zod";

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

export function handleApiError(err: unknown): NextResponse {
  if (err instanceof ApiError) {
    return jsonError(err.status, err.code, err.message, err.details);
  }

  if (err instanceof ZodError) {
    return jsonError(400, "VALIDATION_ERROR", err.issues[0]?.message ?? "Dữ liệu không hợp lệ", {
      issues: err.issues,
    });
  }

  const pgErr = err as { code?: string; message?: string; detail?: string };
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

  console.error("Unhandled API error:", err);
  return jsonError(500, "INTERNAL_ERROR", "Đã có lỗi xảy ra ở máy chủ");
}

"use client";

import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";
import { formatVND } from "@/lib/domain/date";

export interface DuplicateExistingInfo {
  id: number;
  amount: number;
  category_name: string;
  created_by: string;
  created_at: string;
  note: string | null;
}

export function DuplicateDialog({
  open,
  message,
  existing,
  loading,
  onCancel,
  onConfirmForce,
}: {
  open: boolean;
  message: string;
  existing: DuplicateExistingInfo | null;
  loading: boolean;
  onCancel: () => void;
  onConfirmForce: () => void;
}) {
  useEffect(() => {
    if (!open || loading) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, loading, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-backdrop p-4 sm:items-center"
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) onCancel();
      }}
    >
      <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-5 shadow-xl">
        <div className="mb-3 flex items-start gap-3">
          <div className="rounded-full bg-warn-pill-bg p-2 text-warn-muted">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-ink">Nghi ngờ nhập trùng</h3>
            <p className="mt-1 text-sm text-ink-secondary">{message}</p>
          </div>
        </div>

        {existing ? (
          <div className="mb-4 rounded-xl border border-warn-border bg-warn-bg p-3 text-xs text-ink-secondary">
            <div className="flex items-center justify-between font-semibold">
              <span className="text-ink">{existing.category_name}</span>
              <span className="text-expense">{formatVND(existing.amount)}</span>
            </div>
            <div className="mt-1 text-ink-muted">
              Người nhập: {existing.created_by} · Lúc {existing.created_at.slice(11, 16)}
            </div>
            {existing.note ? <div className="mt-1 italic">“{existing.note}”</div> : null}
          </div>
        ) : null}

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="rounded-xl border border-line bg-surface px-4 py-3 text-sm font-semibold text-ink-secondary hover:bg-surface-subtle"
          >
            Hủy, không lưu
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirmForce}
            className="rounded-xl bg-amber-600 px-4 py-3 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
          >
            {loading ? "Đang lưu..." : "Vẫn lưu thêm"}
          </button>
        </div>
      </div>
    </div>
  );
}

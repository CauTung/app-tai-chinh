"use client";

import React from "react";
import { X } from "lucide-react";
import { formatVND } from "@/lib/domain/date";

export function computeActualAmount(rawDigits: string, multiplierEnabled: boolean): number {
  const cleaned = rawDigits.replace(/\D/g, "");
  if (!cleaned) return 0;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return multiplierEnabled ? num * 1000 : num;
}

export function AmountInput({
  value,
  onChange,
  multiplier,
  onToggleMultiplier,
  label = "Số tiền",
  placeholder = "45",
  autoFocus = false,
  tone = "neutral",
}: {
  value: string;
  onChange: (next: string) => void;
  multiplier: boolean;
  onToggleMultiplier: () => void;
  label?: string;
  placeholder?: string;
  autoFocus?: boolean;
  tone?: "neutral" | "expense" | "income";
}) {
  const actualAmount = computeActualAmount(value, multiplier);

  const ringClass =
    tone === "expense"
      ? "focus-within:border-expense focus-within:ring-expense/20"
      : tone === "income"
        ? "focus-within:border-income focus-within:ring-income/20"
        : "focus-within:border-accent-ring focus-within:ring-accent-ring/20";

  return (
    <div className="rounded-2xl border border-line bg-surface p-3.5 shadow-xs">
      <div className="mb-1.5 flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
          {label}
        </span>
        <button
          type="button"
          onClick={onToggleMultiplier}
          className={`rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${
            multiplier
              ? "bg-accent-solid text-accent-fg"
              : "bg-surface-muted text-ink-secondary hover:bg-surface-track"
          }`}
        >
          {multiplier ? "Đang bật x1.000đ" : "Nhập nguyên số (đ)"}
        </button>
      </div>

      <div
        className={`flex items-baseline gap-2 rounded-xl border border-line bg-surface-subtle px-3 py-2 focus-within:ring-4 ${ringClass}`}
      >
        <input
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoFocus={autoFocus}
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, ""))}
          placeholder={placeholder}
          className="w-full bg-transparent text-2xl font-bold tracking-tight text-ink outline-none placeholder:text-ink-faint"
        />
        {value ? (
          <button
            type="button"
            onClick={() => onChange("")}
            aria-label="Xóa số tiền"
            className="shrink-0 rounded-full p-1 text-ink-faint hover:bg-surface-muted hover:text-ink-secondary"
          >
            <X className="h-4 w-4" />
          </button>
        ) : null}
        <span className="shrink-0 text-sm font-semibold text-ink-muted">
          {multiplier ? "nghìn" : "đ"}
        </span>
      </div>

      <div className="mt-2 flex items-center justify-between text-xs">
        <span className="text-ink-faint">Số tiền ghi sổ:</span>
        <span
          className={`font-mono text-sm font-bold ${
            actualAmount > 0
              ? tone === "expense"
                ? "text-expense"
                : tone === "income"
                  ? "text-income"
                  : "text-accent"
              : "text-ink-faint"
          }`}
        >
          {formatVND(actualAmount)}
        </span>
      </div>
    </div>
  );
}

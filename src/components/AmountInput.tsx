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
      ? "focus-within:border-rose-500 focus-within:ring-rose-500/20"
      : tone === "income"
        ? "focus-within:border-teal-600 focus-within:ring-teal-600/20"
        : "focus-within:border-teal-600 focus-within:ring-teal-600/20";

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
      <div className="mb-1.5 flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          {label}
        </span>
        <button
          type="button"
          onClick={onToggleMultiplier}
          className={`rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${
            multiplier
              ? "bg-teal-700 text-white"
              : "bg-slate-100 text-slate-600 hover:bg-slate-200"
          }`}
        >
          {multiplier ? "Đang bật x1.000đ" : "Nhập nguyên số (đ)"}
        </button>
      </div>

      <div
        className={`flex items-baseline gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 focus-within:ring-4 ${ringClass}`}
      >
        <input
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoFocus={autoFocus}
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, ""))}
          placeholder={placeholder}
          className="w-full bg-transparent text-2xl font-bold tracking-tight text-slate-900 outline-none placeholder:text-slate-300"
        />
        {value ? (
          <button
            type="button"
            onClick={() => onChange("")}
            aria-label="Xóa số tiền"
            className="shrink-0 rounded-full p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        ) : null}
        <span className="shrink-0 text-sm font-semibold text-slate-500">
          {multiplier ? "nghìn" : "đ"}
        </span>
      </div>

      <div className="mt-2 flex items-center justify-between text-xs">
        <span className="text-slate-400">Số tiền ghi sổ:</span>
        <span
          className={`font-mono text-sm font-bold ${
            actualAmount > 0
              ? tone === "expense"
                ? "text-rose-600"
                : "text-teal-700"
              : "text-slate-400"
          }`}
        >
          {formatVND(actualAmount)}
        </span>
      </div>
    </div>
  );
}

"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, ChevronDown, ChevronUp } from "lucide-react";
import { AmountInput, computeActualAmount } from "@/components/AmountInput";
import { AppShell } from "@/components/AppShell";
import { useToast } from "@/components/ToastProvider";
import { apiFetch } from "@/lib/client-api";
import { formatVND, getTodayVN } from "@/lib/domain/date";
import type { BootstrapResponse } from "@/lib/types";

export default function ShiftClosePage() {
  const { showToast } = useToast();
  const [userDisplay, setUserDisplay] = useState<string>("");
  const [entity, setEntity] = useState<"shop1" | "shop2">("shop1");
  const [txnDate, setTxnDate] = useState(() => getTodayVN());

  const [cashDigits, setCashDigits] = useState("");
  const [bankDigits, setBankDigits] = useState("");
  const [multiplier, setMultiplier] = useState(true);

  const [showBreakdown, setShowBreakdown] = useState(false);
  const [nailDigits, setNailDigits] = useState("");
  const [lashDigits, setLashDigits] = useState("");
  const [washDigits, setWashDigits] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [lastResult, setLastResult] = useState<{
    total_revenue: number;
    created_transaction_ids: number[];
  } | null>(null);

  useEffect(() => {
    apiFetch<BootstrapResponse>("/api/v1/bootstrap")
      .then((res) => setUserDisplay(res.user.display_name))
      .catch(() => undefined);
  }, []);

  const cashAmount = computeActualAmount(cashDigits, multiplier);
  const bankAmount = computeActualAmount(bankDigits, multiplier);
  const totalRevenue = cashAmount + bankAmount;

  const nailAmount = computeActualAmount(nailDigits, multiplier);
  const lashAmount = computeActualAmount(lashDigits, multiplier);
  const washAmount = computeActualAmount(washDigits, multiplier);
  const breakdownTotal = nailAmount + lashAmount + washAmount;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (totalRevenue <= 0) {
      showToast("Vui lòng nhập doanh thu Tiền mặt hoặc Chuyển khoản", "error");
      return;
    }

    setSubmitting(true);
    try {
      const hasBreakdown = breakdownTotal > 0;
      const res = await apiFetch<{
        total_revenue: number;
        created_transaction_ids: number[];
      }>("/api/v1/shift-close", {
        method: "POST",
        body: JSON.stringify({
          txn_date: txnDate,
          entity,
          cash_amount: cashAmount,
          bank_amount: bankAmount,
          service_breakdown: hasBreakdown
            ? { nail: nailAmount, lash: lashAmount, wash: washAmount }
            : null,
          note: note.trim() || null,
        }),
      });
      setLastResult(res);
      setCashDigits("");
      setBankDigits("");
      setNailDigits("");
      setLashDigits("");
      setWashDigits("");
      setNote("");
      showToast(`Đã chốt ca ${entity === "shop1" ? "Tiệm 1" : "Tiệm 2"}: ${formatVND(res.total_revenue)}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Chốt ca thất bại", "error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell title="Chốt ca cuối ngày" userDisplayName={userDisplay}>
      <form onSubmit={handleSubmit} className="space-y-3.5">
        {/* Shop + date selector */}
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { key: "shop1", label: "Tiệm 1 (Tại nhà)" },
                { key: "shop2", label: "Tiệm 2" },
              ] as const
            ).map((s) => (
              <button
                key={s.key}
                type="button"
                onClick={() => setEntity(s.key)}
                className={`rounded-xl border py-3 text-sm font-bold transition-all ${
                  entity === s.key
                    ? "border-teal-700 bg-teal-700 text-white shadow-xs"
                    : "border-slate-200 bg-slate-50 text-slate-700"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          <div className="mt-3">
            <label className="mb-1 block text-xs font-semibold text-slate-500">Ngày chốt ca</label>
            <input
              type="date"
              value={txnDate}
              onChange={(e) => setTxnDate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900 outline-none focus:border-teal-600"
            />
          </div>
        </div>

        {/* Cash & Bank inputs */}
        <AmountInput
          label="Doanh thu Tiền mặt"
          value={cashDigits}
          onChange={setCashDigits}
          multiplier={multiplier}
          onToggleMultiplier={() => setMultiplier((m) => !m)}
          tone="income"
          placeholder={multiplier ? "1200" : "1200000"}
        />

        <AmountInput
          label="Doanh thu Chuyển khoản"
          value={bankDigits}
          onChange={setBankDigits}
          multiplier={multiplier}
          onToggleMultiplier={() => setMultiplier((m) => !m)}
          tone="income"
          placeholder={multiplier ? "2350" : "2350000"}
        />

        {/* Total summary */}
        <div className="flex items-center justify-between rounded-2xl bg-teal-700 px-4 py-3.5 text-white shadow-sm">
          <span className="text-sm font-semibold">Tổng doanh thu ca</span>
          <span className="font-mono text-xl font-bold">{formatVND(totalRevenue)}</span>
        </div>

        {/* Optional service breakdown */}
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <button
            type="button"
            onClick={() => setShowBreakdown((v) => !v)}
            className="flex w-full items-center justify-between text-left text-xs font-semibold text-slate-600"
          >
            <span>Tách ước lượng Móng / Mi / Gội (tùy chọn)</span>
            {showBreakdown ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>

          {showBreakdown ? (
            <div className="mt-3 space-y-2.5 border-t border-slate-100 pt-3">
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: "Móng", val: nailDigits, set: setNailDigits },
                  { label: "Mi", val: lashDigits, set: setLashDigits },
                  { label: "Gội", val: washDigits, set: setWashDigits },
                ].map((item) => (
                  <div key={item.label}>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      {item.label} {multiplier ? "(k)" : "(đ)"}
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={item.val}
                      onChange={(e) => item.set(e.target.value.replace(/\D/g, ""))}
                      placeholder="0"
                      className="w-full rounded-xl border border-slate-200 px-2.5 py-2 font-semibold text-slate-900 outline-none focus:border-teal-600"
                    />
                  </div>
                ))}
              </div>
              {breakdownTotal > 0 ? (
                <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs">
                  <span className="text-slate-500">Tổng ước lượng mảng:</span>
                  <span
                    className={`font-semibold ${
                      totalRevenue > 0 && Math.abs(breakdownTotal - totalRevenue) > 50000
                        ? "text-amber-600"
                        : "text-slate-700"
                    }`}
                  >
                    {formatVND(breakdownTotal)}
                  </span>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <label className="mb-1 block text-xs font-semibold text-slate-500">Ghi chú ca</label>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="VD: Cuối tuần đông khách..."
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900 outline-none focus:border-teal-600"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-2xl bg-teal-700 py-4 text-base font-bold text-white shadow-sm hover:bg-teal-800 disabled:opacity-60"
        >
          {submitting ? "Đang chốt ca..." : "Chốt ca & Ghi doanh thu"}
        </button>

        {lastResult ? (
          <div className="flex items-center gap-2.5 rounded-2xl border border-teal-200 bg-teal-50 p-3.5 text-xs text-teal-900">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-teal-700" />
            <div>
              <div className="font-bold">
                Đã ghi nhận {formatVND(lastResult.total_revenue)}
              </div>
              <div className="text-teal-700">
                Tạo {lastResult.created_transaction_ids.length} giao dịch doanh thu (Mã:{" "}
                {lastResult.created_transaction_ids.join(", ")})
              </div>
            </div>
          </div>
        ) : null}
      </form>
    </AppShell>
  );
}

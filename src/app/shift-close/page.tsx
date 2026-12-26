"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, ChevronDown, ChevronUp, Pencil } from "lucide-react";
import { AmountInput, computeActualAmount } from "@/components/AmountInput";
import { AppShell } from "@/components/AppShell";
import { EditTransactionSheet } from "@/components/EditTransactionSheet";
import { useToast } from "@/components/ToastProvider";
import { apiFetch } from "@/lib/client-api";
import { formatVND, getTodayVN } from "@/lib/domain/date";
import {
  ENTITY_LABELS,
  type BootstrapResponse,
  type CategoryDTO,
  type TransactionItemDTO,
} from "@/lib/types";

export default function ShiftClosePage() {
  const { showToast } = useToast();
  const [userDisplay, setUserDisplay] = useState<string>("");
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [entity, setEntity] = useState<"shop1" | "shop2">("shop1");
  const [txnDate, setTxnDate] = useState(() => getTodayVN());
  const isCustomDateRef = useRef(false);

  const [cashDigits, setCashDigits] = useState("");
  const [bankDigits, setBankDigits] = useState("");
  const [multiplier, setMultiplier] = useState(true);

  const [showBreakdown, setShowBreakdown] = useState(false);
  const [nailDigits, setNailDigits] = useState("");
  const [lashDigits, setLashDigits] = useState("");
  const [washDigits, setWashDigits] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [dayShifts, setDayShifts] = useState<TransactionItemDTO[]>([]);
  const [loadingShifts, setLoadingShifts] = useState(true);
  const [editingTxn, setEditingTxn] = useState<TransactionItemDTO | null>(null);
  const [lastResult, setLastResult] = useState<{
    total_revenue: number;
    created_transaction_ids: number[];
  } | null>(null);

  useEffect(() => {
    apiFetch<BootstrapResponse>("/api/v1/bootstrap?lite=1")
      .then((res) => {
        setUserDisplay(res.user.display_name);
        setCategories(res.categories);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible" && !isCustomDateRef.current) {
        setTxnDate(getTodayVN());
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, []);

  const loadDayShifts = useCallback(async (targetDate: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) {
      setDayShifts([]);
      setLoadingShifts(false);
      return;
    }
    try {
      const res = await apiFetch<{ items: TransactionItemDTO[] }>(
        `/api/v1/transactions?source=shift_close&txn_date=${targetDate}&limit=20`
      );
      setDayShifts(res.items);
    } catch {
      setDayShifts([]);
    } finally {
      setLoadingShifts(false);
    }
  }, []);

  useEffect(() => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(txnDate)) {
      return;
    }
    let active = true;
    apiFetch<{ items: TransactionItemDTO[] }>(
      `/api/v1/transactions?source=shift_close&txn_date=${txnDate}&limit=20`
    )
      .then((res) => {
        if (active) setDayShifts(res.items);
      })
      .catch(() => {
        if (active) setDayShifts([]);
      })
      .finally(() => {
        if (active) setLoadingShifts(false);
      });
    return () => {
      active = false;
    };
  }, [txnDate]);

  const selectedShopClosedTotal = useMemo(
    () =>
      dayShifts
        .filter((s) => s.entity === entity)
        .reduce((sum, s) => sum + s.amount, 0),
    [dayShifts, entity]
  );

  const cashAmount = computeActualAmount(cashDigits, multiplier);
  const bankAmount = computeActualAmount(bankDigits, multiplier);
  const totalRevenue = cashAmount + bankAmount;

  const nailAmount = computeActualAmount(nailDigits, multiplier);
  const lashAmount = computeActualAmount(lashDigits, multiplier);
  const washAmount = computeActualAmount(washDigits, multiplier);
  const breakdownTotal = nailAmount + lashAmount + washAmount;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(txnDate)) {
      showToast("Vui lòng chọn ngày chốt ca hợp lệ", "error");
      return;
    }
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
      void loadDayShifts(txnDate);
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
        <div className="rounded-2xl border border-line bg-surface p-3.5 shadow-xs">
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
                    ? "border-accent-solid bg-accent-solid text-accent-fg shadow-xs"
                    : "border-line bg-surface-subtle text-ink-secondary"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          <div className="mt-3">
            <label className="mb-1 block text-xs font-semibold text-ink-muted">Ngày chốt ca</label>
            <input
              type="date"
              value={txnDate}
              onChange={(e) => {
                const next = e.target.value;
                const valid = /^\d{4}-\d{2}-\d{2}$/.test(next);
                isCustomDateRef.current = valid && next !== getTodayVN();
                if (!valid) {
                  setDayShifts([]);
                  setLoadingShifts(false);
                } else {
                  setLoadingShifts(true);
                }
                setTxnDate(next);
              }}
              className="w-full rounded-xl border border-line bg-surface-subtle px-3 py-2 text-ink outline-none focus:border-accent-ring focus:bg-surface"
            />
          </div>

          {selectedShopClosedTotal > 0 ? (
            <div className="mt-2.5 rounded-xl border border-warn-border bg-warn-bg px-3 py-2 text-xs text-warn-text">
              {entity === "shop1" ? "Tiệm 1" : "Tiệm 2"} đã chốt{" "}
              <span className="font-mono font-bold">{formatVND(selectedShopClosedTotal)}</span>{" "}
              trong ngày {txnDate} (kiểm tra danh sách bên dưới trước khi chốt thêm).
            </div>
          ) : null}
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
        <div className="theme-hero-card flex items-center justify-between rounded-2xl px-4 py-3.5 shadow-sm">
          <span className="text-sm font-semibold">Tổng doanh thu ca</span>
          <span className="font-mono text-xl font-bold">{formatVND(totalRevenue)}</span>
        </div>

        {/* Optional service breakdown */}
        <div className="rounded-2xl border border-line bg-surface p-3.5 shadow-xs">
          <button
            type="button"
            onClick={() => setShowBreakdown((v) => !v)}
            className="flex w-full items-center justify-between text-left text-xs font-semibold text-ink-secondary"
          >
            <span>Tách ước lượng Móng / Mi / Gội (tùy chọn)</span>
            {showBreakdown ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>

          {showBreakdown ? (
            <div className="mt-3 space-y-2.5 border-t border-line-subtle pt-3">
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: "Móng", val: nailDigits, set: setNailDigits },
                  { label: "Mi", val: lashDigits, set: setLashDigits },
                  { label: "Gội", val: washDigits, set: setWashDigits },
                ].map((item) => (
                  <div key={item.label}>
                    <label className="mb-1 block text-xs font-semibold text-ink-secondary">
                      {item.label} {multiplier ? "(k)" : "(đ)"}
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={item.val}
                      onChange={(e) => item.set(e.target.value.replace(/\D/g, ""))}
                      placeholder="0"
                      className="w-full rounded-xl border border-line bg-surface-subtle px-2.5 py-2 font-semibold text-ink outline-none focus:border-accent-ring focus:bg-surface"
                    />
                  </div>
                ))}
              </div>
              {breakdownTotal > 0 ? (
                <div className="rounded-xl bg-surface-subtle px-3 py-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-ink-muted">Tổng ước lượng mảng:</span>
                    <span
                      className={`font-semibold ${
                        totalRevenue > 0 && Math.abs(breakdownTotal - totalRevenue) > 50000
                          ? "text-warn-muted"
                          : "text-ink-secondary"
                      }`}
                    >
                      {formatVND(breakdownTotal)}
                    </span>
                  </div>
                  {totalRevenue > 0 && Math.abs(breakdownTotal - totalRevenue) > 50000 ? (
                    <div className="mt-1 text-[11px] text-warn-muted">
                      {breakdownTotal < totalRevenue
                        ? `Còn thiếu ${formatVND(totalRevenue - breakdownTotal)} so với tổng doanh thu ca`
                        : `Vượt ${formatVND(breakdownTotal - totalRevenue)} so với tổng doanh thu ca`}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="rounded-2xl border border-line bg-surface p-3.5 shadow-xs">
          <label className="mb-1 block text-xs font-semibold text-ink-muted">Ghi chú ca</label>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="VD: Cuối tuần đông khách..."
            className="w-full rounded-xl border border-line bg-surface-subtle px-3 py-2 text-ink outline-none placeholder:text-ink-faint focus:border-accent-ring focus:bg-surface"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-2xl bg-accent-solid py-4 text-base font-bold text-accent-fg shadow-sm hover:bg-accent-solid-hover disabled:opacity-60"
        >
          {submitting ? "Đang chốt ca..." : "Chốt ca & Ghi doanh thu"}
        </button>

        {lastResult ? (
          <div className="flex items-center gap-2.5 rounded-2xl border border-accent-soft-border bg-accent-soft p-3.5 text-xs text-accent-soft-fg">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-accent" />
            <div>
              <div className="font-bold">
                Đã ghi nhận {formatVND(lastResult.total_revenue)}
              </div>
              <div className="opacity-90">
                Tạo {lastResult.created_transaction_ids.length} giao dịch doanh thu (Mã:{" "}
                {lastResult.created_transaction_ids.join(", ")})
              </div>
            </div>
          </div>
        ) : null}

        {/* Shifts already closed on selected date */}
        <section className="rounded-2xl border border-line bg-surface p-3.5 shadow-xs">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wide text-ink-muted">
              Đã chốt ngày {txnDate}
            </h2>
            <span className="text-[11px] text-ink-faint">Chạm để sửa / xóa</span>
          </div>

          {loadingShifts ? (
            <div className="h-12 animate-pulse rounded-xl bg-surface-muted" />
          ) : dayShifts.length === 0 ? (
            <p className="py-3 text-center text-xs text-ink-faint">
              Chưa có ca nào được chốt trong ngày này.
            </p>
          ) : (
            <div className="divide-y divide-line-subtle">
              {dayShifts.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setEditingTxn(s)}
                  className="flex w-full items-center justify-between gap-2 py-2.5 text-left hover:bg-surface-subtle"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-ink">
                      {ENTITY_LABELS[s.entity]} ·{" "}
                      {s.payment_method === "cash" ? "Tiền mặt" : "Chuyển khoản"}
                    </div>
                    <div className="truncate text-[11px] text-ink-muted">
                      {s.created_by}
                      {s.note ? ` · ${s.note}` : ""}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="font-mono text-xs font-bold text-income">
                      +{formatVND(s.amount)}
                    </span>
                    <Pencil className="h-3.5 w-3.5 text-ink-faint" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      </form>

      <EditTransactionSheet
        transaction={editingTxn}
        categories={categories}
        onClose={() => setEditingTxn(null)}
        onSaved={() => void loadDayShifts(txnDate)}
      />
    </AppShell>
  );
}

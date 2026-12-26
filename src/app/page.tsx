"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Pencil, RefreshCw, Sparkles } from "lucide-react";
import { AmountInput, computeActualAmount } from "@/components/AmountInput";
import { AppShell } from "@/components/AppShell";
import { CategoryIcon } from "@/components/CategoryIcon";
import {
  DuplicateDialog,
  type DuplicateExistingInfo,
} from "@/components/DuplicateDialog";
import { EditTransactionSheet } from "@/components/EditTransactionSheet";
import { TransactionLedgerSheet } from "@/components/TransactionLedgerSheet";
import { useToast } from "@/components/ToastProvider";
import { ApiClientError, apiFetch } from "@/lib/client-api";
import { formatVND, getTodayVN } from "@/lib/domain/date";
import {
  ENTITY_BADGE_CLASSES,
  ENTITY_LABELS,
  type BootstrapResponse,
  type CategoryDTO,
  type EntityType,
  type PaymentMethod,
  type TransactionItemDTO,
  type TransactionType,
} from "@/lib/types";

export default function QuickEntryPage() {
  const { showToast } = useToast();
  const [bootstrap, setBootstrap] = useState<BootstrapResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [type, setType] = useState<TransactionType>("expense");
  const [rawDigits, setRawDigits] = useState("");
  const [multiplier, setMultiplier] = useState(true);
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [entity, setEntity] = useState<EntityType>("family");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const hasTouchedPaymentRef = useRef(false);
  const [amortizeMonths, setAmortizeMonths] = useState(1);
  const [txnDate, setTxnDate] = useState(() => getTodayVN());
  const isCustomDateRef = useRef(false);
  const [note, setNote] = useState("");

  const [showAllCats, setShowAllCats] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [dupState, setDupState] = useState<{
    open: boolean;
    message: string;
    existing: DuplicateExistingInfo | null;
  }>({ open: false, message: "", existing: null });

  const [editingTxn, setEditingTxn] = useState<TransactionItemDTO | null>(null);
  const [ledgerOpen, setLedgerOpen] = useState(false);
  const [ledgerRefreshKey, setLedgerRefreshKey] = useState(0);

  // Auto-refresh date after midnight when PWA resumes from background
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible" && !isCustomDateRef.current) {
        setTxnDate(getTodayVN());
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, []);

  function handleSelectPaymentMethod(nextMethod: PaymentMethod) {
    hasTouchedPaymentRef.current = true;
    setPaymentMethod(nextMethod);
    try {
      window.localStorage.setItem("fam_last_payment_method", nextMethod);
    } catch {
      // ignore storage errors
    }
  }

  const loadBootstrap = useCallback(async () => {
    setLoadError(null);
    try {
      const data = await apiFetch<BootstrapResponse>("/api/v1/bootstrap");
      setBootstrap(data);
      // Pre-select first active expense category if none selected
      setSelectedCategoryId((prev) => {
        if (prev !== null) return prev;
        const firstExp = data.categories.find(
          (c) => c.type === "expense" && c.is_active !== false
        );
        if (firstExp) {
          setEntity(firstExp.default_entity);
          setAmortizeMonths(firstExp.default_amortize_months);
          return firstExp.id;
        }
        return null;
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Không thể tải dữ liệu";
      setLoadError(msg);
      showToast(msg, "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    let active = true;
    apiFetch<BootstrapResponse>("/api/v1/bootstrap")
      .then((data) => {
        if (!active) return;
        setLoadError(null);
        setBootstrap(data);
        if (!hasTouchedPaymentRef.current) {
          try {
            const savedMethod = window.localStorage.getItem("fam_last_payment_method");
            if (savedMethod === "cash" || savedMethod === "bank") {
              setPaymentMethod(savedMethod);
            }
          } catch {
            // ignore storage errors
          }
        }
        setSelectedCategoryId((prev) => {
          if (prev !== null) return prev;
          const firstExp = data.categories.find(
            (c) => c.type === "expense" && c.is_active !== false
          );
          if (firstExp) {
            setEntity(firstExp.default_entity);
            setAmortizeMonths(firstExp.default_amortize_months);
            return firstExp.id;
          }
          return null;
        });
      })
      .catch((err) => {
        if (!active) return;
        const msg = err instanceof Error ? err.message : "Không thể tải dữ liệu";
        setLoadError(msg);
        showToast(msg, "error");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [showToast]);

  const categoriesForType = useMemo(() => {
    if (!bootstrap || type === "transfer") return [];
    return bootstrap.categories.filter((c) => c.type === type && c.is_active !== false);
  }, [bootstrap, type]);

  const visibleCategories = useMemo(() => {
    if (showAllCats || categoriesForType.length <= 10) return categoriesForType;
    const top10 = categoriesForType.slice(0, 10);
    if (selectedCategoryId && !top10.some((c) => c.id === selectedCategoryId)) {
      const sel = categoriesForType.find((c) => c.id === selectedCategoryId);
      if (sel) return [...top10.slice(0, 9), sel];
    }
    return top10;
  }, [categoriesForType, showAllCats, selectedCategoryId]);

  const selectedCategory: CategoryDTO | null = useMemo(() => {
    if (type === "transfer" || !bootstrap) return null;
    return bootstrap.categories.find((c) => c.id === selectedCategoryId) ?? null;
  }, [bootstrap, selectedCategoryId, type]);

  function handleSelectType(nextType: TransactionType) {
    setType(nextType);
    if (nextType === "transfer") {
      setSelectedCategoryId(null);
      setEntity("family");
      setAmortizeMonths(1);
      return;
    }
    const list =
      bootstrap?.categories.filter((c) => c.type === nextType && c.is_active !== false) ?? [];
    const first = list[0];
    if (first) {
      setSelectedCategoryId(first.id);
      setEntity(first.default_entity);
      setAmortizeMonths(first.default_amortize_months);
    }
  }

  function handleSelectCategory(cat: CategoryDTO) {
    setSelectedCategoryId(cat.id);
    setEntity(cat.default_entity);
    setAmortizeMonths(cat.default_amortize_months);
  }

  async function submitTransaction(force = false) {
    const amount = computeActualAmount(rawDigits, multiplier);
    if (amount <= 0) {
      showToast("Vui lòng nhập số tiền lớn hơn 0", "error");
      return;
    }
    if (type !== "transfer" && !selectedCategoryId) {
      showToast("Vui lòng chọn danh mục", "error");
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{
        recent_today: TransactionItemDTO[];
      }>("/api/v1/transactions", {
        method: "POST",
        body: JSON.stringify({
          txn_date: txnDate,
          type,
          entity,
          category_id: type === "transfer" ? null : selectedCategoryId,
          amount,
          payment_method: paymentMethod,
          amortize_months: type === "transfer" ? 1 : amortizeMonths,
          note: note.trim() || null,
          force,
        }),
      });

      setBootstrap((prev) => (prev ? { ...prev, recent_today: res.recent_today } : prev));
      setRawDigits("");
      setNote("");
      setDupState({ open: false, message: "", existing: null });
      showToast(`Đã lưu ${formatVND(amount)}`);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 409 && err.code === "DUPLICATE_SUSPECTED") {
        setDupState({
          open: true,
          message: err.message,
          existing: (err.details?.existing_transaction as DuplicateExistingInfo) ?? null,
        });
      } else {
        showToast(err instanceof Error ? err.message : "Lỗi khi lưu giao dịch", "error");
      }
    } finally {
      setSubmitting(false);
    }
  }

  const allocationPreviewText = useMemo(() => {
    if (type === "transfer") return "Chuyển nội bộ (không tính P&L)";
    if (entity === "shared" && selectedCategory?.allocation_rule) {
      const r = selectedCategory.allocation_rule;
      const parts = [
        r.shop1_pct > 0 ? `T1 ${r.shop1_pct}%` : null,
        r.shop2_pct > 0 ? `T2 ${r.shop2_pct}%` : null,
        r.family_pct > 0 ? `Nhà ${r.family_pct}%` : null,
      ].filter(Boolean);
      return `Chia ${parts.join(" · ")}${amortizeMonths > 1 ? ` · ${amortizeMonths} tháng` : ""}`;
    }
    return `${ENTITY_LABELS[entity]}${amortizeMonths > 1 ? ` · Chia ${amortizeMonths} tháng` : ""}`;
  }, [type, entity, selectedCategory, amortizeMonths]);

  const todayVN = getTodayVN();
  const hasCustomAdvanced = txnDate !== todayVN || amortizeMonths > 1;

  return (
    <AppShell title="Nhập nhanh" userDisplayName={bootstrap?.user.display_name}>
      <div className="space-y-3.5">
        {loadError && !bootstrap ? (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs text-rose-800">
            <span>{loadError}</span>
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                void loadBootstrap();
              }}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 font-bold text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Thử lại
            </button>
          </div>
        ) : null}

        {/* Type switcher */}
        <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-slate-200/70 p-1">
          {[
            { key: "expense" as const, label: "Chi tiền" },
            { key: "income" as const, label: "Thu tiền" },
            { key: "transfer" as const, label: "Chuyển nội bộ" },
          ].map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => handleSelectType(item.key)}
              className={`rounded-xl py-2 text-xs font-bold transition-all ${
                type === item.key
                  ? item.key === "expense"
                    ? "bg-rose-600 text-white shadow-xs"
                    : item.key === "income"
                      ? "bg-teal-700 text-white shadow-xs"
                      : "bg-slate-800 text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Amount input */}
        <AmountInput
          value={rawDigits}
          onChange={setRawDigits}
          multiplier={multiplier}
          onToggleMultiplier={() => setMultiplier((m) => !m)}
          tone={type === "expense" ? "expense" : type === "income" ? "income" : "neutral"}
          placeholder={multiplier ? "45" : "45000"}
        />

        {/* Smart categories */}
        {type !== "transfer" ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Danh mục
              </span>
              {categoriesForType.length > 10 ? (
                <button
                  type="button"
                  onClick={() => setShowAllCats((v) => !v)}
                  className="text-xs font-semibold text-teal-700 hover:underline"
                >
                  {showAllCats ? "Thu gọn" : `Xem tất cả (${categoriesForType.length})`}
                </button>
              ) : null}
            </div>

            {loading ? (
              <div className="grid grid-cols-2 gap-2">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="h-12 animate-pulse rounded-xl bg-slate-100" />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {visibleCategories.map((cat) => {
                  const active = cat.id === selectedCategoryId;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => handleSelectCategory(cat)}
                      className={`flex items-center gap-2 rounded-xl border px-2.5 py-2.5 text-left transition-all ${
                        active
                          ? "border-teal-700 bg-teal-50 text-teal-900 ring-2 ring-teal-700/15"
                          : "border-slate-200 bg-slate-50/50 text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                          active ? "bg-teal-700 text-white" : "bg-white text-slate-500"
                        }`}
                      >
                        <CategoryIcon name={cat.icon} className="h-4 w-4" />
                      </span>
                      <span className="line-clamp-2 text-xs font-semibold leading-tight">
                        {cat.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Quick shop picker when category applies to either shop */}
            {selectedCategory?.ask_shop_picker ? (
              <div className="mt-3 rounded-xl border border-teal-200 bg-teal-50/70 p-2.5">
                <div className="mb-1.5 text-[11px] font-semibold text-teal-800">
                  Khoản này của tiệm nào?
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(["shop1", "shop2"] as const).map((shopKey) => (
                    <button
                      key={shopKey}
                      type="button"
                      onClick={() => setEntity(shopKey)}
                      className={`rounded-lg py-2 text-xs font-bold transition-all ${
                        entity === shopKey
                          ? "bg-teal-700 text-white shadow-xs"
                          : "bg-white text-slate-700 border border-teal-200"
                      }`}
                    >
                      {shopKey === "shop1" ? "Tiệm 1 (Tại nhà)" : ENTITY_LABELS[shopKey]}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {/* Allocation preview pill */}
            <div className="mt-2.5 flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs">
              <span className="flex items-center gap-1.5 font-medium text-slate-600">
                <Sparkles className="h-3.5 w-3.5 text-teal-600" />
                Phân bổ:
              </span>
              <span className="font-semibold text-slate-800">{allocationPreviewText}</span>
            </div>
          </div>
        ) : null}

        {/* Payment method quick toggle + Quick note + Advanced options */}
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { key: "cash", label: "Tiền mặt" },
                { key: "bank", label: "Chuyển khoản" },
              ] as const
            ).map((pm) => (
              <button
                key={pm.key}
                type="button"
                onClick={() => handleSelectPaymentMethod(pm.key)}
                className={`rounded-xl border py-2.5 text-xs font-bold transition-colors ${
                  paymentMethod === pm.key
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-slate-50 text-slate-600"
                }`}
              >
                {pm.label}
              </button>
            ))}
          </div>

          <div className="mt-2.5">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={500}
              placeholder="Ghi chú nhanh (VD: thịt cá, sơn móng, tiền điện...)"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-slate-900 outline-none placeholder:text-slate-400 focus:border-teal-600 focus:bg-white"
            />
          </div>

          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="mt-2 flex w-full items-center justify-between gap-2 rounded-xl px-1 py-1 text-xs font-semibold text-slate-500 hover:text-slate-800"
          >
            <div className="flex flex-wrap items-center gap-1.5 text-left">
              <span>Tùy chọn thêm</span>
              {hasCustomAdvanced ? (
                <>
                  {txnDate !== todayVN ? (
                    <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                      Ngày {txnDate.slice(8, 10)}/{txnDate.slice(5, 7)}
                    </span>
                  ) : null}
                  {amortizeMonths > 1 ? (
                    <span className="rounded-md bg-teal-100 px-1.5 py-0.5 text-[10px] font-bold text-teal-800">
                      Chia {amortizeMonths}T
                    </span>
                  ) : null}
                </>
              ) : (
                <span className="font-normal text-slate-400">(ngày, chia tháng, đổi giỏ)</span>
              )}
            </div>
            {showAdvanced ? <ChevronUp className="h-4 w-4 shrink-0" /> : <ChevronDown className="h-4 w-4 shrink-0" />}
          </button>

          {showAdvanced ? (
            <div className="mt-3 space-y-3 border-t border-slate-100 pt-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Ngày giao dịch
                  </label>
                  <input
                    type="date"
                    value={txnDate}
                    onChange={(e) => {
                      const next = e.target.value;
                      setTxnDate(next);
                      isCustomDateRef.current = Boolean(next) && next !== getTodayVN();
                    }}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900 outline-none focus:border-teal-600"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Đổi giỏ thực thể
                  </label>
                  <select
                    value={entity}
                    onChange={(e) => setEntity(e.target.value as EntityType)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900 outline-none focus:border-teal-600"
                  >
                    {(Object.keys(ENTITY_LABELS) as EntityType[]).map((k) => (
                      <option
                        key={k}
                        value={k}
                        disabled={k === "shared" && !selectedCategory?.allocation_rule}
                      >
                        {ENTITY_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {type !== "transfer" ? (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Phân bổ P&L cho nhiều tháng (1–24)
                  </label>
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 6, 12].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setAmortizeMonths(m)}
                        className={`flex-1 rounded-xl border py-2 text-xs font-semibold ${
                          amortizeMonths === m
                            ? "border-teal-700 bg-teal-700 text-white"
                            : "border-slate-200 bg-slate-50 text-slate-700"
                        }`}
                      >
                        {m}T
                      </button>
                    ))}
                    <input
                      type="number"
                      min={1}
                      max={24}
                      aria-label="Số tháng phân bổ tùy chỉnh"
                      value={amortizeMonths}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        if (Number.isInteger(v) && v >= 1 && v <= 24) setAmortizeMonths(v);
                      }}
                      className="w-14 rounded-xl border border-slate-200 px-2 py-2 text-center text-xs font-bold text-slate-900 outline-none focus:border-teal-600"
                    />
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Save button */}
        <button
          type="button"
          disabled={submitting}
          onClick={() => submitTransaction(false)}
          className={`w-full rounded-2xl py-4 text-base font-bold text-white shadow-sm transition-all active:scale-[0.99] disabled:opacity-60 ${
            type === "expense"
              ? "bg-rose-600 hover:bg-rose-700"
              : type === "income"
                ? "bg-teal-700 hover:bg-teal-800"
                : "bg-slate-800 hover:bg-slate-900"
          }`}
        >
          {submitting ? "Đang lưu..." : "Lưu giao dịch"}
        </button>

        {/* Recent 5 transactions today */}
        <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500">
              5 giao dịch gần nhất hôm nay
            </h2>
            <button
              type="button"
              onClick={() => setLedgerOpen(true)}
              className="text-xs font-semibold text-teal-700 hover:underline"
            >
              Xem sổ tháng →
            </button>
          </div>

          {!bootstrap || bootstrap.recent_today.length === 0 ? (
            <p className="py-4 text-center text-xs text-slate-400">
              Hôm nay chưa có giao dịch nào.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {bootstrap.recent_today.map((txn) => (
                <button
                  key={txn.id}
                  type="button"
                  onClick={() => setEditingTxn(txn)}
                  className="flex w-full items-center justify-between gap-3 py-2.5 text-left transition-colors hover:bg-slate-50"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                      <CategoryIcon name={txn.category_icon} className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-semibold text-slate-900">
                          {txn.category_name}
                        </span>
                        <span
                          className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${
                            ENTITY_BADGE_CLASSES[txn.entity]
                          }`}
                        >
                          {ENTITY_LABELS[txn.entity]}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-700">
                          {txn.created_by}
                        </span>
                        <span>· {txn.payment_method === "cash" ? "TM" : "CK"}</span>
                        {txn.note ? <span className="truncate">· {txn.note}</span> : null}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span
                      className={`font-mono text-sm font-bold ${
                        txn.type === "income"
                          ? "text-teal-700"
                          : txn.type === "expense"
                            ? "text-rose-600"
                            : "text-slate-700"
                      }`}
                    >
                      {txn.type === "income" ? "+" : txn.type === "expense" ? "-" : ""}
                      {formatVND(txn.amount)}
                    </span>
                    <Pencil className="h-3.5 w-3.5 text-slate-300" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      <DuplicateDialog
        open={dupState.open}
        message={dupState.message}
        existing={dupState.existing}
        loading={submitting}
        onCancel={() => setDupState({ open: false, message: "", existing: null })}
        onConfirmForce={() => submitTransaction(true)}
      />

      <TransactionLedgerSheet
        open={ledgerOpen}
        refreshKey={ledgerRefreshKey}
        disableEscape={Boolean(editingTxn)}
        onClose={() => setLedgerOpen(false)}
        onSelectTransaction={(txn) => setEditingTxn(txn)}
      />

      <EditTransactionSheet
        transaction={editingTxn}
        categories={bootstrap?.categories ?? []}
        onClose={() => setEditingTxn(null)}
        onSaved={() => {
          void loadBootstrap();
          setLedgerRefreshKey((k) => k + 1);
        }}
      />
    </AppShell>
  );
}

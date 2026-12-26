"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Pencil,
  RefreshCw,
  Wallet,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { CategoryIcon } from "@/components/CategoryIcon";
import { EditTransactionSheet } from "@/components/EditTransactionSheet";
import { TransactionLedgerSheet } from "@/components/TransactionLedgerSheet";
import { useToast } from "@/components/ToastProvider";
import { apiFetch } from "@/lib/client-api";
import {
  formatCompactVND,
  formatVND,
  getCurrentMonthVN,
  getNextMonth,
  getPrevMonth,
} from "@/lib/domain/date";
import type {
  AllocatedEntityType,
  BootstrapResponse,
  CategoryDTO,
  TransactionItemDTO,
} from "@/lib/types";

interface DashboardData {
  month: string;
  summary: {
    total_business_profit: number;
    family_net_savings: number;
    prev_month_net_savings: number;
    mom_change_pct: number | null;
  };
  entities: {
    shop1: { income: number; expense: number; net_profit: number };
    shop2: { income: number; expense: number; net_profit: number };
    family: { income: number; expense: number; net_profit: number };
  };
  cashflow: {
    actual_in: number;
    actual_out: number;
    actual_net: number;
    by_method: { cash_net: number; bank_net: number };
  };
  reserve_fund: {
    total_required: number;
    items: Array<{
      recurring_rule_id: number;
      name: string;
      full_amount: number;
      next_due_date: string;
      reserved_so_far: number;
    }>;
  };
  top_expenses: {
    family: Array<{ category_id: number; name: string; amount: number }>;
    shops: Array<{ category_id: number; name: string; amount: number }>;
    shop1: Array<{ category_id: number; name: string; amount: number }>;
    shop2: Array<{ category_id: number; name: string; amount: number }>;
  };
}

export default function DashboardPage() {
  const { showToast } = useToast();
  const [month, setMonth] = useState(() => getCurrentMonthVN());
  const [data, setData] = useState<DashboardData | null>(null);
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [userDisplay, setUserDisplay] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [expenseTab, setExpenseTab] = useState<"family" | "shops" | "shop1" | "shop2">("family");

  const [drillEntity, setDrillEntity] = useState<AllocatedEntityType | null>(null);
  const [drillType, setDrillType] = useState<"all" | "income" | "expense">("all");
  const [drillItems, setDrillItems] = useState<TransactionItemDTO[]>([]);
  const [drillNextCursor, setDrillNextCursor] = useState<string | null>(null);
  const [drillLoading, setDrillLoading] = useState(false);
  const [drillLoadingMore, setDrillLoadingMore] = useState(false);
  const drillRequestIdRef = useRef(0);
  const [ledgerOpen, setLedgerOpen] = useState(false);
  const [ledgerRefreshKey, setLedgerRefreshKey] = useState(0);
  const [editingTxn, setEditingTxn] = useState<TransactionItemDTO | null>(null);

  const loadDashboard = useCallback(
    async (targetMonth: string) => {
      setLoading(true);
      setLoadError(null);
      try {
        const res = await apiFetch<DashboardData>(`/api/v1/dashboard?month=${targetMonth}`);
        setData(res);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Không thể tải báo cáo";
        setLoadError(msg);
        showToast(msg, "error");
      } finally {
        setLoading(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    apiFetch<BootstrapResponse>("/api/v1/bootstrap?lite=1")
      .then((b) => {
        setUserDisplay(b.user.display_name);
        setCategories(b.categories);
      })
      .catch(() => undefined);
  }, []);

  function changeMonth(updater: string | ((prev: string) => string)) {
    setLoading(true);
    setLoadError(null);
    setMonth(updater);
  }

  useEffect(() => {
    let active = true;
    apiFetch<DashboardData>(`/api/v1/dashboard?month=${month}`)
      .then((res) => {
        if (active) {
          setLoadError(null);
          setData(res);
        }
      })
      .catch((err) => {
        if (active) {
          const msg = err instanceof Error ? err.message : "Không thể tải báo cáo";
          setLoadError(msg);
          showToast(msg, "error");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [month, showToast]);

  useEffect(() => {
    if (!drillEntity) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !editingTxn) setDrillEntity(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drillEntity, editingTxn]);

  const fetchDrillDown = useCallback(
    async (
      entity: AllocatedEntityType,
      filterType: "all" | "income" | "expense",
      cursor: string | null,
      append: boolean
    ) => {
      const requestId = ++drillRequestIdRef.current;
      if (append) setDrillLoadingMore(true);
      else setDrillLoading(true);

      try {
        const params = new URLSearchParams({
          month,
          allocated_entity: entity,
          type: filterType,
          limit: "50",
        });
        if (cursor) params.set("cursor", cursor);
        const res = await apiFetch<{ items: TransactionItemDTO[]; next_cursor: string | null }>(
          `/api/v1/transactions?${params.toString()}`
        );
        if (requestId !== drillRequestIdRef.current) return;
        setDrillItems((prev) => (append ? [...prev, ...res.items] : res.items));
        setDrillNextCursor(res.next_cursor);
      } catch (err) {
        if (requestId !== drillRequestIdRef.current) return;
        showToast(err instanceof Error ? err.message : "Không thể tải chi tiết", "error");
      } finally {
        if (requestId === drillRequestIdRef.current) {
          setDrillLoading(false);
          setDrillLoadingMore(false);
        }
      }
    },
    [month, showToast]
  );

  function openDrillDown(entity: AllocatedEntityType) {
    setDrillEntity(entity);
    setDrillType("all");
    void fetchDrillDown(entity, "all", null, false);
  }

  function changeDrillType(nextType: "all" | "income" | "expense") {
    setDrillType(nextType);
    if (drillEntity) {
      void fetchDrillDown(drillEntity, nextType, null, false);
    }
  }

  const topList = data ? data.top_expenses[expenseTab] : [];
  const maxTopAmount = topList.length > 0 ? Math.max(...topList.map((i) => i.amount)) : 1;

  const [yearNum, monthNum] = month.split("-");

  return (
    <AppShell title="Báo cáo Lỗ / Lãi" userDisplayName={userDisplay}>
      <div className="space-y-3.5">
        {/* Month selector */}
        <div className="flex items-center justify-between rounded-2xl border border-line bg-surface px-3 py-2 shadow-xs">
          <button
            type="button"
            onClick={() => changeMonth((m) => getPrevMonth(m))}
            className="rounded-xl p-2 text-ink-secondary hover:bg-surface-muted"
            aria-label="Tháng trước"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          <div className="flex items-center gap-2">
            <label className="relative inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 hover:bg-surface-muted">
              <Calendar className="h-4 w-4 text-accent" />
              <span className="text-sm font-bold text-ink">
                Tháng {monthNum}/{yearNum}
              </span>
              <input
                type="month"
                value={month}
                onChange={(e) => e.target.value && changeMonth(e.target.value)}
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                aria-label="Chọn tháng bất kỳ"
              />
            </label>
            {month !== getCurrentMonthVN() ? (
              <button
                type="button"
                onClick={() => changeMonth(getCurrentMonthVN())}
                className="rounded-lg bg-accent-soft px-2 py-1 text-[11px] font-bold text-accent-soft-fg hover:bg-accent-soft-hover"
              >
                Tháng này
              </button>
            ) : null}
          </div>

          <button
            type="button"
            onClick={() => changeMonth((m) => getNextMonth(m))}
            className="rounded-xl p-2 text-ink-secondary hover:bg-surface-muted"
            aria-label="Tháng sau"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>

        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-28 animate-pulse rounded-2xl bg-surface-muted" />
            ))}
          </div>
        ) : !data ? (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-danger-border bg-danger-bg px-4 py-3 text-xs text-danger-text">
            <span>{loadError ?? "Không thể tải báo cáo"}</span>
            <button
              type="button"
              onClick={() => void loadDashboard(month)}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-expense-solid px-3 py-1.5 font-bold text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Thử lại
            </button>
          </div>
        ) : (
          <>
            {/* Block 1: Hero net savings */}
            <section className="theme-hero-card rounded-2xl p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="theme-hero-sub text-xs font-semibold uppercase tracking-wide">
                  Tích lũy ròng Gia đình
                </span>
                {data.summary.mom_change_pct !== null ? (
                  <span
                    className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-bold ${
                      data.summary.mom_change_pct >= 0
                        ? "bg-emerald-400/20 text-emerald-100"
                        : "bg-rose-400/25 text-rose-100"
                    }`}
                  >
                    {data.summary.mom_change_pct >= 0 ? (
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    ) : (
                      <ArrowDownRight className="h-3.5 w-3.5" />
                    )}
                    {Math.abs(data.summary.mom_change_pct)}% so tháng trước
                  </span>
                ) : null}
              </div>

              <div className="mt-2 font-mono text-3xl font-extrabold tracking-tight">
                {formatVND(data.summary.family_net_savings)}
              </div>

              <div className="theme-hero-sub mt-3 flex items-center justify-between border-t border-white/15 pt-2.5 text-xs">
                <span>Lãi kinh doanh tổng (T1 + T2):</span>
                <span className="font-mono font-bold text-white">
                  {formatVND(data.summary.total_business_profit)}
                </span>
              </div>
            </section>

            {/* Block 2: 3 P&L cards */}
            <section className="grid grid-cols-1 gap-2.5">
              {(
                [
                  {
                    key: "shop1" as const,
                    title: "Tiệm 1 (Tại nhà)",
                    sub: "Chạm để xem chi tiết phân bổ",
                    incomeLabel: "Thu",
                    expenseLabel: "Chi",
                    netLabel: "Lãi ròng",
                  },
                  {
                    key: "shop2" as const,
                    title: "Tiệm 2",
                    sub: "Chạm để xem chi tiết phân bổ",
                    incomeLabel: "Thu",
                    expenseLabel: "Chi",
                    netLabel: "Lãi ròng",
                  },
                  {
                    key: "family" as const,
                    title: "Gia đình",
                    sub: "Chạm để xem chi tiết phân bổ",
                    incomeLabel: "Lương & Thu",
                    expenseLabel: "Sinh hoạt",
                    netLabel: "Dư / Hụt",
                  },
                ] as const
              ).map((card) => {
                const stats = data.entities[card.key];
                return (
                  <button
                    key={card.key}
                    type="button"
                    onClick={() => openDrillDown(card.key)}
                    className="rounded-2xl border border-line bg-surface p-3.5 text-left shadow-xs transition-colors hover:border-accent-border-hover"
                  >
                    <div className="mb-2 flex items-center justify-between">
                      <div>
                        <h3 className="text-sm font-bold text-ink">{card.title}</h3>
                        <p className="text-[11px] text-ink-faint">{card.sub}</p>
                      </div>
                      <span
                        className={`font-mono text-base font-extrabold ${
                          stats.net_profit >= 0 ? "text-income" : "text-expense"
                        }`}
                      >
                        {stats.net_profit >= 0 ? "+" : ""}
                        {formatVND(stats.net_profit)}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 rounded-xl bg-surface-subtle px-3 py-2 text-xs">
                      <div>
                        <span className="text-ink-muted">{card.incomeLabel}: </span>
                        <span className="font-mono font-semibold text-income">
                          {formatCompactVND(stats.income)}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-ink-muted">{card.expenseLabel}: </span>
                        <span className="font-mono font-semibold text-expense">
                          {formatCompactVND(stats.expense)}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </section>

            {/* Block 3: Reserve fund & Actual cashflow */}
            <section className="space-y-2.5 rounded-2xl border border-line bg-surface p-3.5 shadow-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-ink-muted">
                  <Wallet className="h-4 w-4 text-accent" />
                  Dòng tiền thực trong tháng
                </div>
                <button
                  type="button"
                  onClick={() => setLedgerOpen(true)}
                  className="text-xs font-semibold text-accent hover:underline"
                >
                  Xem sổ giao dịch →
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-surface-subtle p-2">
                  <div className="text-[11px] text-ink-muted">Thực thu</div>
                  <div className="mt-0.5 font-mono text-xs font-bold text-income">
                    {formatCompactVND(data.cashflow.actual_in)}
                  </div>
                </div>
                <div className="rounded-xl bg-surface-subtle p-2">
                  <div className="text-[11px] text-ink-muted">Thực chi</div>
                  <div className="mt-0.5 font-mono text-xs font-bold text-expense">
                    {formatCompactVND(data.cashflow.actual_out)}
                  </div>
                </div>
                <div className="rounded-xl bg-surface-subtle p-2">
                  <div className="text-[11px] text-ink-muted">Ròng TM/CK</div>
                  <div className="mt-0.5 font-mono text-xs font-bold text-ink">
                    {formatCompactVND(data.cashflow.actual_net)}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs text-ink-secondary">
                <span>Tiền mặt ròng: {formatVND(data.cashflow.by_method.cash_net)}</span>
                <span>CK ròng: {formatVND(data.cashflow.by_method.bank_net)}</span>
              </div>

              {data.reserve_fund.items.length > 0 ? (
                <div className="rounded-xl border border-warn-border bg-warn-bg p-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-warn-text">
                      <AlertCircle className="h-4 w-4 text-warn-bar" />
                      Cần trích giữ cho kỳ đóng tới
                    </div>
                    <span className="font-mono text-sm font-extrabold text-warn-text">
                      {formatVND(data.reserve_fund.total_required)}
                    </span>
                  </div>

                  <div className="mt-2 space-y-2">
                    {data.reserve_fund.items.map((item) => {
                      const pct = Math.min(
                        100,
                        Math.round((item.reserved_so_far / item.full_amount) * 100)
                      );
                      return (
                        <div key={item.recurring_rule_id} className="text-xs text-warn-text">
                          <div className="flex items-center justify-between">
                            <span className="font-medium">{item.name}</span>
                            <span className="font-mono font-semibold">
                              {formatCompactVND(item.reserved_so_far)} /{" "}
                              {formatCompactVND(item.full_amount)}
                            </span>
                          </div>
                          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-warn-track">
                            <div
                              className="h-full rounded-full bg-warn-bar"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <div className="mt-0.5 text-[11px] text-warn-muted">
                            Kỳ đóng tới: {item.next_due_date}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </section>

            {/* Block 4: Top 5 expenses */}
            <section className="rounded-2xl border border-line bg-surface p-3.5 shadow-xs">
              <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wide text-ink-muted">
                Top 5 khoản chi lớn nhất
              </h3>

              <div className="mb-3 grid grid-cols-4 gap-1 rounded-xl bg-surface-muted p-1">
                {(
                  [
                    { key: "family", label: "Gia đình" },
                    { key: "shops", label: "2 Tiệm" },
                    { key: "shop1", label: "Tiệm 1" },
                    { key: "shop2", label: "Tiệm 2" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setExpenseTab(t.key)}
                    className={`rounded-lg py-1.5 text-[11px] font-bold ${
                      expenseTab === t.key
                        ? "bg-surface text-ink shadow-xs"
                        : "text-ink-muted"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {topList.length === 0 ? (
                <p className="py-4 text-center text-xs text-ink-faint">
                  Chưa có dữ liệu chi tiêu trong tháng này.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {topList.map((item) => {
                    const widthPct = Math.max(6, Math.round((item.amount / maxTopAmount) * 100));
                    return (
                      <div key={item.category_id}>
                        <div className="mb-1 flex items-center justify-between text-xs">
                          <span className="font-medium text-ink-secondary">{item.name}</span>
                          <span className="font-mono font-bold text-ink">
                            {formatVND(item.amount)}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-surface-muted">
                          <div
                            className="h-full rounded-full bg-expense-solid"
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </div>

      {/* Drill-down drawer for P&L card */}
      {drillEntity ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-backdrop sm:items-center"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrillEntity(null);
          }}
        >
          <div className="flex max-h-[85dvh] w-full max-w-md flex-col rounded-t-3xl border border-line bg-surface p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl sm:rounded-2xl">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-ink">
                  Chi tiết phân bổ:{" "}
                  {drillEntity === "shop1"
                    ? "Tiệm 1"
                    : drillEntity === "shop2"
                      ? "Tiệm 2"
                      : "Gia đình"}
                </h3>
                <p className="text-xs text-ink-muted">
                  Tháng {monthNum}/{yearNum} (tính theo bảng phân bổ P&L)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrillEntity(null)}
                className="rounded-full p-2 text-ink-faint hover:bg-surface-muted"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-2.5 grid grid-cols-3 gap-1 rounded-xl bg-surface-muted p-1">
              {(
                [
                  { key: "all", label: "Tất cả" },
                  { key: "expense", label: "Chi" },
                  { key: "income", label: "Thu" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => changeDrillType(tab.key)}
                  className={`rounded-lg py-1.5 text-xs font-bold ${
                    drillType === tab.key
                      ? "bg-surface text-ink shadow-xs"
                      : "text-ink-muted"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex-1 divide-y divide-line-subtle overflow-y-auto">
              {drillLoading ? (
                <p className="py-8 text-center text-xs text-ink-faint">Đang tải...</p>
              ) : drillItems.length === 0 ? (
                <p className="py-8 text-center text-xs text-ink-faint">
                  Chưa có khoản phân bổ nào trong tháng.
                </p>
              ) : (
                <>
                  {drillItems.map((item) => (
                    <button
                      key={`${item.id}-${item.txn_date}`}
                      type="button"
                      onClick={() => setEditingTxn(item)}
                      className="flex w-full items-center justify-between gap-2 py-2.5 text-left hover:bg-surface-subtle"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-muted text-ink-secondary">
                          <CategoryIcon name={item.category_icon} className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold text-ink">
                            {item.category_name}
                          </div>
                          <div className="truncate text-[11px] text-ink-muted">
                            {item.txn_date} · {item.created_by}
                            {item.pct_applied && item.pct_applied < 100
                              ? ` · Chia ${item.pct_applied}%`
                              : ""}
                            {item.amortize_months > 1
                              ? ` · Phân bổ ${item.amortize_months}T`
                              : ""}
                            {item.note ? ` · ${item.note}` : ""}
                          </div>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <span
                          className={`font-mono text-xs font-bold ${
                            item.type === "income" ? "text-income" : "text-expense"
                          }`}
                        >
                          {item.type === "income" ? "+" : "-"}
                          {formatVND(item.allocated_amount ?? item.amount)}
                        </span>
                        <Pencil className="h-3.5 w-3.5 text-ink-faint" />
                      </div>
                    </button>
                  ))}

                  {drillNextCursor ? (
                    <div className="pt-3 text-center">
                      <button
                        type="button"
                        disabled={drillLoadingMore}
                        onClick={() =>
                          void fetchDrillDown(drillEntity, drillType, drillNextCursor, true)
                        }
                        className="rounded-xl border border-line bg-surface-subtle px-4 py-2 text-xs font-semibold text-ink-secondary hover:bg-surface-muted disabled:opacity-60"
                      >
                        {drillLoadingMore ? "Đang tải thêm..." : "Xem thêm"}
                      </button>
                    </div>
                  ) : null}
                </>
              )}
            </div>
          </div>
        </div>
      ) : null}

      <TransactionLedgerSheet
        open={ledgerOpen}
        initialMonth={month}
        refreshKey={ledgerRefreshKey}
        disableEscape={Boolean(editingTxn)}
        onClose={() => setLedgerOpen(false)}
        onSelectTransaction={(txn) => setEditingTxn(txn)}
      />

      <EditTransactionSheet
        transaction={editingTxn}
        categories={categories}
        onClose={() => setEditingTxn(null)}
        onSaved={() => {
          void loadDashboard(month);
          if (drillEntity) void fetchDrillDown(drillEntity, drillType, null, false);
          setLedgerRefreshKey((k) => k + 1);
        }}
      />
    </AppShell>
  );
}

"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Wallet,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { CategoryIcon } from "@/components/CategoryIcon";
import { EditTransactionSheet } from "@/components/EditTransactionSheet";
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
  const [expenseTab, setExpenseTab] = useState<"family" | "shops" | "shop1" | "shop2">("family");

  const [drillEntity, setDrillEntity] = useState<AllocatedEntityType | null>(null);
  const [drillItems, setDrillItems] = useState<TransactionItemDTO[]>([]);
  const [drillLoading, setDrillLoading] = useState(false);
  const [editingTxn, setEditingTxn] = useState<TransactionItemDTO | null>(null);

  const loadDashboard = useCallback(
    async (targetMonth: string) => {
      setLoading(true);
      try {
        const res = await apiFetch<DashboardData>(`/api/v1/dashboard?month=${targetMonth}`);
        setData(res);
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Không thể tải báo cáo", "error");
      } finally {
        setLoading(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    apiFetch<BootstrapResponse>("/api/v1/bootstrap")
      .then((b) => {
        setUserDisplay(b.user.display_name);
        setCategories(b.categories);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    let active = true;
    apiFetch<DashboardData>(`/api/v1/dashboard?month=${month}`)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) showToast(err instanceof Error ? err.message : "Không thể tải báo cáo", "error");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [month, showToast]);

  async function openDrillDown(entity: AllocatedEntityType) {
    setDrillEntity(entity);
    setDrillLoading(true);
    try {
      const res = await apiFetch<{ items: TransactionItemDTO[] }>(
        `/api/v1/transactions?month=${month}&allocated_entity=${entity}&limit=50`
      );
      setDrillItems(res.items);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Không thể tải chi tiết", "error");
    } finally {
      setDrillLoading(false);
    }
  }

  const topList = data ? data.top_expenses[expenseTab] : [];
  const maxTopAmount = topList.length > 0 ? Math.max(...topList.map((i) => i.amount)) : 1;

  const [yearNum, monthNum] = month.split("-");

  return (
    <AppShell title="Báo cáo Lỗ / Lãi" userDisplayName={userDisplay}>
      <div className="space-y-3.5">
        {/* Month selector */}
        <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-3 py-2.5 shadow-xs">
          <button
            type="button"
            onClick={() => setMonth((m) => getPrevMonth(m))}
            className="rounded-xl p-2 text-slate-600 hover:bg-slate-100"
            aria-label="Tháng trước"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          <div className="flex items-center gap-2">
            <span className="text-sm font-bold text-slate-900">
              Tháng {monthNum}/{yearNum}
            </span>
            <input
              type="month"
              value={month}
              onChange={(e) => e.target.value && setMonth(e.target.value)}
              className="w-8 cursor-pointer opacity-60"
              aria-label="Chọn tháng bất kỳ"
            />
          </div>

          <button
            type="button"
            onClick={() => setMonth((m) => getNextMonth(m))}
            className="rounded-xl p-2 text-slate-600 hover:bg-slate-100"
            aria-label="Tháng sau"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>

        {loading || !data ? (
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-28 animate-pulse rounded-2xl bg-slate-200/70" />
            ))}
          </div>
        ) : (
          <>
            {/* Block 1: Hero net savings */}
            <section className="rounded-2xl bg-gradient-to-br from-teal-700 to-teal-900 p-4 text-white shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-teal-100">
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

              <div className="mt-3 flex items-center justify-between border-t border-white/15 pt-2.5 text-xs text-teal-100">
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
                    title: "Tiệm 1",
                    sub: "Chạm để xem chi tiết phân bổ",
                    incomeLabel: "Thu",
                    expenseLabel: "Chi",
                    netLabel: "Lãi ròng",
                  },
                  {
                    key: "shop2" as const,
                    title: "Tiệm 2 (Tại nhà)",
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
                    className="rounded-2xl border border-slate-200 bg-white p-3.5 text-left shadow-xs transition-colors hover:border-teal-300"
                  >
                    <div className="mb-2 flex items-center justify-between">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">{card.title}</h3>
                        <p className="text-[11px] text-slate-400">{card.sub}</p>
                      </div>
                      <span
                        className={`font-mono text-base font-extrabold ${
                          stats.net_profit >= 0 ? "text-teal-700" : "text-rose-600"
                        }`}
                      >
                        {stats.net_profit >= 0 ? "+" : ""}
                        {formatVND(stats.net_profit)}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs">
                      <div>
                        <span className="text-slate-500">{card.incomeLabel}: </span>
                        <span className="font-mono font-semibold text-teal-700">
                          {formatCompactVND(stats.income)}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-slate-500">{card.expenseLabel}: </span>
                        <span className="font-mono font-semibold text-rose-600">
                          {formatCompactVND(stats.expense)}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </section>

            {/* Block 3: Reserve fund & Actual cashflow */}
            <section className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500">
                <Wallet className="h-4 w-4 text-teal-700" />
                Dòng tiền thực trong tháng
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-slate-50 p-2">
                  <div className="text-[11px] text-slate-500">Thực thu</div>
                  <div className="mt-0.5 font-mono text-xs font-bold text-teal-700">
                    {formatCompactVND(data.cashflow.actual_in)}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 p-2">
                  <div className="text-[11px] text-slate-500">Thực chi</div>
                  <div className="mt-0.5 font-mono text-xs font-bold text-rose-600">
                    {formatCompactVND(data.cashflow.actual_out)}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 p-2">
                  <div className="text-[11px] text-slate-500">Ròng TM/CK</div>
                  <div className="mt-0.5 font-mono text-xs font-bold text-slate-900">
                    {formatCompactVND(data.cashflow.actual_net)}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs text-slate-600">
                <span>Tiền mặt ròng: {formatVND(data.cashflow.by_method.cash_net)}</span>
                <span>CK ròng: {formatVND(data.cashflow.by_method.bank_net)}</span>
              </div>

              {data.reserve_fund.items.length > 0 ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                      <AlertCircle className="h-4 w-4 text-amber-600" />
                      Cần trích giữ cho kỳ đóng tới
                    </div>
                    <span className="font-mono text-sm font-extrabold text-amber-800">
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
                        <div key={item.recurring_rule_id} className="text-xs text-amber-900">
                          <div className="flex items-center justify-between">
                            <span className="font-medium">{item.name}</span>
                            <span className="font-mono font-semibold">
                              {formatCompactVND(item.reserved_so_far)} /{" "}
                              {formatCompactVND(item.full_amount)}
                            </span>
                          </div>
                          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-amber-200/70">
                            <div
                              className="h-full rounded-full bg-amber-600"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <div className="mt-0.5 text-[11px] text-amber-700">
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
            <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
              <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                Top 5 khoản chi lớn nhất
              </h3>

              <div className="mb-3 grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1">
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
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-500"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {topList.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-400">
                  Chưa có dữ liệu chi tiêu trong tháng này.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {topList.map((item) => {
                    const widthPct = Math.max(6, Math.round((item.amount / maxTopAmount) * 100));
                    return (
                      <div key={item.category_id}>
                        <div className="mb-1 flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-700">{item.name}</span>
                          <span className="font-mono font-bold text-slate-900">
                            {formatVND(item.amount)}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-rose-500"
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
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 sm:items-center">
          <div className="flex max-h-[85dvh] w-full max-w-md flex-col rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-2xl">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Chi tiết phân bổ:{" "}
                  {drillEntity === "shop1"
                    ? "Tiệm 1"
                    : drillEntity === "shop2"
                      ? "Tiệm 2"
                      : "Gia đình"}
                </h3>
                <p className="text-xs text-slate-500">
                  Tháng {monthNum}/{yearNum} (tính theo bảng phân bổ P&L)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrillEntity(null)}
                className="rounded-full p-2 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {drillLoading ? (
                <p className="py-8 text-center text-xs text-slate-400">Đang tải...</p>
              ) : drillItems.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-400">
                  Chưa có khoản phân bổ nào trong tháng.
                </p>
              ) : (
                drillItems.map((item) => (
                  <button
                    key={`${item.id}-${item.txn_date}`}
                    type="button"
                    onClick={() => setEditingTxn(item)}
                    className="flex w-full items-center justify-between gap-2 py-2.5 text-left hover:bg-slate-50"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                        <CategoryIcon name={item.category_icon} className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold text-slate-900">
                          {item.category_name}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {item.txn_date} · {item.created_by}
                          {item.pct_applied && item.pct_applied < 100
                            ? ` · Chia ${item.pct_applied}%`
                            : ""}
                          {item.amortize_months > 1
                            ? ` · Phân bổ ${item.amortize_months}T`
                            : ""}
                        </div>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span
                        className={`font-mono text-xs font-bold ${
                          item.type === "income" ? "text-teal-700" : "text-rose-600"
                        }`}
                      >
                        {item.type === "income" ? "+" : "-"}
                        {formatVND(item.allocated_amount ?? item.amount)}
                      </span>
                      <Pencil className="h-3.5 w-3.5 text-slate-300" />
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      ) : null}

      <EditTransactionSheet
        transaction={editingTxn}
        categories={categories}
        onClose={() => setEditingTxn(null)}
        onSaved={() => {
          loadDashboard(month);
          if (drillEntity) openDrillDown(drillEntity);
        }}
      />
    </AppShell>
  );
}

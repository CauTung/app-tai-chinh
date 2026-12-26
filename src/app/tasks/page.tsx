"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarClock, CheckCircle2, RefreshCw, X } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { CategoryIcon } from "@/components/CategoryIcon";
import { useToast } from "@/components/ToastProvider";
import { ApiClientError, apiFetch } from "@/lib/client-api";
import { formatVND, getTodayVN } from "@/lib/domain/date";
import { ENTITY_LABELS, type EntityType, type PaymentMethod } from "@/lib/types";

interface RecurringItemDTO {
  id: number;
  name: string;
  type: "income" | "expense";
  entity: EntityType;
  category_id: number;
  category_name: string;
  category_icon: string;
  amount: number;
  payment_method: PaymentMethod;
  interval_months: number;
  amortize_months: number;
  day_of_month: number;
  next_due_date: string;
  status: "overdue" | "due_soon" | "upcoming";
}

export default function TasksPage() {
  const { showToast } = useToast();
  const [userDisplay, setUserDisplay] = useState("");
  const [recurring, setRecurring] = useState<RecurringItemDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Recurring confirm modal
  const [confirmItem, setConfirmItem] = useState<RecurringItemDTO | null>(null);
  const [confirmAmount, setConfirmAmount] = useState("");
  const [confirmDate, setConfirmDate] = useState(() => getTodayVN());
  const [confirmMethod, setConfirmMethod] = useState<PaymentMethod>("bank");
  const [confirmNote, setConfirmNote] = useState("");
  const [confirming, setConfirming] = useState(false);

  const loadAll = useCallback(async () => {
    setLoadError(null);
    try {
      const rec = await apiFetch<{ items: RecurringItemDTO[] }>("/api/v1/recurring");
      setRecurring(rec.items);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Không thể tải dữ liệu";
      setLoadError(msg);
      showToast(msg, "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    apiFetch<{ user: { display_name: string } }>("/api/v1/auth/me")
      .then((res) => setUserDisplay(res.user.display_name))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    let active = true;
    apiFetch<{ items: RecurringItemDTO[] }>("/api/v1/recurring")
      .then((rec) => {
        if (!active) return;
        setLoadError(null);
        setRecurring(rec.items);
      })
      .catch((err) => {
        if (active) {
          const msg = err instanceof Error ? err.message : "Không thể tải dữ liệu";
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
  }, [showToast]);

  useEffect(() => {
    if (!confirmItem) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !confirming) setConfirmItem(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirmItem, confirming]);

  const dueSummary = useMemo(() => {
    const dueItems = recurring.filter((r) => r.status === "overdue" || r.status === "due_soon");
    const dueExpenses = dueItems
      .filter((r) => r.type === "expense")
      .reduce((sum, r) => sum + r.amount, 0);
    return {
      count: dueItems.length,
      overdueCount: dueItems.filter((r) => r.status === "overdue").length,
      dueExpenses,
    };
  }, [recurring]);

  const parsedConfirmAmount = Number(confirmAmount.replace(/\D/g, "")) || 0;

  function openConfirmRecurring(item: RecurringItemDTO) {
    setConfirmItem(item);
    setConfirmAmount(String(item.amount));
    setConfirmDate(getTodayVN());
    setConfirmMethod(item.payment_method);
    setConfirmNote(item.name);
  }

  async function handleConfirmRecurring(e: React.FormEvent) {
    e.preventDefault();
    if (!confirmItem) return;
    const amount = Number(confirmAmount.replace(/\D/g, ""));
    if (!Number.isInteger(amount) || amount <= 0) {
      showToast("Số tiền phải lớn hơn 0", "error");
      return;
    }

    setConfirming(true);
    try {
      const res = await apiFetch<{ next_due_date: string }>(
        `/api/v1/recurring/${confirmItem.id}/confirm`,
        {
          method: "POST",
          body: JSON.stringify({
            txn_date: confirmDate,
            expected_next_due_date: confirmItem.next_due_date,
            amount,
            payment_method: confirmMethod,
            note: confirmNote.trim() || confirmItem.name,
          }),
        }
      );
      setConfirmItem(null);
      showToast(`Đã ghi sổ! Kỳ tiếp theo: ${res.next_due_date}`);
      await loadAll();
    } catch (err) {
      if (err instanceof ApiClientError && err.code === "ALREADY_CONFIRMED") {
        setConfirmItem(null);
        showToast(err.message, "info");
        await loadAll();
      } else {
        showToast(err instanceof Error ? err.message : "Không thể xác nhận", "error");
      }
    } finally {
      setConfirming(false);
    }
  }

  return (
    <AppShell title="Khoản định kỳ" userDisplayName={userDisplay}>
      <div className="space-y-4">
        {/* Recurring list */}
        <section className="rounded-2xl border border-line bg-surface p-4 shadow-xs">
          <div className="mb-3 flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <CalendarClock className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-ink">Khoản thu / chi định kỳ</h2>
              <p className="text-[11px] text-ink-muted">
                Xác nhận 1 chạm khi đến kỳ (có thể sửa số tiền thực tế)
              </p>
            </div>
          </div>

          {dueSummary.count > 0 ? (
            <div className="mb-3 flex items-center justify-between rounded-xl border border-warn-border bg-warn-bg px-3 py-2 text-xs text-warn-text">
              <span>
                {dueSummary.overdueCount > 0
                  ? `${dueSummary.overdueCount} khoản quá hạn · `
                  : ""}
                {dueSummary.count} khoản cần xử lý
              </span>
              {dueSummary.dueExpenses > 0 ? (
                <span className="font-mono font-bold text-expense">
                  Chi: {formatVND(dueSummary.dueExpenses)}
                </span>
              ) : null}
            </div>
          ) : null}

          {loading ? (
            <div className="space-y-2">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="h-16 animate-pulse rounded-xl bg-surface-muted" />
              ))}
            </div>
          ) : loadError && recurring.length === 0 ? (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-danger-border bg-danger-bg px-3 py-2.5 text-xs text-danger-text">
              <span>{loadError}</span>
              <button
                type="button"
                onClick={() => {
                  setLoading(true);
                  void loadAll();
                }}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-expense-solid px-2.5 py-1.5 font-bold text-white"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Thử lại
              </button>
            </div>
          ) : recurring.length === 0 ? (
            <p className="py-4 text-center text-xs text-ink-faint">
              Chưa có khoản định kỳ nào. Thêm trong mục Cài đặt.
            </p>
          ) : (
            <div className="space-y-2.5">
              {recurring.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-line bg-surface-subtle p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface text-ink-secondary shadow-2xs">
                        <CategoryIcon name={item.category_icon} className="h-4 w-4" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-ink">{item.name}</div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-ink-muted">
                          <span>{ENTITY_LABELS[item.entity]}</span>
                          <span>· Kỳ tới: {item.next_due_date}</span>
                          {item.interval_months > 1 ? (
                            <span>· {item.interval_months} tháng/lần</span>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        item.status === "overdue"
                          ? "bg-danger-pill-bg text-danger-pill-text"
                          : item.status === "due_soon"
                            ? "bg-warn-pill-bg text-warn-pill-text"
                            : "bg-surface-muted text-ink-secondary"
                      }`}
                    >
                      {item.status === "overdue"
                        ? "Quá hạn"
                        : item.status === "due_soon"
                          ? "Sắp đến"
                          : "Sắp tới"}
                    </span>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between border-t border-line-subtle pt-2">
                    <span
                      className={`font-mono text-sm font-extrabold ${
                        item.type === "income" ? "text-income" : "text-expense"
                      }`}
                    >
                      {item.type === "income" ? "+" : "-"}
                      {formatVND(item.amount)}
                    </span>

                    <button
                      type="button"
                      onClick={() => openConfirmRecurring(item)}
                      className="inline-flex items-center gap-1 rounded-xl bg-accent-solid px-3 py-1.5 text-xs font-bold text-accent-fg hover:bg-accent-solid-hover"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Xác nhận đã {item.type === "income" ? "thu" : "chi"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Confirm recurring modal */}
      {confirmItem ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-backdrop sm:items-center"
          onClick={(e) => {
            if (e.target === e.currentTarget && !confirming) setConfirmItem(null);
          }}
        >
          <div className="w-full max-w-md rounded-t-3xl border border-line bg-surface p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl sm:rounded-2xl">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-ink">Xác nhận khoản định kỳ</h3>
                <p className="text-xs text-ink-muted">{confirmItem.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setConfirmItem(null)}
                className="rounded-full p-2 text-ink-faint hover:bg-surface-muted"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmRecurring} className="space-y-3">
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-semibold text-ink-secondary">
                    Số tiền thực tế (VNĐ)
                  </label>
                  <span className="font-mono text-xs font-bold text-accent">
                    {formatVND(parsedConfirmAmount)}
                  </span>
                </div>
                <input
                  type="text"
                  inputMode="numeric"
                  value={confirmAmount}
                  onChange={(e) => setConfirmAmount(e.target.value.replace(/\D/g, ""))}
                  className="w-full rounded-xl border border-line bg-surface-subtle px-3 py-2.5 font-bold text-ink outline-none focus:border-accent-ring focus:bg-surface"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-ink-secondary">Ngày</label>
                  <input
                    type="date"
                    value={confirmDate}
                    onChange={(e) => setConfirmDate(e.target.value)}
                    className="w-full rounded-xl border border-line bg-surface-subtle px-3 py-2 text-ink outline-none focus:border-accent-ring focus:bg-surface"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-ink-secondary">
                    Phương thức
                  </label>
                  <select
                    value={confirmMethod}
                    onChange={(e) => setConfirmMethod(e.target.value as PaymentMethod)}
                    className="w-full rounded-xl border border-line bg-surface-subtle px-3 py-2 text-ink outline-none focus:border-accent-ring focus:bg-surface"
                  >
                    <option value="bank">Chuyển khoản</option>
                    <option value="cash">Tiền mặt</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-ink-secondary">Ghi chú</label>
                <input
                  type="text"
                  value={confirmNote}
                  onChange={(e) => setConfirmNote(e.target.value)}
                  className="w-full rounded-xl border border-line bg-surface-subtle px-3 py-2 text-ink outline-none focus:border-accent-ring focus:bg-surface"
                />
              </div>

              <button
                type="submit"
                disabled={confirming}
                className="w-full rounded-xl bg-accent-solid py-3.5 text-sm font-bold text-accent-fg hover:bg-accent-solid-hover disabled:opacity-60"
              >
                {confirming ? "Đang lưu..." : "Ghi sổ & Đẩy kỳ tiếp theo"}
              </button>
            </form>
          </div>
        </div>
      ) : null}
    </AppShell>
  );
}

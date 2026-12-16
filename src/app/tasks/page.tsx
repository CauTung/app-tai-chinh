"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CalendarClock, CheckCircle2, X } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { CategoryIcon } from "@/components/CategoryIcon";
import { useToast } from "@/components/ToastProvider";
import { apiFetch } from "@/lib/client-api";
import { formatVND, getTodayVN } from "@/lib/domain/date";
import { ENTITY_LABELS, type BootstrapResponse, type EntityType, type PaymentMethod } from "@/lib/types";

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

  // Recurring confirm modal
  const [confirmItem, setConfirmItem] = useState<RecurringItemDTO | null>(null);
  const [confirmAmount, setConfirmAmount] = useState("");
  const [confirmDate, setConfirmDate] = useState(() => getTodayVN());
  const [confirmMethod, setConfirmMethod] = useState<PaymentMethod>("bank");
  const [confirmNote, setConfirmNote] = useState("");
  const [confirming, setConfirming] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const rec = await apiFetch<{ items: RecurringItemDTO[] }>("/api/v1/recurring");
      setRecurring(rec.items);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Không thể tải dữ liệu", "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    apiFetch<BootstrapResponse>("/api/v1/bootstrap")
      .then((b) => setUserDisplay(b.user.display_name))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    let active = true;
    apiFetch<{ items: RecurringItemDTO[] }>("/api/v1/recurring")
      .then((rec) => {
        if (!active) return;
        setRecurring(rec.items);
      })
      .catch((err) => {
        if (active) showToast(err instanceof Error ? err.message : "Không thể tải dữ liệu", "error");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [showToast]);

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
      showToast(err instanceof Error ? err.message : "Không thể xác nhận", "error");
    } finally {
      setConfirming(false);
    }
  }

  return (
    <AppShell title="Khoản định kỳ" userDisplayName={userDisplay}>
      <div className="space-y-4">
        {/* Recurring list */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="mb-3 flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
              <CalendarClock className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Khoản thu / chi định kỳ</h2>
              <p className="text-[11px] text-slate-500">
                Xác nhận 1 chạm khi đến kỳ (có thể sửa số tiền thực tế)
              </p>
            </div>
          </div>

          {loading ? (
            <div className="space-y-2">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="h-16 animate-pulse rounded-xl bg-slate-100" />
              ))}
            </div>
          ) : recurring.length === 0 ? (
            <p className="py-4 text-center text-xs text-slate-400">
              Chưa có khoản định kỳ nào. Thêm trong mục Cài đặt.
            </p>
          ) : (
            <div className="space-y-2.5">
              {recurring.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/50 p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-slate-600 shadow-2xs">
                        <CategoryIcon name={item.category_icon} className="h-4 w-4" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-slate-900">{item.name}</div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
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
                          ? "bg-rose-100 text-rose-700"
                          : item.status === "due_soon"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {item.status === "overdue"
                        ? "Quá hạn"
                        : item.status === "due_soon"
                          ? "Sắp đến"
                          : "Sắp tới"}
                    </span>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between border-t border-slate-200/70 pt-2">
                    <span
                      className={`font-mono text-sm font-extrabold ${
                        item.type === "income" ? "text-teal-700" : "text-rose-600"
                      }`}
                    >
                      {item.type === "income" ? "+" : "-"}
                      {formatVND(item.amount)}
                    </span>

                    <button
                      type="button"
                      onClick={() => openConfirmRecurring(item)}
                      className="inline-flex items-center gap-1 rounded-xl bg-teal-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-teal-800"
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
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 sm:items-center">
          <div className="w-full max-w-md rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-2xl">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Xác nhận khoản định kỳ</h3>
                <p className="text-xs text-slate-500">{confirmItem.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setConfirmItem(null)}
                className="rounded-full p-2 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmRecurring} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Số tiền thực tế (VNĐ)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={confirmAmount}
                  onChange={(e) => setConfirmAmount(e.target.value.replace(/\D/g, ""))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 font-bold text-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Ngày</label>
                  <input
                    type="date"
                    value={confirmDate}
                    onChange={(e) => setConfirmDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Phương thức
                  </label>
                  <select
                    value={confirmMethod}
                    onChange={(e) => setConfirmMethod(e.target.value as PaymentMethod)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900"
                  >
                    <option value="bank">Chuyển khoản</option>
                    <option value="cash">Tiền mặt</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Ghi chú</label>
                <input
                  type="text"
                  value={confirmNote}
                  onChange={(e) => setConfirmNote(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900"
                />
              </div>

              <button
                type="submit"
                disabled={confirming}
                className="w-full rounded-xl bg-teal-700 py-3.5 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-60"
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

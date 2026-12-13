"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Baby, CalendarClock, CheckCircle2, Plus, Trash2, X } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { CategoryIcon } from "@/components/CategoryIcon";
import { useToast } from "@/components/ToastProvider";
import { apiFetch } from "@/lib/client-api";
import { formatVND, getCurrentMonthVN, getTodayVN } from "@/lib/domain/date";
import { ENTITY_LABELS, type BootstrapResponse, type EntityType, type PaymentMethod } from "@/lib/types";

interface BabysitterLogDTO {
  id: number;
  log_date: string;
  base_fee: number;
  meal_fee: number;
  total: number;
  note: string | null;
  is_settled: boolean;
}

interface BabysitterResponse {
  month: string;
  defaults: { base_fee: number; meal_fee: number };
  logs: BabysitterLogDTO[];
  unsettled_logs: BabysitterLogDTO[];
  unsettled_count: number;
  unsettled_amount: number;
}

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
  const [month, setMonth] = useState(() => getCurrentMonthVN());
  const [babysitter, setBabysitter] = useState<BabysitterResponse | null>(null);
  const [recurring, setRecurring] = useState<RecurringItemDTO[]>([]);
  const [loading, setLoading] = useState(true);

  // Babysitter log form
  const [logDate, setLogDate] = useState(() => getTodayVN());
  const [withMeal, setWithMeal] = useState(false);
  const [logNote, setLogNote] = useState("");
  const [logging, setLogging] = useState(false);

  // Settle modal
  const [settleOpen, setSettleOpen] = useState(false);
  const [settleMethod, setSettleMethod] = useState<PaymentMethod>("bank");
  const [settleNote, setSettleNote] = useState("");
  const [settling, setSettling] = useState(false);

  // Recurring confirm modal
  const [confirmItem, setConfirmItem] = useState<RecurringItemDTO | null>(null);
  const [confirmAmount, setConfirmAmount] = useState("");
  const [confirmDate, setConfirmDate] = useState(() => getTodayVN());
  const [confirmMethod, setConfirmMethod] = useState<PaymentMethod>("bank");
  const [confirmNote, setConfirmNote] = useState("");
  const [confirming, setConfirming] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [bs, rec] = await Promise.all([
        apiFetch<BabysitterResponse>(`/api/v1/babysitter?month=${month}`),
        apiFetch<{ items: RecurringItemDTO[] }>("/api/v1/recurring"),
      ]);
      setBabysitter(bs);
      setRecurring(rec.items);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Không thể tải dữ liệu", "error");
    } finally {
      setLoading(false);
    }
  }, [month, showToast]);

  useEffect(() => {
    apiFetch<BootstrapResponse>("/api/v1/bootstrap")
      .then((b) => setUserDisplay(b.user.display_name))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<BabysitterResponse>(`/api/v1/babysitter?month=${month}`),
      apiFetch<{ items: RecurringItemDTO[] }>("/api/v1/recurring"),
    ])
      .then(([bs, rec]) => {
        if (!active) return;
        setBabysitter(bs);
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
  }, [month, showToast]);

  async function handleQuickAddBabysitter() {
    if (!babysitter) return;
    setLogging(true);
    try {
      await apiFetch("/api/v1/babysitter/log", {
        method: "POST",
        body: JSON.stringify({
          log_date: logDate,
          base_fee: babysitter.defaults.base_fee,
          meal_fee: withMeal ? babysitter.defaults.meal_fee : 0,
          note: logNote.trim() || null,
        }),
      });
      setLogNote("");
      showToast(`Đã chấm công ngày ${logDate}`);
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Không thể chấm công", "error");
    } finally {
      setLogging(false);
    }
  }

  async function handleDeleteLog(id: number) {
    try {
      await apiFetch(`/api/v1/babysitter/log/${id}`, { method: "DELETE" });
      showToast("Đã xóa buổi chấm công");
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Không thể xóa", "error");
    }
  }

  async function handleSettleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!babysitter || babysitter.unsettled_logs.length === 0) return;
    setSettling(true);
    try {
      const res = await apiFetch<{ settled_count: number; total_amount: number }>(
        "/api/v1/babysitter/settle",
        {
          method: "POST",
          body: JSON.stringify({
            log_ids: babysitter.unsettled_logs.map((l) => l.id),
            payment_method: settleMethod,
            txn_date: getTodayVN(),
            note: settleNote.trim() || null,
          }),
        }
      );
      setSettleOpen(false);
      setSettleNote("");
      showToast(`Đã chốt ${res.settled_count} buổi: ${formatVND(res.total_amount)}`);
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Chốt thanh toán thất bại", "error");
    } finally {
      setSettling(false);
    }
  }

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
    <AppShell title="Định kỳ & Đón con" userDisplayName={userDisplay}>
      <div className="space-y-4">
        {/* Babysitter widget */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
                <Baby className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">Đón & trông con tối</h2>
                <p className="text-[11px] text-slate-500">
                  Mặc định: {formatVND(babysitter?.defaults.base_fee ?? 50000)}/buổi
                </p>
              </div>
            </div>
            <input
              type="month"
              value={month}
              onChange={(e) => e.target.value && setMonth(e.target.value)}
              className="rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-700"
            />
          </div>

          {/* Quick +1 session */}
          <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3 space-y-2.5">
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={logDate}
                onChange={(e) => setLogDate(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-slate-900 outline-none"
              />
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={withMeal}
                  onChange={(e) => setWithMeal(e.target.checked)}
                  className="h-4 w-4 accent-teal-700"
                />
                + Bữa tối ({formatVND(babysitter?.defaults.meal_fee ?? 30000)})
              </label>
            </div>

            <input
              type="text"
              value={logNote}
              onChange={(e) => setLogNote(e.target.value)}
              placeholder="Ghi chú buổi gửi (tùy chọn)..."
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900 outline-none"
            />

            <button
              type="button"
              disabled={logging || loading}
              onClick={handleQuickAddBabysitter}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-teal-700 py-3 text-sm font-bold text-white shadow-xs hover:bg-teal-800 disabled:opacity-60"
            >
              <Plus className="h-4 w-4" />
              {logging ? "Đang lưu..." : "+1 buổi (Chấm công)"}
            </button>
          </div>

          {/* Unsettled summary + Settle CTA */}
          {babysitter && babysitter.unsettled_count > 0 ? (
            <div className="mt-3 flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5">
              <div>
                <div className="text-xs font-bold text-amber-900">
                  Chưa thanh toán: {babysitter.unsettled_count} buổi
                </div>
                <div className="font-mono text-sm font-extrabold text-amber-800">
                  {formatVND(babysitter.unsettled_amount)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSettleOpen(true)}
                className="rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-amber-700"
              >
                Chốt thanh toán
              </button>
            </div>
          ) : null}

          {/* Logs list for selected month */}
          <div className="mt-3 divide-y divide-slate-100">
            {!babysitter || babysitter.logs.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-400">
                Tháng {month} chưa có buổi chấm công nào.
              </p>
            ) : (
              babysitter.logs.map((l) => (
                <div key={l.id} className="flex items-center justify-between py-2 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900">{l.log_date}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          l.is_settled
                            ? "bg-teal-50 text-teal-700"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {l.is_settled ? "Đã chốt" : "Chưa trả"}
                      </span>
                    </div>
                    {l.note ? <div className="text-[11px] text-slate-500">{l.note}</div> : null}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-slate-800">
                      {formatVND(l.total)}
                    </span>
                    {!l.is_settled ? (
                      <button
                        type="button"
                        onClick={() => handleDeleteLog(l.id)}
                        className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        title="Xóa buổi"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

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

      {/* Settle babysitter modal */}
      {settleOpen && babysitter ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 sm:items-center">
          <div className="w-full max-w-md rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Chốt thanh toán bác đón con</h3>
              <button
                type="button"
                onClick={() => setSettleOpen(false)}
                className="rounded-full p-2 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSettleSubmit} className="space-y-3">
              <div className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
                <div>Số buổi chưa trả: {babysitter.unsettled_count} buổi</div>
                <div className="mt-1 font-mono text-base font-extrabold">
                  Tổng chi: {formatVND(babysitter.unsettled_amount)}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Phương thức thanh toán
                </label>
                <select
                  value={settleMethod}
                  onChange={(e) => setSettleMethod(e.target.value as PaymentMethod)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-900"
                >
                  <option value="bank">Chuyển khoản</option>
                  <option value="cash">Tiền mặt</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Ghi chú</label>
                <input
                  type="text"
                  value={settleNote}
                  onChange={(e) => setSettleNote(e.target.value)}
                  placeholder="VD: Trả công bác đón con tháng này..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900"
                />
              </div>

              <button
                type="submit"
                disabled={settling}
                className="w-full rounded-xl bg-teal-700 py-3.5 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-60"
              >
                {settling ? "Đang chốt..." : "Xác nhận thanh toán & Ghi sổ Gia đình"}
              </button>
            </form>
          </div>
        </div>
      ) : null}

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

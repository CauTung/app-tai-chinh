"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Trash2, X } from "lucide-react";
import { apiFetch } from "@/lib/client-api";
import { formatVND } from "@/lib/domain/date";
import {
  ENTITY_LABELS,
  type CategoryDTO,
  type EntityType,
  type PaymentMethod,
  type TransactionItemDTO,
  type TransactionType,
} from "@/lib/types";
import { useToast } from "./ToastProvider";

function EditTransactionForm({
  transaction,
  categories,
  onClose,
  onSaved,
}: {
  transaction: TransactionItemDTO;
  categories: CategoryDTO[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { showToast } = useToast();
  const [amountStr, setAmountStr] = useState(String(transaction.amount));
  const [txnDate, setTxnDate] = useState(transaction.txn_date);
  const [type, setType] = useState<TransactionType>(transaction.type);
  const [entity, setEntity] = useState<EntityType>(transaction.entity);
  const [categoryId, setCategoryId] = useState<number | "">(transaction.category_id ?? "");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(transaction.payment_method);
  const [amortizeMonths, setAmortizeMonths] = useState(transaction.amortize_months);
  const [note, setNote] = useState(transaction.note ?? "");
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [saving, onClose]);

  useEffect(() => {
    if (!confirmDelete) return;
    const timer = setTimeout(() => setConfirmDelete(false), 4000);
    return () => clearTimeout(timer);
  }, [confirmDelete]);

  const filteredCategories = useMemo(
    () => categories.filter((c) => type !== "transfer" && c.type === type && (c.is_active !== false || c.id === categoryId)),
    [categories, type, categoryId]
  );

  const selectedCategory = useMemo(
    () => categories.find((c) => c.id === categoryId) ?? null,
    [categories, categoryId]
  );

  const parsedAmount = Number(amountStr.replace(/\D/g, "")) || 0;

  function handleTypeChange(nextType: TransactionType) {
    setType(nextType);
    if (nextType === "transfer") {
      setCategoryId("");
      setAmortizeMonths(1);
      if (entity === "shared") setEntity("family");
      return;
    }
    const candidates = categories.filter((c) => c.type === nextType && c.is_active !== false);
    const currentValid = candidates.some((c) => c.id === categoryId);
    if (!currentValid) {
      const first = candidates[0];
      if (first) {
        setCategoryId(first.id);
        setEntity(first.default_entity);
      } else {
        setCategoryId("");
        if (entity === "shared") setEntity("family");
      }
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!Number.isInteger(parsedAmount) || parsedAmount <= 0) {
      showToast("Số tiền phải lớn hơn 0", "error");
      return;
    }
    if (type !== "transfer" && (!categoryId || !Number.isInteger(Number(categoryId)))) {
      showToast("Vui lòng chọn danh mục", "error");
      return;
    }

    setSaving(true);
    try {
      await apiFetch(`/api/v1/transactions/${transaction.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          txn_date: txnDate,
          type,
          entity,
          category_id: type === "transfer" ? null : Number(categoryId),
          amount: parsedAmount,
          payment_method: paymentMethod,
          amortize_months: type === "transfer" ? 1 : amortizeMonths,
          note: note.trim() || null,
        }),
      });
      showToast("Đã cập nhật giao dịch & tính lại phân bổ");
      onSaved();
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Không thể cập nhật", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setSaving(true);
    try {
      await apiFetch(`/api/v1/transactions/${transaction.id}`, { method: "DELETE" });
      showToast("Đã xóa giao dịch");
      onSaved();
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Không thể xóa", "error");
    } finally {
      setSaving(false);
    }
  }

  const amortizeOptions = [1, 2, 3, 6, 12];

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-backdrop sm:items-center"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-line bg-surface p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl sm:rounded-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-ink">Sửa giao dịch</h3>
            <p className="text-xs text-ink-muted">
              Nhập bởi {transaction.created_by} · {transaction.txn_date}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-ink-faint hover:bg-surface-muted hover:text-ink-secondary"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-3">
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-xs font-semibold text-ink-secondary">
                Số tiền nguyên (VNĐ)
              </label>
              <span className="font-mono text-xs font-bold text-accent">
                {formatVND(parsedAmount)}
              </span>
            </div>
            <input
              type="text"
              inputMode="numeric"
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value.replace(/\D/g, ""))}
              className="w-full rounded-xl border border-line bg-surface-subtle px-3 py-2.5 font-bold text-ink outline-none focus:border-accent-ring focus:bg-surface"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-xs font-semibold text-ink-secondary">Ngày</label>
              <input
                type="date"
                value={txnDate}
                onChange={(e) => setTxnDate(e.target.value)}
                className="w-full rounded-xl border border-line bg-surface-subtle px-3 py-2 text-ink outline-none focus:border-accent-ring focus:bg-surface"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-ink-secondary">Loại</label>
              <select
                value={type}
                onChange={(e) => handleTypeChange(e.target.value as TransactionType)}
                className="w-full rounded-xl border border-line bg-surface-subtle px-3 py-2 text-ink outline-none focus:border-accent-ring focus:bg-surface"
              >
                <option value="expense">Chi</option>
                <option value="income">Thu</option>
                <option value="transfer">Chuyển nội bộ</option>
              </select>
            </div>
          </div>

          {type !== "transfer" ? (
            <div>
              <label className="mb-1 block text-xs font-semibold text-ink-secondary">Danh mục</label>
              <select
                value={categoryId}
                onChange={(e) => {
                  const nextId = e.target.value ? Number(e.target.value) : "";
                  setCategoryId(nextId);
                  if (typeof nextId === "number") {
                    const found = categories.find((c) => c.id === nextId);
                    if (found) setEntity(found.default_entity);
                  }
                }}
                className="w-full rounded-xl border border-line bg-surface-subtle px-3 py-2 text-ink outline-none focus:border-accent-ring focus:bg-surface"
              >
                <option value="">-- Chọn danh mục --</option>
                {filteredCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.is_active === false ? " (đã ẩn)" : ""}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-xs font-semibold text-ink-secondary">Thực thể / Giỏ</label>
              <select
                value={entity}
                onChange={(e) => setEntity(e.target.value as EntityType)}
                className="w-full rounded-xl border border-line bg-surface-subtle px-3 py-2 text-ink outline-none focus:border-accent-ring focus:bg-surface"
              >
                {(Object.keys(ENTITY_LABELS) as EntityType[]).map((key) => (
                  <option
                    key={key}
                    value={key}
                    disabled={key === "shared" && (type === "transfer" || !selectedCategory?.allocation_rule)}
                  >
                    {ENTITY_LABELS[key]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-ink-secondary">Thanh toán</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full rounded-xl border border-line bg-surface-subtle px-3 py-2 text-ink outline-none focus:border-accent-ring focus:bg-surface"
              >
                <option value="cash">Tiền mặt</option>
                <option value="bank">Chuyển khoản</option>
              </select>
            </div>
          </div>

          {type !== "transfer" ? (
            <div>
              <label className="mb-1 block text-xs font-semibold text-ink-secondary">
                Chia đều cho số tháng (1–24)
              </label>
              <div className="flex items-center gap-1.5">
                {amortizeOptions.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setAmortizeMonths(m)}
                    className={`flex-1 rounded-xl border py-2 text-xs font-semibold ${
                      amortizeMonths === m
                        ? "border-accent-solid bg-accent-solid text-accent-fg"
                        : "border-line bg-surface-subtle text-ink-secondary"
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
                  className="w-14 rounded-xl border border-line bg-surface-subtle px-2 py-2 text-center text-xs font-bold text-ink outline-none focus:border-accent-ring focus:bg-surface"
                />
              </div>
            </div>
          ) : null}

          <div>
            <label className="mb-1 block text-xs font-semibold text-ink-secondary">Ghi chú</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ghi chú thêm..."
              className="w-full rounded-xl border border-line bg-surface-subtle px-3 py-2 text-ink outline-none placeholder:text-ink-faint focus:border-accent-ring focus:bg-surface"
            />
          </div>

          <div className="flex items-center gap-2.5 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={handleDelete}
              className={`flex items-center justify-center gap-1.5 rounded-xl border px-4 py-3 text-sm font-semibold disabled:opacity-60 ${
                confirmDelete
                  ? "border-expense-solid bg-expense-solid text-white hover:bg-expense-solid-hover"
                  : "border-danger-border bg-danger-bg text-danger-text hover:bg-danger-bg-hover"
              }`}
            >
              <Trash2 className="h-4 w-4" />
              {confirmDelete ? "Xác nhận xóa?" : "Xóa"}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 rounded-xl bg-accent-solid px-4 py-3 text-sm font-semibold text-accent-fg hover:bg-accent-solid-hover disabled:opacity-60"
            >
              {saving ? "Đang lưu..." : "Lưu thay đổi"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function EditTransactionSheet({
  transaction,
  categories,
  onClose,
  onSaved,
}: {
  transaction: TransactionItemDTO | null;
  categories: CategoryDTO[];
  onClose: () => void;
  onSaved: () => void;
}) {
  if (!transaction) return null;
  return (
    <EditTransactionForm
      key={transaction.id}
      transaction={transaction}
      categories={categories}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}

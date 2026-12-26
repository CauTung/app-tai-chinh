"use client";

import React, { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Pencil, X } from "lucide-react";
import { CategoryIcon } from "@/components/CategoryIcon";
import { useToast } from "@/components/ToastProvider";
import { apiFetch } from "@/lib/client-api";
import { formatVND, getCurrentMonthVN, getNextMonth, getPrevMonth } from "@/lib/domain/date";
import {
  ENTITY_BADGE_CLASSES,
  ENTITY_LABELS,
  type EntityType,
  type TransactionItemDTO,
  type TransactionType,
} from "@/lib/types";

function TransactionLedgerContent({
  initialMonth,
  refreshKey,
  disableEscape,
  onClose,
  onSelectTransaction,
}: {
  initialMonth?: string;
  refreshKey: number;
  disableEscape: boolean;
  onClose: () => void;
  onSelectTransaction: (txn: TransactionItemDTO) => void;
}) {
  const { showToast } = useToast();
  const [month, setMonth] = useState(() => initialMonth || getCurrentMonthVN());
  const [entityFilter, setEntityFilter] = useState<"all" | EntityType>("all");
  const [typeFilter, setTypeFilter] = useState<"all" | TransactionType>("all");
  const [items, setItems] = useState<TransactionItemDTO[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    if (disableEscape) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [disableEscape, onClose]);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({
      month,
      entity: entityFilter,
      type: typeFilter,
      limit: "30",
    });

    apiFetch<{ items: TransactionItemDTO[]; next_cursor: string | null }>(
      `/api/v1/transactions?${params.toString()}`
    )
      .then((res) => {
        if (!active) return;
        setItems(res.items);
        setNextCursor(res.next_cursor);
      })
      .catch((err) => {
        if (active) {
          showToast(err instanceof Error ? err.message : "Không thể tải sổ giao dịch", "error");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [month, entityFilter, typeFilter, refreshKey, showToast]);

  async function loadMore() {
    if (!nextCursor) return;
    setLoadingMore(true);
    try {
      const params = new URLSearchParams({
        month,
        entity: entityFilter,
        type: typeFilter,
        limit: "30",
        cursor: nextCursor,
      });
      const res = await apiFetch<{ items: TransactionItemDTO[]; next_cursor: string | null }>(
        `/api/v1/transactions?${params.toString()}`
      );
      setItems((prev) => [...prev, ...res.items]);
      setNextCursor(res.next_cursor);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Không thể tải thêm giao dịch", "error");
    } finally {
      setLoadingMore(false);
    }
  }

  const [yearNum, monthNum] = month.split("-");

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-backdrop sm:items-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[88dvh] w-full max-w-md flex-col rounded-t-3xl border border-line bg-surface p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl sm:rounded-2xl">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-ink">Sổ giao dịch gốc</h3>
            <p className="text-xs text-ink-muted">Chạm vào giao dịch để sửa hoặc xóa</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-ink-faint hover:bg-surface-muted"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Month bar */}
        <div className="mb-2.5 flex items-center justify-between rounded-xl border border-line bg-surface-subtle px-2 py-1.5">
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setMonth((m) => getPrevMonth(m));
            }}
            className="rounded-lg p-1.5 text-ink-secondary hover:bg-surface"
            aria-label="Tháng trước"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="text-xs font-bold text-ink">
            Tháng {monthNum}/{yearNum}
          </span>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setMonth((m) => getNextMonth(m));
            }}
            className="rounded-lg p-1.5 text-ink-secondary hover:bg-surface"
            aria-label="Tháng sau"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {/* Filters */}
        <div className="mb-2.5 grid grid-cols-2 gap-2">
          <select
            value={entityFilter}
            onChange={(e) => {
              setLoading(true);
              setEntityFilter(e.target.value as "all" | EntityType);
            }}
            className="rounded-xl border border-line bg-surface-subtle px-2.5 py-1.5 text-xs font-semibold text-ink-secondary"
          >
            <option value="all">Tất cả giỏ</option>
            {(Object.keys(ENTITY_LABELS) as EntityType[]).map((k) => (
              <option key={k} value={k}>
                {ENTITY_LABELS[k]}
              </option>
            ))}
          </select>

          <select
            value={typeFilter}
            onChange={(e) => {
              setLoading(true);
              setTypeFilter(e.target.value as "all" | TransactionType);
            }}
            className="rounded-xl border border-line bg-surface-subtle px-2.5 py-1.5 text-xs font-semibold text-ink-secondary"
          >
            <option value="all">Tất cả loại</option>
            <option value="expense">Chi tiền</option>
            <option value="income">Thu tiền</option>
            <option value="transfer">Chuyển nội bộ</option>
          </select>
        </div>

        <div className="flex-1 divide-y divide-line-subtle overflow-y-auto">
          {loading ? (
            <p className="py-8 text-center text-xs text-ink-faint">Đang tải...</p>
          ) : items.length === 0 ? (
            <p className="py-8 text-center text-xs text-ink-faint">
              Không có giao dịch nào phù hợp.
            </p>
          ) : (
            <>
              {items.map((txn) => (
                <button
                  key={txn.id}
                  type="button"
                  onClick={() => onSelectTransaction(txn)}
                  className="flex w-full items-center justify-between gap-2 py-2.5 text-left hover:bg-surface-subtle"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-muted text-ink-secondary">
                      <CategoryIcon name={txn.category_icon} className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-bold text-ink">
                          {txn.category_name}
                        </span>
                        <span
                          className={`shrink-0 rounded border px-1 py-0.5 text-[10px] font-semibold ${
                            ENTITY_BADGE_CLASSES[txn.entity]
                          }`}
                        >
                          {ENTITY_LABELS[txn.entity]}
                        </span>
                      </div>
                      <div className="truncate text-[11px] text-ink-muted">
                        {txn.txn_date} · {txn.created_by} ·{" "}
                        {txn.payment_method === "cash" ? "TM" : "CK"}
                        {txn.note ? ` · ${txn.note}` : ""}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span
                      className={`font-mono text-xs font-bold ${
                        txn.type === "income"
                          ? "text-income"
                          : txn.type === "expense"
                            ? "text-expense"
                            : "text-ink-secondary"
                      }`}
                    >
                      {txn.type === "income" ? "+" : txn.type === "expense" ? "-" : ""}
                      {formatVND(txn.amount)}
                    </span>
                    <Pencil className="h-3.5 w-3.5 text-ink-faint" />
                  </div>
                </button>
              ))}

              {nextCursor ? (
                <div className="pt-3 text-center">
                  <button
                    type="button"
                    disabled={loadingMore}
                    onClick={() => void loadMore()}
                    className="rounded-xl border border-line bg-surface-subtle px-4 py-2 text-xs font-semibold text-ink-secondary hover:bg-surface-muted disabled:opacity-60"
                  >
                    {loadingMore ? "Đang tải thêm..." : "Xem thêm giao dịch"}
                  </button>
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function TransactionLedgerSheet({
  open,
  initialMonth,
  refreshKey = 0,
  disableEscape = false,
  onClose,
  onSelectTransaction,
}: {
  open: boolean;
  initialMonth?: string;
  refreshKey?: number;
  disableEscape?: boolean;
  onClose: () => void;
  onSelectTransaction: (txn: TransactionItemDTO) => void;
}) {
  if (!open) return null;
  return (
    <TransactionLedgerContent
      key={initialMonth ?? "current"}
      initialMonth={initialMonth}
      refreshKey={refreshKey}
      disableEscape={disableEscape}
      onClose={onClose}
      onSelectTransaction={onSelectTransaction}
    />
  );
}

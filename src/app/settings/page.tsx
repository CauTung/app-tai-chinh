"use client";

import React, { useCallback, useEffect, useState } from "react";
import { EyeOff, Plus, Save, SlidersHorizontal, X } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { AVAILABLE_ICON_OPTIONS, CategoryIcon } from "@/components/CategoryIcon";
import { useToast } from "@/components/ToastProvider";
import { apiFetch } from "@/lib/client-api";
import { formatVND, getTodayVN } from "@/lib/domain/date";
import { ENTITY_LABELS, type BootstrapResponse, type CategoryDTO, type EntityType } from "@/lib/types";

interface RecurringRuleDTO {
  id: number;
  name: string;
  type: "income" | "expense";
  entity: EntityType;
  category_id: number;
  category_name: string;
  amount: number;
  payment_method: "cash" | "bank";
  interval_months: number;
  amortize_months: number;
  day_of_month: number;
  next_due_date: string;
  is_active: boolean;
}

export default function SettingsPage() {
  const { showToast } = useToast();
  const [userDisplay, setUserDisplay] = useState("");
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [allocDrafts, setAllocDrafts] = useState<
    Record<number, { shop1_pct: number; shop2_pct: number; family_pct: number }>
  >({});
  const [baseFee, setBaseFee] = useState("50000");
  const [mealFee, setMealFee] = useState("30000");
  const [recurring, setRecurring] = useState<RecurringRuleDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | number | null>(null);

  // Add/Edit Category modal
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<CategoryDTO | null>(null);
  const [catName, setCatName] = useState("");
  const [catIcon, setCatIcon] = useState("tag");
  const [catType, setCatType] = useState<"income" | "expense">("expense");
  const [catEntity, setCatEntity] = useState<EntityType>("family");
  const [catAskShop, setCatAskShop] = useState(false);
  const [catAmortize, setCatAmortize] = useState("1");

  // Add Recurring modal
  const [recModalOpen, setRecModalOpen] = useState(false);
  const [recName, setRecName] = useState("");
  const [recType, setRecType] = useState<"income" | "expense">("expense");
  const [recCatId, setRecCatId] = useState<number | "">("");
  const [recEntity, setRecEntity] = useState<EntityType>("family");
  const [recAmount, setRecAmount] = useState("");
  const [recInterval, setRecInterval] = useState("1");
  const [recAmortize, setRecAmortize] = useState("1");
  const [recDay, setRecDay] = useState("5");
  const [recDue, setRecDue] = useState(() => getTodayVN());

  const loadSettings = useCallback(async () => {
    try {
      const [boot, catRes, recRes] = await Promise.all([
        apiFetch<BootstrapResponse>("/api/v1/bootstrap"),
        apiFetch<{ categories: CategoryDTO[] }>("/api/v1/settings/categories"),
        apiFetch<{ items: RecurringRuleDTO[] }>("/api/v1/recurring?include_inactive=true"),
      ]);
      setUserDisplay(boot.user.display_name);
      setBaseFee(String(boot.settings.babysitter_base_fee));
      setMealFee(String(boot.settings.babysitter_meal_fee));
      setCategories(catRes.categories);
      setRecurring(recRes.items);

      const drafts: Record<number, { shop1_pct: number; shop2_pct: number; family_pct: number }> =
        {};
      for (const c of catRes.categories) {
        if (c.default_entity === "shared") {
          drafts[c.id] = c.allocation_rule ?? { shop1_pct: 50, shop2_pct: 0, family_pct: 50 };
        }
      }
      setAllocDrafts(drafts);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Không thể tải cài đặt", "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<BootstrapResponse>("/api/v1/bootstrap"),
      apiFetch<{ categories: CategoryDTO[] }>("/api/v1/settings/categories"),
      apiFetch<{ items: RecurringRuleDTO[] }>("/api/v1/recurring?include_inactive=true"),
    ])
      .then(([boot, catRes, recRes]) => {
        if (!active) return;
        setUserDisplay(boot.user.display_name);
        setBaseFee(String(boot.settings.babysitter_base_fee));
        setMealFee(String(boot.settings.babysitter_meal_fee));
        setCategories(catRes.categories);
        setRecurring(recRes.items);

        const drafts: Record<number, { shop1_pct: number; shop2_pct: number; family_pct: number }> =
          {};
        for (const c of catRes.categories) {
          if (c.default_entity === "shared") {
            drafts[c.id] = c.allocation_rule ?? { shop1_pct: 50, shop2_pct: 0, family_pct: 50 };
          }
        }
        setAllocDrafts(drafts);
      })
      .catch((err) => {
        if (active) showToast(err instanceof Error ? err.message : "Không thể tải cài đặt", "error");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [showToast]);

  function updateShop1Pct(catId: number, nextShop1: number) {
    setAllocDrafts((prev) => {
      const cur = prev[catId] ?? { shop1_pct: 50, shop2_pct: 0, family_pct: 50 };
      const clampedShop1 = Math.max(0, Math.min(100 - cur.shop2_pct, nextShop1));
      return {
        ...prev,
        [catId]: {
          shop1_pct: clampedShop1,
          shop2_pct: cur.shop2_pct,
          family_pct: 100 - clampedShop1 - cur.shop2_pct,
        },
      };
    });
  }

  function updateShop2Pct(catId: number, nextShop2: number) {
    setAllocDrafts((prev) => {
      const cur = prev[catId] ?? { shop1_pct: 50, shop2_pct: 0, family_pct: 50 };
      const clampedShop2 = Math.max(0, Math.min(100, nextShop2));
      const clampedShop1 = Math.min(cur.shop1_pct, 100 - clampedShop2);
      return {
        ...prev,
        [catId]: {
          shop1_pct: clampedShop1,
          shop2_pct: clampedShop2,
          family_pct: 100 - clampedShop1 - clampedShop2,
        },
      };
    });
  }

  async function saveAllocation(catId: number) {
    const draft = allocDrafts[catId];
    if (!draft) return;
    setSavingId(`alloc-${catId}`);
    try {
      await apiFetch(`/api/v1/settings/allocations/${catId}`, {
        method: "PUT",
        body: JSON.stringify(draft),
      });
      showToast("Đã cập nhật tỷ lệ phân bổ (áp dụng cho giao dịch mới)");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Lưu thất bại", "error");
    } finally {
      setSavingId(null);
    }
  }

  async function saveBabysitterRates(e: React.FormEvent) {
    e.preventDefault();
    setSavingId("rates");
    try {
      await apiFetch("/api/v1/settings/app", {
        method: "PATCH",
        body: JSON.stringify({
          babysitter_base_fee: Number(baseFee.replace(/\D/g, "")) || 0,
          babysitter_meal_fee: Number(mealFee.replace(/\D/g, "")) || 0,
        }),
      });
      showToast("Đã lưu đơn giá đón con");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Lưu thất bại", "error");
    } finally {
      setSavingId(null);
    }
  }

  function openNewCategory() {
    setEditingCat(null);
    setCatName("");
    setCatIcon("tag");
    setCatType("expense");
    setCatEntity("family");
    setCatAskShop(false);
    setCatAmortize("1");
    setCatModalOpen(true);
  }

  function openEditCategory(cat: CategoryDTO) {
    setEditingCat(cat);
    setCatName(cat.name);
    setCatIcon(cat.icon);
    setCatType(cat.type);
    setCatEntity(cat.default_entity);
    setCatAskShop(cat.ask_shop_picker);
    setCatAmortize(String(cat.default_amortize_months));
    setCatModalOpen(true);
  }

  async function submitCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!catName.trim()) {
      showToast("Vui lòng nhập tên danh mục", "error");
      return;
    }
    setSavingId("cat-modal");
    try {
      if (editingCat) {
        await apiFetch(`/api/v1/settings/categories/${editingCat.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            name: catName.trim(),
            icon: catIcon,
            default_entity: catEntity,
            ask_shop_picker: catAskShop,
            default_amortize_months: Number(catAmortize) || 1,
          }),
        });
        showToast("Đã cập nhật danh mục");
      } else {
        await apiFetch("/api/v1/settings/categories", {
          method: "POST",
          body: JSON.stringify({
            name: catName.trim(),
            icon: catIcon,
            type: catType,
            default_entity: catEntity,
            ask_shop_picker: catAskShop,
            default_amortize_months: Number(catAmortize) || 1,
          }),
        });
        showToast("Đã thêm danh mục mới");
      }
      setCatModalOpen(false);
      await loadSettings();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Lưu danh mục thất bại", "error");
    } finally {
      setSavingId(null);
    }
  }

  async function toggleCategoryActive(cat: CategoryDTO) {
    try {
      await apiFetch(`/api/v1/settings/categories/${cat.id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_active: !cat.is_active }),
      });
      showToast(cat.is_active ? "Đã ẩn danh mục" : "Đã bật lại danh mục");
      await loadSettings();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Thao tác thất bại", "error");
    }
  }

  async function submitRecurring(e: React.FormEvent) {
    e.preventDefault();
    const amount = Number(recAmount.replace(/\D/g, ""));
    if (!recName.trim() || !recCatId || amount <= 0) {
      showToast("Vui lòng điền đủ tên, danh mục và số tiền", "error");
      return;
    }
    setSavingId("rec-modal");
    try {
      await apiFetch("/api/v1/recurring", {
        method: "POST",
        body: JSON.stringify({
          name: recName.trim(),
          type: recType,
          entity: recEntity,
          category_id: Number(recCatId),
          amount,
          payment_method: "bank",
          interval_months: Number(recInterval) || 1,
          amortize_months: Number(recAmortize) || 1,
          day_of_month: Math.min(28, Math.max(1, Number(recDay) || 1)),
          next_due_date: recDue,
        }),
      });
      setRecModalOpen(false);
      setRecName("");
      setRecAmount("");
      showToast("Đã thêm khoản định kỳ");
      await loadSettings();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Thêm khoản định kỳ thất bại", "error");
    } finally {
      setSavingId(null);
    }
  }

  async function toggleRecurringActive(rule: RecurringRuleDTO) {
    try {
      await apiFetch(`/api/v1/recurring/${rule.id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_active: !rule.is_active }),
      });
      showToast(rule.is_active ? "Đã tạm dừng khoản định kỳ" : "Đã kích hoạt lại");
      await loadSettings();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Thao tác thất bại", "error");
    }
  }

  const sharedCategories = categories.filter(
    (c) => c.default_entity === "shared" && c.is_active !== false
  );

  return (
    <AppShell title="Cài đặt hệ thống" userDisplayName={userDisplay}>
      <div className="space-y-4">
        {/* 1. Shared allocation rules */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="mb-3 flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-teal-700" />
            <div>
              <h2 className="text-sm font-bold text-slate-900">Tỷ lệ chia giỏ Chung (T1 + Nhà)</h2>
              <p className="text-[11px] text-slate-500">
                Tổng 3 bên luôn khóa bằng 100%. Chỉ áp dụng cho giao dịch mới.
              </p>
            </div>
          </div>

          {loading ? (
            <div className="h-24 animate-pulse rounded-xl bg-slate-100" />
          ) : (
            <div className="space-y-3">
              {sharedCategories.map((cat) => {
                const draft = allocDrafts[cat.id] ?? {
                  shop1_pct: 50,
                  shop2_pct: 0,
                  family_pct: 50,
                };
                return (
                  <div
                    key={cat.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900">{cat.name}</span>
                      <button
                        type="button"
                        disabled={savingId === `alloc-${cat.id}`}
                        onClick={() => saveAllocation(cat.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-teal-800 disabled:opacity-60"
                      >
                        <Save className="h-3 w-3" />
                        Lưu
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
                      <div className="rounded-lg bg-white p-1.5 border border-slate-200">
                        <div className="text-slate-500">Tiệm 1</div>
                        <div className="font-mono font-bold text-teal-700">{draft.shop1_pct}%</div>
                      </div>
                      <div className="rounded-lg bg-white p-1.5 border border-slate-200">
                        <div className="text-slate-500">Tiệm 2</div>
                        <div className="font-mono font-bold text-violet-700">{draft.shop2_pct}%</div>
                      </div>
                      <div className="rounded-lg bg-white p-1.5 border border-slate-200">
                        <div className="text-slate-500">Gia đình</div>
                        <div className="font-mono font-bold text-sky-700">{draft.family_pct}%</div>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="flex items-center justify-between text-[11px] text-slate-600">
                        <span>Tiệm 1 ({draft.shop1_pct}%)</span>
                        <input
                          type="range"
                          min={0}
                          max={100 - draft.shop2_pct}
                          step={5}
                          value={draft.shop1_pct}
                          onChange={(e) => updateShop1Pct(cat.id, Number(e.target.value))}
                          className="w-40 accent-teal-700"
                        />
                      </label>
                      <label className="flex items-center justify-between text-[11px] text-slate-600">
                        <span>Tiệm 2 ({draft.shop2_pct}%)</span>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          value={draft.shop2_pct}
                          onChange={(e) => updateShop2Pct(cat.id, Number(e.target.value))}
                          className="w-40 accent-violet-700"
                        />
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* 2. Babysitter rates */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <h2 className="mb-2.5 text-sm font-bold text-slate-900">Đơn giá đón & trông con</h2>
          <form onSubmit={saveBabysitterRates} className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Tiền 1 buổi (VNĐ)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={baseFee}
                  onChange={(e) => setBaseFee(e.target.value.replace(/\D/g, ""))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-semibold text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Phụ thu bữa tối (VNĐ)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={mealFee}
                  onChange={(e) => setMealFee(e.target.value.replace(/\D/g, ""))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-semibold text-slate-900"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={savingId === "rates"}
              className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {savingId === "rates" ? "Đang lưu..." : "Lưu đơn giá đón con"}
            </button>
          </form>
        </section>

        {/* 3. Smart Categories */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Danh mục thông minh</h2>
            <button
              type="button"
              onClick={openNewCategory}
              className="inline-flex items-center gap-1 rounded-xl bg-teal-700 px-3 py-1.5 text-xs font-bold text-white"
            >
              <Plus className="h-3.5 w-3.5" /> Thêm
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {categories.map((cat) => (
              <div
                key={cat.id}
                className={`flex items-center justify-between py-2 ${
                  cat.is_active === false ? "opacity-45" : ""
                }`}
              >
                <button
                  type="button"
                  onClick={() => openEditCategory(cat)}
                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                >
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                    <CategoryIcon name={cat.icon} className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold text-slate-900">{cat.name}</div>
                    <div className="text-[11px] text-slate-500">
                      {cat.type === "income" ? "Thu" : "Chi"} · {ENTITY_LABELS[cat.default_entity]}
                      {cat.default_amortize_months > 1
                        ? ` · ${cat.default_amortize_months}T`
                        : ""}
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => toggleCategoryActive(cat)}
                  title={cat.is_active === false ? "Hiện lại" : "Ẩn danh mục"}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <EyeOff className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* 4. Recurring rules */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Quản lý khoản định kỳ</h2>
            <button
              type="button"
              onClick={() => {
                const first = categories[0];
                setRecCatId(first?.id ?? "");
                setRecModalOpen(true);
              }}
              className="inline-flex items-center gap-1 rounded-xl bg-teal-700 px-3 py-1.5 text-xs font-bold text-white"
            >
              <Plus className="h-3.5 w-3.5" /> Thêm
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {recurring.map((r) => (
              <div
                key={r.id}
                className={`flex items-center justify-between py-2.5 text-xs ${
                  !r.is_active ? "opacity-45" : ""
                }`}
              >
                <div>
                  <div className="font-bold text-slate-900">{r.name}</div>
                  <div className="text-[11px] text-slate-500">
                    {formatVND(r.amount)} · {r.interval_months}T/lần · Kỳ tới {r.next_due_date}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => toggleRecurringActive(r)}
                  className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-600"
                >
                  {r.is_active ? "Tắt" : "Bật"}
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Category Modal */}
      {catModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 sm:items-center">
          <div className="w-full max-w-md rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {editingCat ? "Sửa danh mục" : "Thêm danh mục mới"}
              </h3>
              <button
                type="button"
                onClick={() => setCatModalOpen(false)}
                className="rounded-full p-2 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={submitCategory} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Tên danh mục
                </label>
                <input
                  type="text"
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {!editingCat ? (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Loại</label>
                    <select
                      value={catType}
                      onChange={(e) => setCatType(e.target.value as "income" | "expense")}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900"
                    >
                      <option value="expense">Chi</option>
                      <option value="income">Thu</option>
                    </select>
                  </div>
                ) : null}

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Giỏ mặc định
                  </label>
                  <select
                    value={catEntity}
                    onChange={(e) => setCatEntity(e.target.value as EntityType)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900"
                  >
                    {(Object.keys(ENTITY_LABELS) as EntityType[]).map((k) => (
                      <option key={k} value={k}>
                        {ENTITY_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Chia mặc định (tháng)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={24}
                    value={catAmortize}
                    onChange={(e) => setCatAmortize(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Icon</label>
                  <select
                    value={catIcon}
                    onChange={(e) => setCatIcon(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900"
                  >
                    {AVAILABLE_ICON_OPTIONS.map((ic) => (
                      <option key={ic} value={ic}>
                        {ic}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={catAskShop}
                  onChange={(e) => setCatAskShop(e.target.checked)}
                  className="h-4 w-4 accent-teal-700"
                />
                Hỏi chọn Tiệm 1 / Tiệm 2 khi nhập nhanh
              </label>

              <button
                type="submit"
                disabled={savingId === "cat-modal"}
                className="w-full rounded-xl bg-teal-700 py-3 text-sm font-bold text-white"
              >
                {savingId === "cat-modal" ? "Đang lưu..." : "Lưu danh mục"}
              </button>
            </form>
          </div>
        </div>
      ) : null}

      {/* Add Recurring Modal */}
      {recModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 sm:items-center">
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Thêm khoản định kỳ</h3>
              <button
                type="button"
                onClick={() => setRecModalOpen(false)}
                className="rounded-full p-2 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={submitRecurring} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Tên khoản</label>
                <input
                  type="text"
                  value={recName}
                  onChange={(e) => setRecName(e.target.value)}
                  placeholder="VD: Học phí con..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Loại</label>
                  <select
                    value={recType}
                    onChange={(e) => setRecType(e.target.value as "income" | "expense")}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900"
                  >
                    <option value="expense">Chi</option>
                    <option value="income">Thu</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Giỏ</label>
                  <select
                    value={recEntity}
                    onChange={(e) => setRecEntity(e.target.value as EntityType)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900"
                  >
                    {(Object.keys(ENTITY_LABELS) as EntityType[]).map((k) => (
                      <option key={k} value={k}>
                        {ENTITY_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Danh mục</label>
                <select
                  value={recCatId}
                  onChange={(e) => setRecCatId(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900"
                >
                  {categories
                    .filter((c) => c.type === recType && c.is_active !== false)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Số tiền (VNĐ)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={recAmount}
                  onChange={(e) => setRecAmount(e.target.value.replace(/\D/g, ""))}
                  placeholder="3500000"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-bold text-slate-900"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Chu kỳ (T)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={24}
                    value={recInterval}
                    onChange={(e) => setRecInterval(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-slate-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Chia P&L (T)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={24}
                    value={recAmortize}
                    onChange={(e) => setRecAmortize(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-slate-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Ngày hàng T
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={28}
                    value={recDay}
                    onChange={(e) => setRecDay(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Ngày đến hạn tiếp theo
                </label>
                <input
                  type="date"
                  value={recDue}
                  onChange={(e) => setRecDue(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900"
                />
              </div>

              <button
                type="submit"
                disabled={savingId === "rec-modal"}
                className="w-full rounded-xl bg-teal-700 py-3 text-sm font-bold text-white"
              >
                {savingId === "rec-modal" ? "Đang tạo..." : "Tạo khoản định kỳ"}
              </button>
            </form>
          </div>
        </div>
      ) : null}
    </AppShell>
  );
}

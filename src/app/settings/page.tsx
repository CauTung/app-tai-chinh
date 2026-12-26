"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarClock,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Moon,
  Palette,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  SlidersHorizontal,
  Sparkles,
  Tag,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { AVAILABLE_ICON_OPTIONS, CategoryIcon } from "@/components/CategoryIcon";
import { useTheme } from "@/components/ThemeProvider";
import { useToast } from "@/components/ToastProvider";
import { apiFetch } from "@/lib/client-api";
import { formatVND, getTodayVN } from "@/lib/domain/date";
import { getThemePreset, THEME_PRESETS, type ThemeId } from "@/lib/theme";
import { ENTITY_LABELS, type CategoryDTO, type EntityType, type PaymentMethod } from "@/lib/types";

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
  const { theme, setTheme } = useTheme();
  const currentThemePreset = useMemo(() => getThemePreset(theme), [theme]);
  const [userDisplay, setUserDisplay] = useState("");
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [allocDrafts, setAllocDrafts] = useState<
    Record<number, { shop1_pct: number; shop2_pct: number; family_pct: number }>
  >({});
  const [recurring, setRecurring] = useState<RecurringRuleDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | number | null>(null);
  const [openSections, setOpenSections] = useState<{
    appearance: boolean;
    allocations: boolean;
    categories: boolean;
    recurring: boolean;
  }>({
    appearance: false,
    allocations: false,
    categories: false,
    recurring: false,
  });

  function toggleSection(key: "appearance" | "allocations" | "categories" | "recurring") {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  async function handleSelectTheme(nextId: ThemeId) {
    if (nextId === theme) return;
    const preset = getThemePreset(nextId);
    const res = await setTheme(nextId);
    if (res.ok) {
      showToast(`Đã đổi sang tông ${preset.name}`);
    } else {
      showToast(res.error ?? "Đã đổi màu trên máy nhưng chưa đồng bộ được lên máy chủ", "error");
    }
  }

  // Add/Edit Category modal
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<CategoryDTO | null>(null);
  const [catName, setCatName] = useState("");
  const [catIcon, setCatIcon] = useState("tag");
  const [catType, setCatType] = useState<"income" | "expense">("expense");
  const [catEntity, setCatEntity] = useState<EntityType>("family");
  const [catAskShop, setCatAskShop] = useState(false);
  const [catAmortize, setCatAmortize] = useState("1");

  // Add/Edit Recurring modal
  const [recModalOpen, setRecModalOpen] = useState(false);
  const [editingRec, setEditingRec] = useState<RecurringRuleDTO | null>(null);
  const [recName, setRecName] = useState("");
  const [recType, setRecType] = useState<"income" | "expense">("expense");
  const [recCatId, setRecCatId] = useState<number | "">("");
  const [recEntity, setRecEntity] = useState<EntityType>("family");
  const [recPaymentMethod, setRecPaymentMethod] = useState<PaymentMethod>("bank");
  const [recAmount, setRecAmount] = useState("");
  const [recInterval, setRecInterval] = useState("1");
  const [recAmortize, setRecAmortize] = useState("1");
  const [recDay, setRecDay] = useState("5");
  const [recDue, setRecDue] = useState(() => getTodayVN());

  const loadSettings = useCallback(async () => {
    setLoadError(null);
    try {
      const [meRes, catRes, recRes] = await Promise.all([
        apiFetch<{ user: { display_name: string } }>("/api/v1/auth/me"),
        apiFetch<{ categories: CategoryDTO[] }>("/api/v1/settings/categories"),
        apiFetch<{ items: RecurringRuleDTO[] }>("/api/v1/recurring?include_inactive=true"),
      ]);
      setUserDisplay(meRes.user.display_name);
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
      const msg = err instanceof Error ? err.message : "Không thể tải cài đặt";
      setLoadError(msg);
      showToast(msg, "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<{ user: { display_name: string } }>("/api/v1/auth/me"),
      apiFetch<{ categories: CategoryDTO[] }>("/api/v1/settings/categories"),
      apiFetch<{ items: RecurringRuleDTO[] }>("/api/v1/recurring?include_inactive=true"),
    ])
      .then(([meRes, catRes, recRes]) => {
        if (!active) return;
        setLoadError(null);
        setUserDisplay(meRes.user.display_name);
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
        if (active) {
          const msg = err instanceof Error ? err.message : "Không thể tải cài đặt";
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
    if (!catModalOpen && !recModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !savingId) {
        setCatModalOpen(false);
        setRecModalOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [catModalOpen, recModalOpen, savingId]);

  function updateShop1Pct(catId: number, nextShop1: number) {
    setAllocDrafts((prev) => {
      const cur = prev[catId] ?? { shop1_pct: 50, shop2_pct: 0, family_pct: 50 };
      const clampedShop1 = Math.max(0, Math.min(100, nextShop1));
      const clampedShop2 = Math.min(cur.shop2_pct, 100 - clampedShop1);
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
      setCategories((prev) =>
        prev.map((c) => (c.id === catId ? { ...c, allocation_rule: { ...draft } } : c))
      );
      showToast("Đã cập nhật tỷ lệ phân bổ (áp dụng cho giao dịch mới)");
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

  function openNewRecurring() {
    setEditingRec(null);
    const defaultType: "income" | "expense" = "expense";
    const first = categories.find((c) => c.type === defaultType && c.is_active !== false);
    setRecName("");
    setRecType(defaultType);
    setRecCatId(first?.id ?? "");
    setRecEntity(first?.default_entity ?? "family");
    setRecPaymentMethod("bank");
    setRecAmount("");
    setRecInterval("1");
    setRecAmortize(String(first?.default_amortize_months ?? 1));
    setRecDay("5");
    setRecDue(getTodayVN());
    setRecModalOpen(true);
  }

  function openEditRecurring(rule: RecurringRuleDTO) {
    setEditingRec(rule);
    setRecName(rule.name);
    setRecType(rule.type);
    setRecCatId(rule.category_id);
    setRecEntity(rule.entity);
    setRecPaymentMethod(rule.payment_method);
    setRecAmount(String(rule.amount));
    setRecInterval(String(rule.interval_months));
    setRecAmortize(String(rule.amortize_months));
    setRecDay(String(rule.day_of_month));
    setRecDue(rule.next_due_date);
    setRecModalOpen(true);
  }

  function handleRecTypeChange(nextType: "income" | "expense") {
    setRecType(nextType);
    const list = categories.filter((c) => c.type === nextType && c.is_active !== false);
    const currentValid = list.some((c) => c.id === recCatId);
    if (!currentValid) {
      const first = list[0];
      if (first) {
        setRecCatId(first.id);
        setRecEntity(first.default_entity);
      } else {
        setRecCatId("");
        if (recEntity === "shared") setRecEntity("family");
      }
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
    const payload = {
      name: recName.trim(),
      type: recType,
      entity: recEntity,
      category_id: Number(recCatId),
      amount,
      payment_method: recPaymentMethod,
      interval_months: Math.min(24, Math.max(1, Number(recInterval) || 1)),
      amortize_months: Math.min(24, Math.max(1, Number(recAmortize) || 1)),
      day_of_month: Math.min(28, Math.max(1, Number(recDay) || 1)),
      next_due_date: recDue,
    };
    try {
      if (editingRec) {
        await apiFetch(`/api/v1/recurring/${editingRec.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        showToast("Đã cập nhật khoản định kỳ");
      } else {
        await apiFetch("/api/v1/recurring", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        showToast("Đã thêm khoản định kỳ");
      }
      setRecModalOpen(false);
      setEditingRec(null);
      setRecName("");
      setRecAmount("");
      await loadSettings();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Lưu khoản định kỳ thất bại", "error");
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

  const dirtyAllocCount = useMemo(
    () =>
      sharedCategories.filter((cat) => {
        const saved = cat.allocation_rule ?? { shop1_pct: 50, shop2_pct: 0, family_pct: 50 };
        const draft = allocDrafts[cat.id] ?? saved;
        return (
          draft.shop1_pct !== saved.shop1_pct ||
          draft.shop2_pct !== saved.shop2_pct ||
          draft.family_pct !== saved.family_pct
        );
      }).length,
    [sharedCategories, allocDrafts]
  );

  const activeCategoryCount = useMemo(
    () => categories.filter((c) => c.is_active !== false).length,
    [categories]
  );
  const activeRecurringCount = useMemo(
    () => recurring.filter((r) => r.is_active).length,
    [recurring]
  );

  const selectedRecCategory = useMemo(
    () => categories.find((c) => c.id === recCatId) ?? null,
    [categories, recCatId]
  );
  const parsedRecAmount = Number(recAmount.replace(/\D/g, "")) || 0;

  return (
    <AppShell title="Cài đặt hệ thống" userDisplayName={userDisplay}>
      <div className="space-y-4">
        {loadError && categories.length === 0 ? (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-danger-border bg-danger-bg px-4 py-3 text-xs text-danger-text">
            <span>{loadError}</span>
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                void loadSettings();
              }}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-expense-solid px-3 py-1.5 font-bold text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Thử lại
            </button>
          </div>
        ) : null}

        {/* 0. Appearance & Mood Themes */}
        <section className="rounded-2xl border border-line bg-surface p-4 shadow-xs">
          <button
            type="button"
            aria-expanded={openSections.appearance}
            onClick={() => toggleSection("appearance")}
            className="flex w-full items-center justify-between gap-2 text-left"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
                <Palette className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h2 className="text-sm font-bold text-ink">Giao diện &amp; Tông màu</h2>
                  <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-bold text-accent-soft-fg">
                    <span
                      aria-hidden="true"
                      className="theme-swatch-preview h-2 w-2 rounded-full"
                      style={{ backgroundColor: currentThemePreset.swatches.accent }}
                    />
                    {currentThemePreset.name}
                  </span>
                </div>
                <p className="text-[11px] text-ink-muted">
                  Đổi màu theo tâm trạng · Lưu riêng cho tài khoản của bạn
                </p>
              </div>
            </div>
            {openSections.appearance ? (
              <ChevronUp className="h-4 w-4 shrink-0 text-ink-faint" />
            ) : (
              <ChevronDown className="h-4 w-4 shrink-0 text-ink-faint" />
            )}
          </button>

          {openSections.appearance ? (
            <div className="mt-3 border-t border-line-subtle pt-3">
              <div
                role="radiogroup"
                aria-label="Chọn tông màu giao diện"
                className="grid grid-cols-2 gap-2.5"
              >
                {THEME_PRESETS.map((preset) => {
                  const selected = preset.id === theme;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => void handleSelectTheme(preset.id)}
                      className={`group flex flex-col rounded-xl border p-2.5 text-left transition-all ${
                        selected
                          ? "border-accent-solid bg-accent-soft ring-2 ring-accent-ring/25"
                          : "border-line bg-surface-subtle hover:border-accent-border-hover"
                      }`}
                    >
                      {/* Mini preview card */}
                      <div
                        className="theme-swatch-preview mb-2 flex h-11 w-full items-center justify-between rounded-lg border px-2 py-1.5"
                        style={{
                          background: preset.swatches.previewBg ?? preset.swatches.page,
                          borderColor:
                            preset.mode === "dark"
                              ? "rgba(255,255,255,0.14)"
                              : "rgba(15,23,42,0.08)",
                        }}
                      >
                        <div
                          className="flex h-full w-3/5 flex-col justify-center gap-1 rounded-md px-1.5 shadow-2xs"
                          style={{ backgroundColor: preset.swatches.surface }}
                        >
                          <span
                            className="h-1.5 w-8 rounded-full"
                            style={{ backgroundColor: preset.swatches.accent }}
                          />
                          <span
                            className="h-1.5 w-11 rounded-full"
                            style={{ backgroundColor: preset.swatches.soft }}
                          />
                        </div>
                        <div className="flex flex-col items-end gap-1">
                          <span
                            className="h-4 w-4 rounded-full shadow-2xs"
                            style={{ backgroundColor: preset.swatches.accent }}
                          />
                          {preset.atmosphere === "cosmic" ? (
                            <Sparkles className="h-2.5 w-2.5 text-amber-300" aria-hidden="true" />
                          ) : preset.mode === "dark" ? (
                            <Moon className="h-2.5 w-2.5 text-slate-300" aria-hidden="true" />
                          ) : null}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate text-xs font-bold text-ink">{preset.name}</span>
                        {selected ? (
                          <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-accent-solid text-accent-fg">
                            <Check className="h-2.5 w-2.5 stroke-[3]" />
                          </span>
                        ) : null}
                      </div>
                      <span className="mt-0.5 truncate text-[10px] text-ink-muted">
                        {preset.mood}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="mt-2.5 text-[11px] text-ink-muted">
                Chạm để đổi ngay toàn ứng dụng. Màu sắc được đồng bộ theo tài khoản{" "}
                <span className="font-semibold text-ink-secondary">{userDisplay || "hiện tại"}</span>
                , không làm đổi giao diện của người còn lại.
              </p>
            </div>
          ) : null}
        </section>

        {/* 1. Shared allocation rules */}
        <section className="rounded-2xl border border-line bg-surface p-4 shadow-xs">
          <button
            type="button"
            aria-expanded={openSections.allocations}
            onClick={() => toggleSection("allocations")}
            className="flex w-full items-center justify-between gap-2 text-left"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
                <SlidersHorizontal className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h2 className="text-sm font-bold text-ink">
                    Tỷ lệ chia giỏ Chung (T1 + Nhà)
                  </h2>
                  {dirtyAllocCount > 0 ? (
                    <span className="rounded-full bg-warn-pill-bg px-2 py-0.5 text-[10px] font-bold text-warn-pill-text">
                      {dirtyAllocCount} chưa lưu
                    </span>
                  ) : null}
                </div>
                <p className="text-[11px] text-ink-muted">
                  {loading ? "Đang tải..." : `${sharedCategories.length} danh mục · Tổng 3 bên = 100%`}
                </p>
              </div>
            </div>
            {openSections.allocations ? (
              <ChevronUp className="h-4 w-4 shrink-0 text-ink-faint" />
            ) : (
              <ChevronDown className="h-4 w-4 shrink-0 text-ink-faint" />
            )}
          </button>

          {openSections.allocations ? (
            <div className="mt-3 border-t border-line-subtle pt-3">
              {loading ? (
                <div className="h-24 animate-pulse rounded-xl bg-surface-muted" />
              ) : (
                <div className="space-y-3">
                  {sharedCategories.map((cat) => {
                    const savedRule = cat.allocation_rule ?? {
                      shop1_pct: 50,
                      shop2_pct: 0,
                      family_pct: 50,
                    };
                    const draft = allocDrafts[cat.id] ?? savedRule;
                    const isDirty =
                      draft.shop1_pct !== savedRule.shop1_pct ||
                      draft.shop2_pct !== savedRule.shop2_pct ||
                      draft.family_pct !== savedRule.family_pct;
                    return (
                      <div
                        key={cat.id}
                        className="space-y-2 rounded-xl border border-line bg-surface-subtle p-3"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-ink">{cat.name}</span>
                          <button
                            type="button"
                            disabled={savingId === `alloc-${cat.id}`}
                            onClick={() => saveAllocation(cat.id)}
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold disabled:opacity-60 ${
                              isDirty
                                ? "bg-amber-600 text-white hover:bg-amber-700"
                                : "bg-accent-solid text-accent-fg hover:bg-accent-solid-hover"
                            }`}
                          >
                            <Save className="h-3 w-3" />
                            {isDirty ? "Lưu thay đổi" : "Lưu"}
                          </button>
                        </div>

                        <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
                          <div className="rounded-lg border border-line bg-surface p-1.5">
                            <div className="text-ink-muted">Tiệm 1</div>
                            <div className="font-mono font-bold text-alloc-shop1">
                              {draft.shop1_pct}%
                            </div>
                          </div>
                          <div className="rounded-lg border border-line bg-surface p-1.5">
                            <div className="text-ink-muted">Tiệm 2</div>
                            <div className="font-mono font-bold text-alloc-shop2">
                              {draft.shop2_pct}%
                            </div>
                          </div>
                          <div className="rounded-lg border border-line bg-surface p-1.5">
                            <div className="text-ink-muted">Gia đình</div>
                            <div className="font-mono font-bold text-alloc-family">
                              {draft.family_pct}%
                            </div>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <label className="flex items-center justify-between text-[11px] text-ink-secondary">
                            <span>Tiệm 1 ({draft.shop1_pct}%)</span>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              step={1}
                              value={draft.shop1_pct}
                              onChange={(e) => updateShop1Pct(cat.id, Number(e.target.value))}
                              className="w-40"
                            />
                          </label>
                          <label className="flex items-center justify-between text-[11px] text-ink-secondary">
                            <span>Tiệm 2 ({draft.shop2_pct}%)</span>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              step={1}
                              value={draft.shop2_pct}
                              onChange={(e) => updateShop2Pct(cat.id, Number(e.target.value))}
                              className="w-40 accent-violet-600"
                            />
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : null}
        </section>

        {/* 2. Smart Categories */}
        <section className="rounded-2xl border border-line bg-surface p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              aria-expanded={openSections.categories}
              onClick={() => toggleSection("categories")}
              className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-surface-muted text-ink-secondary">
                <Tag className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-ink">Danh mục thông minh</h2>
                <p className="text-[11px] text-ink-muted">
                  {loading
                    ? "Đang tải..."
                    : `${activeCategoryCount}/${categories.length} danh mục đang bật`}
                </p>
              </div>
            </button>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={openNewCategory}
                className="inline-flex items-center gap-1 rounded-xl bg-accent-solid px-2.5 py-1.5 text-xs font-bold text-accent-fg hover:bg-accent-solid-hover"
              >
                <Plus className="h-3.5 w-3.5" /> Thêm
              </button>
              <button
                type="button"
                aria-expanded={openSections.categories}
                aria-label="Mở rộng danh mục thông minh"
                onClick={() => toggleSection("categories")}
                className="rounded-lg p-1.5 text-ink-faint hover:bg-surface-muted"
              >
                {openSections.categories ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          {openSections.categories ? (
            <div className="mt-3 border-t border-line-subtle pt-2">
              {loading ? (
                <div className="h-24 animate-pulse rounded-xl bg-surface-muted" />
              ) : (
                <div className="divide-y divide-line-subtle">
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
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-muted text-ink-secondary">
                          <CategoryIcon name={cat.icon} className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold text-ink">{cat.name}</div>
                          <div className="text-[11px] text-ink-muted">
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
                        className="rounded-lg p-1.5 text-ink-faint hover:bg-surface-muted hover:text-ink-secondary"
                      >
                        {cat.is_active === false ? (
                          <Eye className="h-4 w-4" />
                        ) : (
                          <EyeOff className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}
        </section>

        {/* 3. Recurring rules */}
        <section className="rounded-2xl border border-line bg-surface p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              aria-expanded={openSections.recurring}
              onClick={() => toggleSection("recurring")}
              className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-surface-muted text-ink-secondary">
                <CalendarClock className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-ink">Quản lý khoản định kỳ</h2>
                <p className="text-[11px] text-ink-muted">
                  {loading
                    ? "Đang tải..."
                    : `${activeRecurringCount}/${recurring.length} khoản đang bật`}
                </p>
              </div>
            </button>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={openNewRecurring}
                className="inline-flex items-center gap-1 rounded-xl bg-accent-solid px-2.5 py-1.5 text-xs font-bold text-accent-fg hover:bg-accent-solid-hover"
              >
                <Plus className="h-3.5 w-3.5" /> Thêm
              </button>
              <button
                type="button"
                aria-expanded={openSections.recurring}
                aria-label="Mở rộng quản lý khoản định kỳ"
                onClick={() => toggleSection("recurring")}
                className="rounded-lg p-1.5 text-ink-faint hover:bg-surface-muted"
              >
                {openSections.recurring ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          {openSections.recurring ? (
            <div className="mt-3 border-t border-line-subtle pt-2">
              {loading ? (
                <div className="h-24 animate-pulse rounded-xl bg-surface-muted" />
              ) : (
                <div className="divide-y divide-line-subtle">
                  {recurring.map((r) => (
                    <div
                      key={r.id}
                      className={`flex items-center justify-between gap-2 py-2.5 text-xs ${
                        !r.is_active ? "opacity-45" : ""
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => openEditRecurring(r)}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 font-bold text-ink">
                            <span className="truncate">{r.name}</span>
                            <Pencil className="h-3 w-3 shrink-0 text-ink-faint" />
                          </div>
                          <div className="text-[11px] text-ink-muted">
                            {formatVND(r.amount)} · {r.interval_months}T/lần · Kỳ tới {r.next_due_date}
                          </div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleRecurringActive(r)}
                        className="shrink-0 rounded-lg border border-line px-2.5 py-1 text-[11px] font-semibold text-ink-secondary hover:bg-surface-subtle"
                      >
                        {r.is_active ? "Tắt" : "Bật"}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}
        </section>
      </div>

      {/* Category Modal */}
      {catModalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-backdrop sm:items-center"
          onClick={(e) => {
            if (e.target === e.currentTarget && !savingId) setCatModalOpen(false);
          }}
        >
          <div className="w-full max-w-md rounded-t-3xl border border-line bg-surface p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl sm:rounded-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-bold text-ink">
                {editingCat ? "Sửa danh mục" : "Thêm danh mục mới"}
              </h3>
              <button
                type="button"
                onClick={() => setCatModalOpen(false)}
                className="rounded-full p-2 text-ink-faint hover:bg-surface-muted"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={submitCategory} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-ink-secondary">
                  Tên danh mục
                </label>
                <input
                  type="text"
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  className="w-full rounded-xl border border-line bg-surface-subtle px-3 py-2 text-ink outline-none focus:border-accent-ring focus:bg-surface"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {!editingCat ? (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-ink-secondary">Loại</label>
                    <select
                      value={catType}
                      onChange={(e) => setCatType(e.target.value as "income" | "expense")}
                      className="w-full rounded-xl border border-line bg-surface-subtle px-3 py-2 text-ink outline-none focus:border-accent-ring focus:bg-surface"
                    >
                      <option value="expense">Chi</option>
                      <option value="income">Thu</option>
                    </select>
                  </div>
                ) : null}

                <div>
                  <label className="mb-1 block text-xs font-semibold text-ink-secondary">
                    Giỏ mặc định
                  </label>
                  <select
                    value={catEntity}
                    onChange={(e) => setCatEntity(e.target.value as EntityType)}
                    className="w-full rounded-xl border border-line bg-surface-subtle px-3 py-2 text-ink outline-none focus:border-accent-ring focus:bg-surface"
                  >
                    {(Object.keys(ENTITY_LABELS) as EntityType[]).map((k) => (
                      <option key={k} value={k}>
                        {ENTITY_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-ink-secondary">
                    Chia mặc định (tháng)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={24}
                    value={catAmortize}
                    onChange={(e) => setCatAmortize(e.target.value)}
                    className="w-full rounded-xl border border-line bg-surface-subtle px-3 py-2 text-ink outline-none focus:border-accent-ring focus:bg-surface"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-ink-secondary">Icon</label>
                  <select
                    value={catIcon}
                    onChange={(e) => setCatIcon(e.target.value)}
                    className="w-full rounded-xl border border-line bg-surface-subtle px-3 py-2 text-ink outline-none focus:border-accent-ring focus:bg-surface"
                  >
                    {AVAILABLE_ICON_OPTIONS.map((ic) => (
                      <option key={ic} value={ic}>
                        {ic}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-ink-secondary">
                <input
                  type="checkbox"
                  checked={catAskShop}
                  onChange={(e) => setCatAskShop(e.target.checked)}
                  className="h-4 w-4"
                />
                Hỏi chọn Tiệm 1 / Tiệm 2 khi nhập nhanh
              </label>

              <button
                type="submit"
                disabled={savingId === "cat-modal"}
                className="w-full rounded-xl bg-accent-solid py-3 text-sm font-bold text-accent-fg hover:bg-accent-solid-hover disabled:opacity-60"
              >
                {savingId === "cat-modal" ? "Đang lưu..." : "Lưu danh mục"}
              </button>
            </form>
          </div>
        </div>
      ) : null}

      {/* Add / Edit Recurring Modal */}
      {recModalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-backdrop sm:items-center"
          onClick={(e) => {
            if (e.target === e.currentTarget && !savingId) setRecModalOpen(false);
          }}
        >
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-line bg-surface p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl sm:rounded-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-bold text-ink">
                {editingRec ? "Sửa khoản định kỳ" : "Thêm khoản định kỳ"}
              </h3>
              <button
                type="button"
                onClick={() => setRecModalOpen(false)}
                className="rounded-full p-2 text-ink-faint hover:bg-surface-muted"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={submitRecurring} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-ink-secondary">Tên khoản</label>
                <input
                  type="text"
                  value={recName}
                  onChange={(e) => setRecName(e.target.value)}
                  placeholder="VD: Học phí con..."
                  className="w-full rounded-xl border border-line bg-surface-subtle px-3 py-2 text-ink outline-none placeholder:text-ink-faint focus:border-accent-ring focus:bg-surface"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-ink-secondary">Loại</label>
                  <select
                    value={recType}
                    onChange={(e) => handleRecTypeChange(e.target.value as "income" | "expense")}
                    className="w-full rounded-xl border border-line bg-surface-subtle px-3 py-2 text-ink outline-none focus:border-accent-ring focus:bg-surface"
                  >
                    <option value="expense">Chi</option>
                    <option value="income">Thu</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-ink-secondary">Giỏ</label>
                  <select
                    value={recEntity}
                    onChange={(e) => setRecEntity(e.target.value as EntityType)}
                    className="w-full rounded-xl border border-line bg-surface-subtle px-3 py-2 text-ink outline-none focus:border-accent-ring focus:bg-surface"
                  >
                    {(Object.keys(ENTITY_LABELS) as EntityType[]).map((k) => (
                      <option
                        key={k}
                        value={k}
                        disabled={k === "shared" && !selectedRecCategory?.allocation_rule}
                      >
                        {ENTITY_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-ink-secondary">Danh mục</label>
                  <select
                    value={recCatId}
                    onChange={(e) => {
                      const nextId = e.target.value ? Number(e.target.value) : "";
                      setRecCatId(nextId);
                      if (typeof nextId === "number") {
                        const found = categories.find((c) => c.id === nextId);
                        if (found) {
                          setRecEntity(found.default_entity);
                        }
                      }
                    }}
                    className="w-full rounded-xl border border-line bg-surface-subtle px-3 py-2 text-ink outline-none focus:border-accent-ring focus:bg-surface"
                  >
                    {categories
                      .filter(
                        (c) =>
                          c.type === recType && (c.is_active !== false || c.id === recCatId)
                      )
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-ink-secondary">
                    Thanh toán
                  </label>
                  <select
                    value={recPaymentMethod}
                    onChange={(e) => setRecPaymentMethod(e.target.value as PaymentMethod)}
                    className="w-full rounded-xl border border-line bg-surface-subtle px-3 py-2 text-ink outline-none focus:border-accent-ring focus:bg-surface"
                  >
                    <option value="bank">Chuyển khoản</option>
                    <option value="cash">Tiền mặt</option>
                  </select>
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-semibold text-ink-secondary">Số tiền (VNĐ)</label>
                  <span className="font-mono text-xs font-bold text-accent">
                    {formatVND(parsedRecAmount)}
                  </span>
                </div>
                <input
                  type="text"
                  inputMode="numeric"
                  value={recAmount}
                  onChange={(e) => setRecAmount(e.target.value.replace(/\D/g, ""))}
                  placeholder="3500000"
                  className="w-full rounded-xl border border-line bg-surface-subtle px-3 py-2 font-bold text-ink outline-none placeholder:text-ink-faint focus:border-accent-ring focus:bg-surface"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-ink-secondary">
                    Chu kỳ (T)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={24}
                    value={recInterval}
                    onChange={(e) => setRecInterval(e.target.value)}
                    className="w-full rounded-xl border border-line bg-surface-subtle px-2.5 py-2 text-ink outline-none focus:border-accent-ring focus:bg-surface"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-ink-secondary">
                    Chia P&L (T)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={24}
                    value={recAmortize}
                    onChange={(e) => setRecAmortize(e.target.value)}
                    className="w-full rounded-xl border border-line bg-surface-subtle px-2.5 py-2 text-ink outline-none focus:border-accent-ring focus:bg-surface"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-ink-secondary">
                    Ngày hàng T
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={28}
                    value={recDay}
                    onChange={(e) => setRecDay(e.target.value)}
                    className="w-full rounded-xl border border-line bg-surface-subtle px-2.5 py-2 text-ink outline-none focus:border-accent-ring focus:bg-surface"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-ink-secondary">
                  Ngày đến hạn tiếp theo
                </label>
                <input
                  type="date"
                  value={recDue}
                  onChange={(e) => setRecDue(e.target.value)}
                  className="w-full rounded-xl border border-line bg-surface-subtle px-3 py-2 text-ink outline-none focus:border-accent-ring focus:bg-surface"
                />
              </div>

              <button
                type="submit"
                disabled={savingId === "rec-modal"}
                className="w-full rounded-xl bg-accent-solid py-3 text-sm font-bold text-accent-fg hover:bg-accent-solid-hover disabled:opacity-60"
              >
                {savingId === "rec-modal"
                  ? "Đang lưu..."
                  : editingRec
                    ? "Lưu thay đổi"
                    : "Tạo khoản định kỳ"}
              </button>
            </form>
          </div>
        </div>
      ) : null}
    </AppShell>
  );
}

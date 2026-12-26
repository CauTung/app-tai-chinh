"use client";

import React, { useState } from "react";
import { Lock, Wallet } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTheme } from "@/components/ThemeProvider";
import { useToast } from "@/components/ToastProvider";
import { apiFetch } from "@/lib/client-api";
import { resolveThemeId } from "@/lib/theme";

export default function LoginPage() {
  const router = useRouter();
  const { showToast } = useToast();
  const { applyThemeLocally } = useTheme();
  const [username, setUsername] = useState<"wife" | "husband">("wife");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!password) {
      showToast("Vui lòng nhập mật khẩu", "error");
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{
        user?: { theme?: string };
      }>("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({ username, password }),
      });
      if (res.user?.theme) {
        applyThemeLocally(resolveThemeId(res.user.theme));
      }
      showToast("Đăng nhập thành công");
      router.push("/");
      router.refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Đăng nhập thất bại", "error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center bg-page px-5 py-10">
      <div className="rounded-3xl border border-line bg-surface p-6 shadow-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-accent-solid text-accent-fg shadow-sm">
            <Wallet className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-bold text-ink">Sổ Thu Chi Gia Đình</h1>
          <p className="mt-1 text-xs text-ink-muted">
            Quản lý dòng tiền Gia đình · Tiệm 1 · Tiệm 2
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-muted">
              Chọn người dùng
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setUsername("wife")}
                className={`rounded-xl border py-3 text-sm font-bold transition-all ${
                  username === "wife"
                    ? "border-accent-solid bg-accent-soft text-accent-soft-fg ring-2 ring-accent-ring/20"
                    : "border-line bg-surface-subtle text-ink-secondary"
                }`}
              >
                Vợ
              </button>
              <button
                type="button"
                onClick={() => setUsername("husband")}
                className={`rounded-xl border py-3 text-sm font-bold transition-all ${
                  username === "husband"
                    ? "border-accent-solid bg-accent-soft text-accent-soft-fg ring-2 ring-accent-ring/20"
                    : "border-line bg-surface-subtle text-ink-secondary"
                }`}
              >
                Chồng
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-muted">
              Mật khẩu / PIN
            </label>
            <div className="flex items-center gap-2 rounded-xl border border-line bg-surface-subtle px-3 py-2.5 focus-within:border-accent-ring focus-within:bg-surface focus-within:ring-4 focus-within:ring-accent-ring/15">
              <Lock className="h-4 w-4 text-ink-faint" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Nhập mật khẩu..."
                autoComplete="current-password"
                className="w-full bg-transparent text-ink outline-none placeholder:text-ink-faint"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-accent-solid py-3.5 text-sm font-bold text-accent-fg shadow-sm hover:bg-accent-solid-hover disabled:opacity-60"
          >
            {submitting ? "Đang đăng nhập..." : "Vào sổ thu chi"}
          </button>
        </form>
      </div>

      <p className="mt-5 text-center text-xs text-ink-faint">
        Phiên đăng nhập duy trì 180 ngày trên trình duyệt PWA.
      </p>
    </div>
  );
}

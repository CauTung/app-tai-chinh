"use client";

import React, { useState } from "react";
import { Lock, Wallet } from "lucide-react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/client-api";
import { useToast } from "@/components/ToastProvider";

export default function LoginPage() {
  const router = useRouter();
  const { showToast } = useToast();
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
      await apiFetch("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({ username, password }),
      });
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
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center bg-slate-50 px-5 py-10">
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-700 text-white shadow-sm">
            <Wallet className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">Sổ Thu Chi Gia Đình</h1>
          <p className="mt-1 text-xs text-slate-500">
            Quản lý dòng tiền Gia đình · Tiệm 1 · Tiệm 2
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
              Chọn người dùng
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setUsername("wife")}
                className={`rounded-xl border py-3 text-sm font-bold transition-all ${
                  username === "wife"
                    ? "border-teal-700 bg-teal-50 text-teal-800 ring-2 ring-teal-700/20"
                    : "border-slate-200 bg-white text-slate-600"
                }`}
              >
                Vợ
              </button>
              <button
                type="button"
                onClick={() => setUsername("husband")}
                className={`rounded-xl border py-3 text-sm font-bold transition-all ${
                  username === "husband"
                    ? "border-teal-700 bg-teal-50 text-teal-800 ring-2 ring-teal-700/20"
                    : "border-slate-200 bg-white text-slate-600"
                }`}
              >
                Chồng
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
              Mật khẩu / PIN
            </label>
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 focus-within:border-teal-600 focus-within:bg-white focus-within:ring-4 focus-within:ring-teal-600/15">
              <Lock className="h-4 w-4 text-slate-400" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Nhập mật khẩu..."
                autoComplete="current-password"
                className="w-full bg-transparent text-slate-900 outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-teal-700 py-3.5 text-sm font-bold text-white shadow-sm hover:bg-teal-800 disabled:opacity-60"
          >
            {submitting ? "Đang đăng nhập..." : "Vào sổ thu chi"}
          </button>
        </form>
      </div>

      <p className="mt-5 text-center text-xs text-slate-400">
        Phiên đăng nhập duy trì 180 ngày trên trình duyệt PWA.
      </p>
    </div>
  );
}

"use client";

import React, { useEffect, useState } from "react";
import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { BottomNav } from "./BottomNav";
import { apiFetch } from "@/lib/client-api";

export function AppShell({
  title,
  userDisplayName,
  children,
}: {
  title: string;
  userDisplayName?: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [confirmLogout, setConfirmLogout] = useState(false);

  useEffect(() => {
    if (!confirmLogout) return;
    const timer = setTimeout(() => setConfirmLogout(false), 3500);
    return () => clearTimeout(timer);
  }, [confirmLogout]);

  async function handleLogout() {
    if (!confirmLogout) {
      setConfirmLogout(true);
      return;
    }
    await apiFetch("/api/v1/auth/logout", { method: "POST" }).catch(() => undefined);
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col bg-slate-50">
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200/80 bg-white/90 px-4 py-3 backdrop-blur-md">
        <div>
          <h1 className="text-base font-bold tracking-tight text-slate-900">{title}</h1>
        </div>
        <div className="flex items-center gap-2">
          {userDisplayName ? (
            <span className="rounded-full bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-800">
              {userDisplayName}
            </span>
          ) : null}
          <button
            type="button"
            onClick={handleLogout}
            title="Đăng xuất"
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors ${
              confirmLogout
                ? "bg-rose-50 text-rose-600 ring-1 ring-rose-200"
                : "text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            }`}
          >
            <LogOut className="h-4 w-4" />
            {confirmLogout ? <span>Thoát?</span> : null}
          </button>
        </div>
      </header>

      <main className="flex-1 px-4 pt-3 pb-28">{children}</main>

      <BottomNav />
    </div>
  );
}

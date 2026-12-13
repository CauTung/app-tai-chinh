"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarCheck, LayoutDashboard, PlusCircle, Settings, Store } from "lucide-react";

const NAV_ITEMS = [
  { href: "/", label: "Nhập nhanh", icon: PlusCircle },
  { href: "/shift-close", label: "Chốt ca", icon: Store },
  { href: "/dashboard", label: "Báo cáo", icon: LayoutDashboard },
  { href: "/tasks", label: "Định kỳ", icon: CalendarCheck },
  { href: "/settings", label: "Cài đặt", icon: Settings },
];

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Điều hướng chính"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-md"
    >
      <div className="mx-auto grid max-w-md grid-cols-5 pt-1.5 pb-[calc(0.5rem+env(safe-area-inset-bottom))]">
        {NAV_ITEMS.map((item) => {
          const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium transition-colors ${
                active ? "text-teal-700" : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <Icon className={`h-5 w-5 ${active ? "stroke-[2.3]" : "stroke-[1.8]"}`} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

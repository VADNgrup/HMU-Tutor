"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, LogOut } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useAuth } from "@/context/AuthContext";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const navItems = [
  { label: "Tổng quan", href: "/dashboard" },
  { label: "Cố vấn ảo", href: "/advisor" },
  { label: "Đánh giá và ôn luyện", href: "/assessment" },
  { label: "Kho tài liệu", href: "/resources" },
  { label: "Thi Chạy trạm OSCE", href: "/osce" },
];

const roleLabelMap: Record<string, string> = {
  SYSTEM_ADMIN: "Quản trị viên",
  TEACHER: "Giảng viên",
  RESIDENT: "Bác sĩ Nội trú",
  STUDENT: "Sinh viên",
};

export function Header() {
  const pathname = usePathname();
  const { user, logout } = useAuth();

  const displayName = user?.full_name || "BS. Văn A";
  const displayRole = user?.role ? roleLabelMap[user.role] || user.role : "Bác sĩ Nội trú";
  const initials = displayName
    .split(" ")
    .filter(Boolean)
    .slice(-2)
    .map((n) => n[0])
    .join("")
    .toUpperCase();

  return (
    <header className="sticky top-0 z-50 w-full border-b border-slate-100 bg-white">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/dashboard" className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-500 font-bold text-xs">
            HMU
          </div>
          <div className="flex flex-col">
            <span className="text-base font-bold tracking-tight text-slate-800">
              OSCE
            </span>
            <span className="text-[11px] text-slate-400 -mt-1 font-normal">
              Hệ thống ôn luyện
            </span>
          </div>
        </Link>

        <nav className="hidden items-center gap-1 md:flex">
          {navItems.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-blue-50 text-blue-600 font-semibold"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-4">
          <button
            type="button"
            className="relative rounded-full p-2 text-slate-500 hover:bg-slate-50 hover:text-slate-700 transition-colors"
          >
            <Bell className="h-5 w-5" />
            <span className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-[10px] font-semibold text-white">
              3
            </span>
          </button>

          <div className="h-6 w-px bg-slate-200" />

          <DropdownMenu>
            <DropdownMenuTrigger className="flex items-center gap-3 rounded-lg p-1 transition-colors hover:bg-slate-50 cursor-pointer outline-none">
              <div className="flex flex-col text-right">
                <span className="text-sm font-bold text-slate-800 leading-none">
                  {displayName}
                </span>
                <span className="text-xs text-slate-400 mt-1 leading-none font-normal">
                  {displayRole}
                </span>
              </div>

              <div className="relative">
                <Avatar className="h-9 w-9">
                  {user?.avatar_url && (
                    <AvatarImage src={user.avatar_url} alt={displayName} />
                  )}
                  <AvatarFallback className="bg-blue-100 text-blue-700 font-medium text-xs">
                    {initials}
                  </AvatarFallback>
                </Avatar>
                <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500" />
              </div>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem
                onClick={logout}
                className="text-rose-600 focus:text-rose-600 cursor-pointer"
              >
                <LogOut className="mr-2 h-4 w-4" />
                Đăng xuất
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}

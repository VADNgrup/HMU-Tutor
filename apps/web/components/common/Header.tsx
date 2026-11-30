"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, Menu, ShieldCheck, User as UserIcon } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useAuth } from "@/context/AuthContext";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

const navItems = [
  { label: "Trang chủ", href: "/trang-chu" },
  { label: "Cố vấn Học tập", href: "/co-van" },
  { label: "Đánh giá Năng lực", href: "/danh-gia" },
  { label: "Thi Chạy trạm OSCE", href: "/chay-tram" },
  { label: "Kho Học liệu", href: "/tai-lieu" },
];

const roleLabelMap: Record<string, string> = {
  SYSTEM_ADMIN: "Quản trị viên",
  TEACHER: "Giảng viên",
  RESIDENT: "Bác sĩ Nội trú",
  STUDENT: "Sinh viên",
};

export function Header() {
  const router = useRouter();
  const pathname = usePathname();
  const { user, loading, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const displayName = user?.full_name || (loading ? "Đang tải..." : "Học viên");
  const displayRole = user?.role ? roleLabelMap[user.role] || user.role : (loading ? "" : "Người học");
  const initials = displayName
    .split(" ")
    .filter(Boolean)
    .slice(-2)
    .map((n) => n[0])
    .join("")
    .toUpperCase() || "U";

  const isNavItemActive = (href: string) => {
    if (href === "/trang-chu") return pathname === "/trang-chu";
    return pathname === href || pathname.startsWith(href + "/");
  };

  return (
    <header className="sticky top-0 z-50 w-full border-b border-slate-100 bg-white/95 backdrop-blur-md">
      <div className="flex h-16 w-full items-center justify-between px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-4">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger className="flex lg:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer outline-none">
              <Menu className="h-5 w-5" />
            </SheetTrigger>
            <SheetContent side="left" className="w-72 p-6">
              <SheetHeader className="text-left mb-6">
                <div className="flex items-center gap-2.5">
                  <Image
                    src="/hmu-logo.svg"
                    alt="HMU Logo"
                    width={36}
                    height={36}
                    className="h-9 w-9 object-contain"
                  />
                  <div className="flex flex-col">
                    <SheetTitle className="text-xl font-bold tracking-tight text-slate-900 leading-tight">
                      vMedTAS
                    </SheetTitle>
                    <span className="text-xs text-slate-400 font-normal">
                      Hệ thống ôn luyện
                    </span>
                  </div>
                </div>
              </SheetHeader>
              <nav className="flex flex-col gap-1.5">
                {navItems.map((item) => {
                  const isActive = isNavItemActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className={`rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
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
            </SheetContent>
          </Sheet>

          <Link href="/trang-chu" className="flex items-center gap-2.5 select-none">
            <Image
              src="/hmu-logo.svg"
              alt="HMU Logo"
              width={36}
              height={36}
              className="h-9 w-9 object-contain"
              priority
            />
            <div className="flex flex-col">
              <span className="text-xl font-bold tracking-tight text-slate-900 leading-tight">
                vMedTAS
              </span>
              <span className="text-[11px] text-slate-400 font-normal leading-tight">
                Hệ thống ôn luyện
              </span>
            </div>
          </Link>
        </div>

        <nav className="hidden lg:flex items-center gap-6 xl:gap-8">
          {navItems.map((item) => {
            const isActive = isNavItemActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-lg px-4 py-2 text-sm transition-colors ${
                  isActive
                    ? "bg-blue-50 text-blue-600 font-semibold"
                    : "text-slate-600 font-normal hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-3 sm:gap-4">
          <DropdownMenu>
            <DropdownMenuTrigger className="flex items-center gap-3 rounded-lg p-1 transition-colors hover:bg-slate-50 cursor-pointer outline-none">
              <div className="hidden sm:flex flex-col text-right">
                <span className="text-sm font-bold text-slate-800 leading-none">
                  {displayName}
                </span>
                <span className="text-xs text-slate-400 mt-1 leading-none font-normal">
                  {displayRole}
                </span>
              </div>

              <div className="relative">
                <Avatar className="h-9 w-9 ring-1 ring-slate-200">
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
            <DropdownMenuContent
              align="end"
              sideOffset={8}
              className="w-56 rounded-none border border-slate-200 bg-white p-1.5 shadow-lg ring-0 divide-y divide-slate-100"
            >
              <div className="pb-1.5">
                <DropdownMenuItem
                  onClick={() => router.push("/ho-so")}
                  className="flex items-center gap-3 px-3.5 py-2.5 rounded-none text-sm font-semibold text-slate-700 hover:text-blue-900 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <UserIcon className="h-5 w-5 text-slate-600 shrink-0" />
                  <span>Hồ sơ cá nhân</span>
                </DropdownMenuItem>
              </div>

              {(user?.role === "SYSTEM_ADMIN" || user?.role === "TEACHER") && (
                <div className="py-1.5">
                  <DropdownMenuItem
                    onClick={() => router.push("/quan-tri")}
                    className="flex items-center gap-3 px-3.5 py-2.5 rounded-none text-sm font-semibold text-slate-700 hover:text-blue-900 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <ShieldCheck className="h-5 w-5 text-blue-700 shrink-0" />
                    <span>Khu vực Quản trị</span>
                  </DropdownMenuItem>
                </div>
              )}

              <div className="pt-1.5">
                <DropdownMenuItem
                  onClick={logout}
                  className="flex items-center gap-3 px-3.5 py-2.5 rounded-none text-sm font-semibold text-rose-700 hover:text-rose-900 hover:bg-rose-50 transition-colors cursor-pointer"
                >
                  <LogOut className="h-5 w-5 text-rose-600 shrink-0" />
                  <span>Đăng xuất</span>
                </DropdownMenuItem>
              </div>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}

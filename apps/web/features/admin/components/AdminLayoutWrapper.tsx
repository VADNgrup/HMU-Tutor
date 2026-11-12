"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { Spinner } from "@/components/common/Spinner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  FileQuestion,
  GraduationCap,
  Users,
  LayoutDashboard,
  Layers,
  Activity,
  ArrowLeft,
  ShieldAlert,
  LogOut,
  ChevronDown,
  Menu,
} from "lucide-react";
import { useState } from "react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

const adminNavItems = [
  { label: "Tổng quan", href: "/quan-tri", icon: LayoutDashboard },
  { label: "Ngân hàng Câu hỏi", href: "/quan-tri/cau-hoi", icon: FileQuestion },
  { label: "Quản lý Đề thi", href: "/quan-tri/de-thi", icon: Layers },
  { label: "Ca bệnh Lâm sàng", href: "/quan-tri/ca-benh", icon: Activity },
  { label: "Quản lý Lớp học", href: "/quan-tri/lop-hoc", icon: GraduationCap },
  { label: "Người dùng", href: "/quan-tri/nguoi-dung", icon: Users },
];

export function AdminLayoutWrapper({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, loading, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Spinner text="Đang xác thực quyền quản trị hệ thống..." />
      </div>
    );
  }

  const isPermitted = user?.role === "SYSTEM_ADMIN" || user?.role === "TEACHER";

  if (!isPermitted) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-slate-50 text-center space-y-5">
        <div className="h-16 w-16 rounded-2xl bg-red-50 flex items-center justify-center text-red-600 border border-red-200 shadow-xs">
          <ShieldAlert className="h-8 w-8" />
        </div>
        <div className="space-y-2">
          <h2 className="text-2xl font-bold text-slate-900">Không có quyền truy cập</h2>
          <p className="text-sm text-slate-600 max-w-md leading-relaxed">
            Khu vực Quản trị chỉ dành riêng cho Giảng viên và Quản trị viên hệ thống Khảo thí Y khoa HMU.
          </p>
        </div>
        <Link
          href="/trang-chu"
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 h-11 px-6 text-sm font-semibold text-white shadow-none transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Quay lại Cổng học viên</span>
        </Link>
      </div>
    );
  }

  const sidebarContent = (
    <div className="flex flex-col h-full justify-between">
      <div className="space-y-6">
        <div className="px-3 py-1">
          <h2 className="text-lg font-bold text-slate-900 tracking-tight">
            Quản trị Khảo thí
          </h2>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            Đại học Y Hà Nội
          </p>
        </div>

        <Link
          href="/quan-tri"
          onClick={() => setMobileMenuOpen(false)}
          className={`flex items-center gap-3 px-3.5 py-3 rounded-2xl text-base transition-all ${
            pathname === "/quan-tri"
              ? "bg-blue-50 text-blue-600 font-bold"
              : "text-slate-600 font-normal hover:bg-slate-50 hover:text-slate-900"
          }`}
        >
          <LayoutDashboard className={`h-5 w-5 ${pathname === "/quan-tri" ? "text-blue-600" : "text-slate-500"}`} />
          <span>Tổng quan</span>
        </Link>

        <Separator className="bg-slate-200/70" />

        <div className="space-y-2">
          <div className="flex items-center justify-between px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-slate-400">
            <span>NỘI DUNG HỌC TẬP</span>
            <ChevronDown className="h-4 w-4 text-slate-400" />
          </div>

          <nav className="space-y-1">
            <Link
              href="/quan-tri/cau-hoi"
              onClick={() => setMobileMenuOpen(false)}
              className={`flex items-center gap-3 px-3.5 py-3 rounded-2xl text-base transition-all ${
                pathname === "/quan-tri/cau-hoi"
                  ? "bg-blue-50 text-blue-600 font-bold"
                  : "text-slate-600 font-normal hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              <FileQuestion className={`h-5 w-5 ${pathname === "/quan-tri/cau-hoi" ? "text-blue-600" : "text-slate-500"}`} />
              <span>Ngân hàng Câu hỏi</span>
            </Link>

            <Link
              href="/quan-tri/de-thi"
              onClick={() => setMobileMenuOpen(false)}
              className={`flex items-center gap-3 px-3.5 py-3 rounded-2xl text-base transition-all ${
                pathname === "/quan-tri/de-thi"
                  ? "bg-blue-50 text-blue-600 font-bold"
                  : "text-slate-600 font-normal hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              <Layers className={`h-5 w-5 ${pathname === "/quan-tri/de-thi" ? "text-blue-600" : "text-slate-500"}`} />
              <span>Quản lý Đề thi</span>
            </Link>

            <Link
              href="/quan-tri/ca-benh"
              onClick={() => setMobileMenuOpen(false)}
              className={`flex items-center gap-3 px-3.5 py-3 rounded-2xl text-base transition-all ${
                pathname === "/quan-tri/ca-benh"
                  ? "bg-blue-50 text-blue-600 font-bold"
                  : "text-slate-600 font-normal hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              <Activity className={`h-5 w-5 ${pathname === "/quan-tri/ca-benh" ? "text-blue-600" : "text-slate-500"}`} />
              <span>Ca bệnh Lâm sàng</span>
            </Link>
          </nav>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-slate-400">
            <span>DỊCH VỤ NGƯỜI DÙNG</span>
            <ChevronDown className="h-4 w-4 text-slate-400" />
          </div>

          <nav className="space-y-1">
            <Link
              href="/quan-tri/lop-hoc"
              onClick={() => setMobileMenuOpen(false)}
              className={`flex items-center gap-3 px-3.5 py-3 rounded-2xl text-base transition-all ${
                pathname === "/quan-tri/lop-hoc"
                  ? "bg-blue-50 text-blue-600 font-bold"
                  : "text-slate-600 font-normal hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              <GraduationCap className={`h-5 w-5 ${pathname === "/quan-tri/lop-hoc" ? "text-blue-600" : "text-slate-500"}`} />
              <span>Quản lý Lớp học</span>
            </Link>

            <Link
              href="/quan-tri/nguoi-dung"
              onClick={() => setMobileMenuOpen(false)}
              className={`flex items-center gap-3 px-3.5 py-3 rounded-2xl text-base transition-all ${
                pathname === "/quan-tri/nguoi-dung"
                  ? "bg-blue-50 text-blue-600 font-bold"
                  : "text-slate-600 font-normal hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              <Users className={`h-5 w-5 ${pathname === "/quan-tri/nguoi-dung" ? "text-blue-600" : "text-slate-500"}`} />
              <span>Người dùng</span>
            </Link>
          </nav>
        </div>
      </div>

      <div className="pt-4 border-t border-slate-200/80 space-y-2">
        <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100 flex items-center gap-3 mb-2">
          <div className="h-10 w-10 rounded-full bg-blue-100 text-blue-800 font-bold text-base flex items-center justify-center shrink-0">
            {user?.full_name ? user.full_name.charAt(0) : "A"}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-slate-900 truncate">{user?.full_name}</p>
            <p className="text-xs text-slate-500 truncate">{user?.role}</p>
          </div>
        </div>

        <Link
          href="/trang-chu"
          className="flex items-center gap-3 w-full text-slate-700 hover:bg-slate-100 text-sm font-semibold h-11 px-3.5 rounded-xl transition-colors"
        >
          <ArrowLeft className="h-4 w-4 text-slate-500" />
          <span>Về Cổng Học viên</span>
        </Link>

        <Button
          onClick={() => logout()}
          variant="ghost"
          className="w-full justify-start text-rose-600 hover:bg-rose-50 hover:text-rose-700 text-sm font-bold h-11 px-3.5 rounded-xl cursor-pointer"
        >
          <LogOut className="h-4 w-4 mr-3" />
          <span>Đăng xuất hệ thống</span>
        </Button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50/70 text-slate-900 font-sans">
      <aside className="hidden lg:flex w-72 border-r border-slate-200/80 bg-white p-6 flex-col shrink-0 sticky top-0 h-screen shadow-2xs">
        {sidebarContent}
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="lg:hidden sticky top-0 z-40 bg-white border-b border-slate-200/80 px-4 h-16 flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-3">
            <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
              <SheetTrigger className="p-2 -ml-2 text-slate-700 hover:text-slate-900 rounded-xl hover:bg-slate-100 cursor-pointer">
                <Menu className="h-6 w-6" />
              </SheetTrigger>
              <SheetContent side="left" className="w-[300px] p-6 bg-white overflow-y-auto">
                <SheetHeader className="sr-only">
                  <SheetTitle>Menu Quản trị</SheetTitle>
                </SheetHeader>
                <div className="h-full pt-2">{sidebarContent}</div>
              </SheetContent>
            </Sheet>
            <span className="font-bold text-base text-slate-900">HMU Admin Hub</span>
          </div>

          <Link
            href="/trang-chu"
            className="inline-flex items-center justify-center rounded-xl border border-slate-200 text-xs font-semibold h-9 px-3 text-slate-700 hover:bg-slate-50 transition-colors"
          >
            Cổng học viên
          </Link>
        </header>

        <main className="flex-1 w-full max-w-7xl mx-auto p-4 sm:p-6 lg:p-10 space-y-8">
          {children}
        </main>
      </div>
    </div>
  );
}

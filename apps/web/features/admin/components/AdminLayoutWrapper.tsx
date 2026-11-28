"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { Spinner } from "@/components/common/Spinner";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  FileQuestion,
  GraduationCap,
  Users,
  LayoutDashboard,
  Activity,
  GitFork,
  ArrowLeft,
  ShieldAlert,
  LogOut,
  Menu,
  BookOpen,
  Network,
  Stethoscope,
  FileCheck2,
  Sliders,
} from "lucide-react";
import { useState, useEffect } from "react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

const roleNameMap: Record<string, string> = {
  SYSTEM_ADMIN: "Quản trị viên",
  TEACHER: "Giảng viên",
  RESIDENT: "Bác sĩ Nội trú",
  STUDENT: "Sinh viên",
};

export function AdminLayoutWrapper({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isPermitted = user?.role === "SYSTEM_ADMIN" || user?.role === "TEACHER";

  useEffect(() => {
    if (!loading && !isPermitted) {
      router.replace("/trang-chu");
    }
  }, [loading, isPermitted, router]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Spinner text="Đang xác thực quyền quản trị hệ thống..." />
      </div>
    );
  }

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

  const userInitials = (user?.full_name || "BS")
    .split(" ")
    .filter(Boolean)
    .slice(-2)
    .map((n) => n[0])
    .join("")
    .toUpperCase();

  const userRoleDisplay = user?.role ? roleNameMap[user.role] || user.role : "Quản trị viên";

  const sidebarContent = (
    <div className="flex flex-col h-full justify-between">
      <div className="space-y-6">
        <div className="px-2 pb-5 border-b border-slate-200">
          <Link href="/quan-tri" className="flex items-center gap-3 select-none">
            <Image
              src="/hmu-logo.svg"
              alt="HMU Logo"
              width={40}
              height={40}
              className="h-10 w-10 object-contain shrink-0"
              priority
            />
            <div className="flex flex-col">
              <span className="text-lg font-extrabold tracking-tight text-slate-900 leading-tight">
                vMedTAS
              </span>
              <span className="text-xs text-slate-500 font-normal leading-tight mt-0.5">
                Trang quản trị
              </span>
            </div>
          </Link>
        </div>

        <Link
          href="/quan-tri"
          onClick={() => setMobileMenuOpen(false)}
          className={`flex items-center gap-3 px-3 py-2 rounded-none text-[15px] transition-colors ${
            pathname === "/quan-tri"
              ? "bg-blue-50 text-blue-700 font-semibold"
              : "text-slate-700 font-normal hover:bg-slate-50 hover:text-slate-950"
          }`}
        >
          <LayoutDashboard className={`h-4.5 w-4.5 shrink-0 ${pathname === "/quan-tri" ? "text-blue-700" : "text-slate-500"}`} />
          <span>Tổng quan</span>
        </Link>

        <Separator className="bg-slate-200/80" />

        <div className="space-y-1.5">
          <div className="px-3 py-1 text-xs font-semibold uppercase tracking-wider text-slate-400">
            QUẢN TRỊ ĐÁNH GIÁ
          </div>

          <nav className="space-y-0.5">
            <Link
              href="/quan-tri/cau-hoi"
              onClick={() => setMobileMenuOpen(false)}
              className={`flex items-center gap-3 px-3 py-2 rounded-none text-[15px] transition-colors ${
                pathname === "/quan-tri/cau-hoi"
                  ? "bg-blue-50 text-blue-700 font-semibold"
                  : "text-slate-700 font-normal hover:bg-slate-50 hover:text-slate-950"
              }`}
            >
              <FileQuestion className={`h-4.5 w-4.5 shrink-0 ${pathname === "/quan-tri/cau-hoi" ? "text-blue-700" : "text-slate-500"}`} />
              <span>Ngân hàng Câu hỏi</span>
            </Link>

            <Link
              href="/quan-tri/de-thi"
              onClick={() => setMobileMenuOpen(false)}
              className={`flex items-center gap-3 px-3 py-2 rounded-none text-[15px] transition-colors ${
                pathname === "/quan-tri/de-thi"
                  ? "bg-blue-50 text-blue-700 font-semibold"
                  : "text-slate-700 font-normal hover:bg-slate-50 hover:text-slate-950"
              }`}
            >
              <FileCheck2 className={`h-4.5 w-4.5 shrink-0 ${pathname === "/quan-tri/de-thi" ? "text-blue-700" : "text-slate-500"}`} />
              <span>Đề thi Lý thuyết</span>
            </Link>

            <Link
              href="/quan-tri/ca-benh"
              onClick={() => setMobileMenuOpen(false)}
              className={`flex items-center gap-3 px-3 py-2 rounded-none text-[15px] transition-colors ${
                pathname === "/quan-tri/ca-benh"
                  ? "bg-blue-50 text-blue-700 font-semibold"
                  : "text-slate-700 font-normal hover:bg-slate-50 hover:text-slate-950"
              }`}
            >
              <Activity className={`h-4.5 w-4.5 shrink-0 ${pathname === "/quan-tri/ca-benh" ? "text-blue-700" : "text-slate-500"}`} />
              <span>Ca bệnh Lâm sàng</span>
            </Link>

            <Link
              href="/quan-tri/cay-nang-luc"
              onClick={() => setMobileMenuOpen(false)}
              className={`flex items-center gap-3 px-3 py-2 rounded-none text-[15px] transition-colors ${
                pathname === "/quan-tri/cay-nang-luc"
                  ? "bg-blue-50 text-blue-700 font-semibold"
                  : "text-slate-700 font-normal hover:bg-slate-50 hover:text-slate-950"
              }`}
            >
              <GitFork className={`h-4.5 w-4.5 shrink-0 ${pathname === "/quan-tri/cay-nang-luc" ? "text-blue-700" : "text-slate-500"}`} />
              <span>Khung Năng lực</span>
            </Link>

            <Link
              href="/quan-tri/tram-osce"
              onClick={() => setMobileMenuOpen(false)}
              className={`flex items-center gap-3 px-3 py-2 rounded-none text-[15px] transition-colors ${
                pathname === "/quan-tri/tram-osce"
                  ? "bg-blue-50 text-blue-700 font-semibold"
                  : "text-slate-700 font-normal hover:bg-slate-50 hover:text-slate-950"
              }`}
            >
              <Stethoscope className={`h-4.5 w-4.5 shrink-0 ${pathname === "/quan-tri/tram-osce" ? "text-blue-700" : "text-slate-500"}`} />
              <span>OSCE Studio</span>
            </Link>
          </nav>
        </div>

        <div className="space-y-1.5">
          <div className="px-3 py-1 text-xs font-semibold uppercase tracking-wider text-slate-400">
            TRI THỨC & DỮ LIỆU
          </div>

          <nav className="space-y-0.5">
            <Link
              href="/quan-tri/tai-lieu"
              onClick={() => setMobileMenuOpen(false)}
              className={`flex items-center gap-3 px-3 py-2 rounded-none text-[15px] transition-colors ${
                pathname === "/quan-tri/tai-lieu"
                  ? "bg-blue-50 text-blue-700 font-semibold"
                  : "text-slate-700 font-normal hover:bg-slate-50 hover:text-slate-950"
              }`}
            >
              <BookOpen className={`h-4.5 w-4.5 shrink-0 ${pathname === "/quan-tri/tai-lieu" ? "text-blue-700" : "text-slate-500"}`} />
              <span>Kho Học liệu</span>
            </Link>

            <Link
              href="/quan-tri/knowledge-graph"
              onClick={() => setMobileMenuOpen(false)}
              className={`flex items-center gap-3 px-3 py-2 rounded-none text-[15px] transition-colors ${
                pathname === "/quan-tri/knowledge-graph"
                  ? "bg-blue-50 text-blue-700 font-semibold"
                  : "text-slate-700 font-normal hover:bg-slate-50 hover:text-slate-950"
              }`}
            >
              <Network className={`h-4.5 w-4.5 shrink-0 ${pathname === "/quan-tri/knowledge-graph" ? "text-blue-700" : "text-slate-500"}`} />
              <span>Bản đồ Tri thức Y khoa</span>
            </Link>
          </nav>
        </div>

        <div className="space-y-1.5">
          <div className="px-3 py-1 text-xs font-semibold uppercase tracking-wider text-slate-400">
            HỆ THỐNG
          </div>

          <nav className="space-y-0.5">
            <Link
              href="/quan-tri/lop-hoc"
              onClick={() => setMobileMenuOpen(false)}
              className={`flex items-center gap-3 px-3 py-2 rounded-none text-[15px] transition-colors ${
                pathname === "/quan-tri/lop-hoc"
                  ? "bg-blue-50 text-blue-700 font-semibold"
                  : "text-slate-700 font-normal hover:bg-slate-50 hover:text-slate-950"
              }`}
            >
              <GraduationCap className={`h-4.5 w-4.5 shrink-0 ${pathname === "/quan-tri/lop-hoc" ? "text-blue-700" : "text-slate-500"}`} />
              <span>Lớp học</span>
            </Link>

            {user?.role === "SYSTEM_ADMIN" && (
              <>
                <Link
                  href="/quan-tri/nguoi-dung"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2 rounded-none text-[15px] transition-colors ${
                    pathname === "/quan-tri/nguoi-dung"
                      ? "bg-blue-50 text-blue-700 font-semibold"
                      : "text-slate-700 font-normal hover:bg-slate-50 hover:text-slate-950"
                  }`}
                >
                  <Users className={`h-4.5 w-4.5 shrink-0 ${pathname === "/quan-tri/nguoi-dung" ? "text-blue-700" : "text-slate-500"}`} />
                  <span>Người dùng</span>
                </Link>

                <Link
                  href="/quan-tri/cau-hinh"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2 rounded-none text-[15px] transition-colors ${
                    pathname === "/quan-tri/cau-hinh"
                      ? "bg-blue-50 text-blue-700 font-semibold"
                      : "text-slate-700 font-normal hover:bg-slate-50 hover:text-slate-950"
                  }`}
                >
                  <Sliders className={`h-4.5 w-4.5 shrink-0 ${pathname === "/quan-tri/cau-hinh" ? "text-blue-700" : "text-slate-500"}`} />
                  <span>Cấu hình Hệ thống</span>
                </Link>
              </>
            )}
          </nav>
        </div>
      </div>

      <div className="pt-4 border-t border-slate-200/80 space-y-2">
        <div className="p-3 rounded-none flex items-center gap-3 mb-2">
          <Avatar className="h-10 w-10 rounded-full border border-slate-200 shrink-0">
            {user?.avatar_url && (
              <AvatarImage src={user.avatar_url} alt={user?.full_name || "User"} className="rounded-full" />
            )}
            <AvatarFallback className="bg-blue-100 text-[#0A3268] font-bold text-sm rounded-full">
              {userInitials}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-slate-900 truncate">{user?.full_name}</p>
            <p className="text-xs text-slate-500 font-medium truncate">{userRoleDisplay}</p>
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
      <aside className="hidden lg:flex w-64 xl:w-72 border-r border-slate-200/80 bg-white p-5 xl:p-6 flex-col shrink-0 sticky top-0 h-screen shadow-2xs">
        {sidebarContent}
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="lg:hidden sticky top-0 z-40 bg-white border-b border-slate-200/80 px-4 h-12 flex items-center shadow-2xs">
          <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
            <SheetTrigger className="p-2 -ml-2 text-slate-700 hover:text-slate-900 rounded-none hover:bg-slate-100 cursor-pointer">
              <Menu className="h-5 w-5" />
            </SheetTrigger>
            <SheetContent side="left" className="w-[300px] p-6 bg-white overflow-y-auto">
              <SheetHeader className="sr-only">
                <SheetTitle>Menu Quản trị</SheetTitle>
              </SheetHeader>
              <div className="h-full pt-2">{sidebarContent}</div>
            </SheetContent>
          </Sheet>
        </header>

        <main className="flex-1 w-full p-4 sm:p-5 lg:p-6 xl:p-8 space-y-6">
          {children}
        </main>
      </div>
    </div>
  );
}

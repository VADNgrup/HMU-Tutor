"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { getGoogleOAuthUrl } from "@/services/auth";
import { useAuth } from "@/context/AuthContext";

export default function RegisterPage() {
  const router = useRouter();
  const { user, loading } = useAuth();

  useEffect(() => {
    if (!loading && user) {
      router.push("/trang-chu");
    }
  }, [user, loading, router]);

  const handleGoogleRegister = () => {
    window.location.href = getGoogleOAuthUrl();
  };

  return (
    <main className="flex min-h-screen w-full">
      <div className="relative hidden w-1/2 flex-col justify-between overflow-hidden bg-[#0A3268] p-12 text-white lg:flex">
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full opacity-20"
          xmlns="http://www.w3.org/2000/svg"
          preserveAspectRatio="none"
          viewBox="0 0 800 1000"
        >
          <path
            d="M-100,200 C150,100 250,300 500,180 C700,80 750,220 900,150"
            fill="none"
            stroke="white"
            strokeWidth="1.5"
          />
          <path
            d="M-50,320 C180,220 280,420 540,280 C740,180 780,320 950,250"
            fill="none"
            stroke="white"
            strokeWidth="1.5"
          />
          <path
            d="M-120,440 C120,340 320,540 580,380 C780,280 820,420 980,350"
            fill="none"
            stroke="white"
            strokeWidth="1.5"
          />
          <path
            d="M-80,560 C160,460 360,660 620,480 C820,380 860,520 1020,450"
            fill="none"
            stroke="white"
            strokeWidth="1.5"
          />
          <path
            d="M-60,680 C200,580 400,780 660,580 C860,480 900,620 1060,550"
            fill="none"
            stroke="white"
            strokeWidth="1.5"
          />
          <path
            d="M-40,800 C240,700 440,900 700,680 C900,580 940,720 1100,650"
            fill="none"
            stroke="white"
            strokeWidth="1.5"
          />
        </svg>

        <div className="relative z-10 flex items-center gap-3">
          <span className="text-xl font-bold tracking-wide">
            Trường Đại Học Y Hà Nội
          </span>
        </div>

        <div className="relative z-10 max-w-xl space-y-6">
          <div className="space-y-2">
            <p className="text-4xl font-light text-slate-100">Hệ thống</p>
            <h1 className="text-5xl font-extrabold tracking-tight text-white leading-tight">
              Cố vấn học tập
            </h1>
          </div>
          <p className="text-base leading-relaxed text-slate-200">
            Nền tảng cố vấn học tập trực tuyến, kết nối sinh viên cùng giảng viên
            cố vấn, đồng hành định hướng lộ trình học tập và phát triển y khoa.
          </p>
        </div>

        <div className="relative z-10 text-sm text-slate-300">
          © 2026 Đại Học Y Hà Nội
        </div>
      </div>

      <div className="flex w-full items-center justify-center p-8 sm:p-14 lg:w-1/2">
        <div className="w-full max-w-[560px] space-y-10">
          <div className="space-y-3">
            <h2 className="text-4xl font-bold tracking-tight text-slate-900">
              Đăng ký
            </h2>
            <p className="text-base text-slate-500">
              Tạo tài khoản bằng Google để bắt đầu học tập
            </p>
          </div>

          <div className="space-y-6">
            <Button
              type="button"
              variant="outline"
              onClick={handleGoogleRegister}
              className="h-13 w-full rounded-xl border-slate-200 text-base font-medium text-slate-800 shadow-none hover:bg-slate-50 cursor-pointer gap-2"
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                />
              </svg>
              Đăng ký bằng Google
            </Button>

            <div className="relative flex items-center justify-center">
              <div className="w-full border-t border-slate-200" />
              <span className="absolute bg-white px-4 text-sm text-slate-400">
                Hoặc
              </span>
            </div>

            <p className="text-center text-base text-slate-500">
              Đã có tài khoản?{" "}
              <Link
                href="/"
                className="font-semibold text-blue-600 hover:underline"
              >
                Đăng nhập ngay
              </Link>
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}

import Link from "next/link";
import { Home } from "lucide-react";

export default function NotFound() {
  return (
    <main className="flex min-h-screen w-full flex-col items-center justify-center bg-[#0A3268] px-4 text-center text-white relative overflow-hidden">
      <div className="absolute inset-0 pointer-events-none opacity-10">
        <svg className="h-full w-full" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="none" viewBox="0 0 800 600">
          <path d="M-50,200 C200,100 400,300 850,150" fill="none" stroke="white" strokeWidth="2" />
          <path d="M-50,350 C250,250 450,450 850,300" fill="none" stroke="white" strokeWidth="2" />
          <path d="M-50,500 C150,400 500,550 850,450" fill="none" stroke="white" strokeWidth="2" />
        </svg>
      </div>

      <div className="relative z-10 max-w-md space-y-6">
        <div className="space-y-2">
          <h1 className="text-8xl sm:text-9xl font-extrabold tracking-tight text-white/90">
            404
          </h1>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
            Không tìm thấy trang
          </h2>
          <p className="text-xs sm:text-sm text-blue-100/80 leading-relaxed">
            Đường dẫn bạn đang truy cập không tồn tại hoặc đã bị di chuyển.
          </p>
        </div>

        <div className="flex items-center justify-center pt-2">
          <Link
            href="/dashboard"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-6 py-2.5 text-xs sm:text-sm font-semibold text-[#0A3268] shadow-xs hover:bg-slate-100 transition-colors"
          >
            <Home className="h-4 w-4" />
            Về trang chủ
          </Link>
        </div>
      </div>

      <div className="absolute bottom-6 text-[11px] text-blue-200/60 font-medium">
        Đại học Y Hà Nội — Hệ thống Khảo thí & Cố vấn Y khoa
      </div>
    </main>
  );
}

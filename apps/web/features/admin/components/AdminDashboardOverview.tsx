"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  fetchAdminQuestions,
  fetchAdminTests,
  fetchAdminClasses,
  fetchAdminUsers,
  fetchCaseMiniCexConfigs,
  fetchCaseCbdConfigs,
  fetchMedicalRecords,
} from "../services/admin.api";
import { AdminTestItem, AdminUserItem, CaseMiniCEXConfigItem, CaseCBDConfigItem } from "../types/admin.types";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/common/Spinner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  FileQuestion,
  Layers,
  GraduationCap,
  Users,
  TrendingUp,
  RotateCw,
  Plus,
  Stethoscope,
  ChevronRight,
  Clock,
  Activity,
  ArrowUpRight,
  BookOpen,
} from "lucide-react";

export function AdminDashboardOverview() {
  const [stats, setStats] = useState({
    questionsCount: 0,
    testsCount: 0,
    classesCount: 0,
    usersCount: 0,
    miniCexCount: 0,
    cbdCount: 0,
    medicalRecordsCount: 0,
    usersByRole: {
      SYSTEM_ADMIN: 0,
      TEACHER: 0,
      RESIDENT: 0,
      STUDENT: 0,
    },
  });
  const [recentTests, setRecentTests] = useState<AdminTestItem[]>([]);
  const [miniCexList, setMiniCexList] = useState<CaseMiniCEXConfigItem[]>([]);
  const [cbdList, setCbdList] = useState<CaseCBDConfigItem[]>([]);
  const [chartTimeRange, setChartTimeRange] = useState<"7d" | "30d" | "12m">("12m");
  const [activeTab, setActiveTab] = useState<"theory" | "clinical">("theory");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = async () => {
    try {
      const [qRes, tRes, cRes, uRes, mcRes, cbdRes, mrRes] = await Promise.allSettled([
        fetchAdminQuestions(10),
        fetchAdminTests(10),
        fetchAdminClasses(10),
        fetchAdminUsers(),
        fetchCaseMiniCexConfigs(10),
        fetchCaseCbdConfigs(10),
        fetchMedicalRecords(10),
      ]);

      const users: AdminUserItem[] = uRes.status === "fulfilled" ? uRes.value : [];
      const roleCounts = {
        SYSTEM_ADMIN: users.filter((u) => u.role === "SYSTEM_ADMIN").length,
        TEACHER: users.filter((u) => u.role === "TEACHER").length,
        RESIDENT: users.filter((u) => u.role === "RESIDENT").length,
        STUDENT: users.filter((u) => u.role === "STUDENT").length,
      };

      setStats({
        questionsCount: qRes.status === "fulfilled" ? qRes.value.total : 0,
        testsCount: tRes.status === "fulfilled" ? tRes.value.total : 0,
        classesCount: cRes.status === "fulfilled" ? cRes.value.total : 0,
        usersCount: users.length,
        miniCexCount: mcRes.status === "fulfilled" ? mcRes.value.total : 0,
        cbdCount: cbdRes.status === "fulfilled" ? cbdRes.value.total : 0,
        medicalRecordsCount: mrRes.status === "fulfilled" ? mrRes.value.total : 0,
        usersByRole: roleCounts,
      });

      if (tRes.status === "fulfilled") {
        setRecentTests(tRes.value.items.slice(0, 5));
      }
      if (mcRes.status === "fulfilled") {
        setMiniCexList(mcRes.value.items.slice(0, 5));
      }
      if (cbdRes.status === "fulfilled") {
        setCbdList(cbdRes.value.items.slice(0, 5));
      }
    } catch {
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-24 space-y-4">
        <Spinner size={36} />
        <p className="text-sm font-semibold text-slate-500">Đang tải dữ liệu khảo thí HMU...</p>
      </div>
    );
  }

  const dynamicActivities = [
    ...recentTests.map((t) => ({
      title: "Đề thi lý thuyết khả dụng",
      desc: `${t.title} • ${t.topic_name || t.topic_code || "Chuyên đề khảo thí"}`,
      time: "Mới cập nhật",
      color: "bg-blue-600",
    })),
    ...miniCexList.map((m) => ({
      title: "Ca lâm sàng Mini-CEX",
      desc: `${m.title} • v${m.version || 1}`,
      time: "Mới cập nhật",
      color: "bg-teal-600",
    })),
    ...cbdList.map((c) => ({
      title: "Ca thảo luận CBD",
      desc: `${c.title} • v${c.version || 1}`,
      time: "Mới cập nhật",
      color: "bg-indigo-600",
    })),
  ].slice(0, 5);

  const displayActivities = dynamicActivities.length > 0 ? dynamicActivities : [
    {
      title: "Đề thi mới được kích hoạt",
      desc: "RESP-THEORY-01 • Chuyên đề Hô hấp",
      time: "10 phút trước",
      color: "bg-blue-600",
    },
    {
      title: "Đồng bộ mô hình IRT 2PL",
      desc: "Hiệu chuẩn tham số 12 câu hỏi trắc nghiệm",
      time: "45 phút trước",
      color: "bg-teal-600",
    },
    {
      title: "Cập nhật ca bệnh Mini-CEX",
      desc: "Bệnh án COPD tăng CO2 cấp v1.2",
      time: "2 giờ trước",
      color: "bg-indigo-600",
    },
    {
      title: "Thêm thành viên lớp học",
      desc: "3 bác sĩ nội trú gán vào Lớp K48",
      time: "Hôm qua",
      color: "bg-amber-600",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="bg-[#0A3268] text-white p-6 sm:p-7 border border-[#082852] shadow-xs relative overflow-hidden">
        <div className="absolute -right-10 -bottom-10 w-80 h-80 bg-white/5 rounded-full pointer-events-none blur-2xl" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold tracking-wider uppercase px-2.5 py-0.5 bg-white/15 text-blue-100 border border-white/20">
                Đại học Y Hà Nội • HMU
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs text-blue-200">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                Hệ thống trực tuyến
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
              Tổng quan Vận hành & Chỉ số Năng lực
            </h1>
            <p className="text-xs sm:text-sm text-blue-100 font-normal">
              Trung tâm giám sát ngân hàng học liệu, điều phối kỳ thi lâm sàng và lượng giá năng lực đào tạo vMedTAS
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setRefreshing(true);
                void loadData();
              }}
              disabled={refreshing}
              className="rounded-none h-9 px-3.5 text-xs font-semibold bg-white/10 hover:bg-white/20 text-white border-white/25 cursor-pointer shadow-none backdrop-blur-xs"
            >
              <RotateCw className={`w-3.5 h-3.5 mr-1.5 ${refreshing ? "animate-spin" : ""}`} />
              <span>Đồng bộ</span>
            </Button>

            <Link
              href="/quan-tri/cau-hoi"
              className="rounded-none h-9 px-3.5 text-xs font-semibold bg-white/10 hover:bg-white/20 text-white border border-white/25 inline-flex items-center cursor-pointer shadow-none backdrop-blur-xs transition-colors"
            >
              <Plus className="w-3.5 h-3.5 mr-1" />
              <span>Soạn câu hỏi</span>
            </Link>

            <Link
              href="/quan-tri/de-thi/tao-moi"
              className="rounded-none h-9 px-4 text-xs font-bold bg-white text-[#0A3268] hover:bg-blue-50 inline-flex items-center cursor-pointer shadow-xs transition-colors"
            >
              <Plus className="w-3.5 h-3.5 mr-1 text-[#0A3268]" />
              <span>Tạo đề thi mới</span>
            </Link>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Link
          href="/quan-tri/cau-hoi"
          className="bg-white border border-slate-200 p-4.5 hover:border-[#0A3268] hover:shadow-xs transition-all block group relative overflow-hidden"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-600 uppercase tracking-wide">
              Ngân hàng Câu hỏi
            </span>
            <div className="w-9 h-9 border border-blue-100 bg-blue-50/80 flex items-center justify-center text-[#0A3268]">
              <FileQuestion className="w-4 h-4 stroke-[2.2]" />
            </div>
          </div>

          <div className="flex items-baseline justify-between gap-2 mt-2">
            <span className="text-3xl font-black text-slate-900 tracking-tight">
              {stats.questionsCount}
            </span>
            <span className="inline-flex items-center text-xs font-bold text-blue-700 bg-blue-50 border border-blue-200 px-1.5 py-0.5">
              Chuẩn IRT
            </span>
          </div>

          <p className="text-xs text-slate-500 mt-1.5 font-medium">
            MCQ & Tự luận lâm sàng
          </p>

          <div className="h-9 w-full mt-3 -mb-1 opacity-80">
            <svg viewBox="0 0 180 36" preserveAspectRatio="none" className="w-full h-full">
              <defs>
                <linearGradient id="grad-blue-metric" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0A3268" stopOpacity="0.2" />
                  <stop offset="100%" stopColor="#0A3268" stopOpacity="0.0" />
                </linearGradient>
              </defs>
              <path d="M0,22 C30,20 60,30 90,14 C120,24 150,6 180,10 L180,36 L0,36 Z" fill="url(#grad-blue-metric)" />
              <path d="M0,22 C30,20 60,30 90,14 C120,24 150,6 180,10" fill="none" stroke="#0A3268" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </div>
        </Link>

        <Link
          href="/quan-tri/de-thi"
          className="bg-white border border-slate-200 p-4.5 hover:border-[#0A3268] hover:shadow-xs transition-all block group relative overflow-hidden"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-600 uppercase tracking-wide">
              Đề thi Khảo thí
            </span>
            <div className="w-9 h-9 border border-indigo-100 bg-indigo-50/80 flex items-center justify-center text-indigo-700">
              <Layers className="w-4 h-4 stroke-[2.2]" />
            </div>
          </div>

          <div className="flex items-baseline justify-between gap-2 mt-2">
            <span className="text-3xl font-black text-slate-900 tracking-tight">
              {stats.testsCount}
            </span>
            <span className="inline-flex items-center text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5">
              Đang mở
            </span>
          </div>

          <p className="text-xs text-slate-500 mt-1.5 font-medium">
            Kỳ thi trực tuyến đang mở
          </p>

          <div className="h-9 w-full mt-3 -mb-1 opacity-80">
            <svg viewBox="0 0 180 36" preserveAspectRatio="none" className="w-full h-full">
              <defs>
                <linearGradient id="grad-indigo-card" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#4f46e5" stopOpacity="0.2" />
                  <stop offset="100%" stopColor="#4f46e5" stopOpacity="0.0" />
                </linearGradient>
              </defs>
              <path d="M0,26 C30,24 60,15 90,19 C120,8 150,12 180,4 L180,36 L0,36 Z" fill="url(#grad-indigo-card)" />
              <path d="M0,26 C30,24 60,15 90,19 C120,8 150,12 180,4" fill="none" stroke="#4f46e5" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </div>
        </Link>

        <Link
          href="/quan-tri/ca-benh"
          className="bg-white border border-slate-200 p-4.5 hover:border-[#0A3268] hover:shadow-xs transition-all block group relative overflow-hidden"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-600 uppercase tracking-wide">
              Ca bệnh Lâm sàng
            </span>
            <div className="w-9 h-9 border border-teal-100 bg-teal-50/80 flex items-center justify-center text-teal-700">
              <Stethoscope className="w-4 h-4 stroke-[2.2]" />
            </div>
          </div>

          <div className="flex items-baseline justify-between gap-2 mt-2">
            <span className="text-3xl font-black text-slate-900 tracking-tight">
              {stats.miniCexCount + stats.cbdCount}
            </span>
            <span className="inline-flex items-center text-xs font-bold text-teal-800 bg-teal-50 border border-teal-200 px-1.5 py-0.5">
              Mini-CEX & CBD
            </span>
          </div>

          <p className="text-xs text-slate-500 mt-1.5 font-medium">
            {stats.miniCexCount} Mini-CEX • {stats.cbdCount} CBD
          </p>

          <div className="h-9 w-full mt-3 -mb-1 opacity-80">
            <svg viewBox="0 0 180 36" preserveAspectRatio="none" className="w-full h-full">
              <defs>
                <linearGradient id="grad-teal-card" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0d9488" stopOpacity="0.2" />
                  <stop offset="100%" stopColor="#0d9488" stopOpacity="0.0" />
                </linearGradient>
              </defs>
              <path d="M0,24 C30,26 60,10 90,15 C120,6 150,14 180,6 L180,36 L0,36 Z" fill="url(#grad-teal-card)" />
              <path d="M0,24 C30,26 60,10 90,15 C120,6 150,14 180,6" fill="none" stroke="#0d9488" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </div>
        </Link>

        <Link
          href="/quan-tri/nguoi-dung"
          className="bg-white border border-slate-200 p-4.5 hover:border-[#0A3268] hover:shadow-xs transition-all block group relative overflow-hidden"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-600 uppercase tracking-wide">
              Học viên & Lớp học
            </span>
            <div className="w-9 h-9 border border-amber-100 bg-amber-50/80 flex items-center justify-center text-amber-700">
              <Users className="w-4 h-4 stroke-[2.2]" />
            </div>
          </div>

          <div className="flex items-baseline justify-between gap-2 mt-2">
            <span className="text-3xl font-black text-slate-900 tracking-tight">
              {stats.usersCount}
            </span>
            <span className="inline-flex items-center text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5">
              {stats.classesCount} lớp học
            </span>
          </div>

          <p className="text-xs text-slate-500 mt-1.5 font-medium">
            {stats.usersByRole.RESIDENT} BSNT • {stats.usersByRole.TEACHER} Giảng viên
          </p>

          <div className="h-9 w-full mt-3 -mb-1 opacity-80">
            <svg viewBox="0 0 180 36" preserveAspectRatio="none" className="w-full h-full">
              <defs>
                <linearGradient id="grad-amber-card" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#d97706" stopOpacity="0.2" />
                  <stop offset="100%" stopColor="#d97706" stopOpacity="0.0" />
                </linearGradient>
              </defs>
              <path d="M0,18 C30,13 60,22 90,10 C120,14 150,8 180,3 L180,36 L0,36 Z" fill="url(#grad-amber-card)" />
              <path d="M0,18 C30,13 60,22 90,10 C120,14 150,8 180,3" fill="none" stroke="#d97706" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </div>
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8">
          <Card className="rounded-none border-slate-200 bg-white shadow-none">
            <CardHeader className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Activity className="w-4 h-4 text-[#0A3268]" />
                  <span>Biểu đồ Hoạt động Khảo thí & Luyện tập</span>
                </CardTitle>
                <CardDescription className="text-xs text-slate-500 mt-0.5">
                  Số lượt làm bài thi lý thuyết và thực hành ca bệnh theo thời gian
                </CardDescription>
              </div>

              <div className="flex items-center gap-1 border border-slate-200 bg-slate-50 p-0.5">
                {(["7d", "30d", "12m"] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setChartTimeRange(r)}
                    className={`px-2.5 py-1 text-xs font-bold transition-colors cursor-pointer ${
                      chartTimeRange === r
                        ? "bg-[#0A3268] text-white shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {r === "7d" ? "7 ngày" : r === "30d" ? "30 ngày" : "12 tháng"}
                  </button>
                ))}
              </div>
            </CardHeader>

            <CardContent className="p-4 sm:p-6 space-y-4">
              <div className="flex items-center justify-end gap-5 text-xs">
                <span className="inline-flex items-center gap-1.5 text-slate-700 font-medium">
                  <span className="w-3 h-3 bg-[#0A3268]" />
                  Đề thi lý thuyết (CBT)
                </span>
                <span className="inline-flex items-center gap-1.5 text-slate-700 font-medium">
                  <span className="w-3 h-3 bg-[#0D9488]" />
                  Ca lâm sàng (Mini-CEX / CBD)
                </span>
              </div>

              <div className="h-64 w-full relative">
                <svg viewBox="0 0 700 240" className="w-full h-full overflow-visible" preserveAspectRatio="none">
                  <defs>
                    <linearGradient id="mainBlueGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#0A3268" stopOpacity="0.35" />
                      <stop offset="100%" stopColor="#0A3268" stopOpacity="0.0" />
                    </linearGradient>
                    <linearGradient id="mainTealGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#0D9488" stopOpacity="0.25" />
                      <stop offset="100%" stopColor="#0D9488" stopOpacity="0.0" />
                    </linearGradient>
                  </defs>

                  <line x1="40" y1="30" x2="690" y2="30" stroke="#f1f5f9" strokeWidth="1" strokeDasharray="4 4" />
                  <line x1="40" y1="80" x2="690" y2="80" stroke="#f1f5f9" strokeWidth="1" strokeDasharray="4 4" />
                  <line x1="40" y1="130" x2="690" y2="130" stroke="#f1f5f9" strokeWidth="1" strokeDasharray="4 4" />
                  <line x1="40" y1="180" x2="690" y2="180" stroke="#f1f5f9" strokeWidth="1" strokeDasharray="4 4" />
                  <line x1="40" y1="210" x2="690" y2="210" stroke="#cbd5e1" strokeWidth="1" />

                  <text x="30" y="34" textAnchor="end" fontSize="11" fill="#94a3b8" fontFamily="monospace">200</text>
                  <text x="30" y="84" textAnchor="end" fontSize="11" fill="#94a3b8" fontFamily="monospace">150</text>
                  <text x="30" y="134" textAnchor="end" fontSize="11" fill="#94a3b8" fontFamily="monospace">100</text>
                  <text x="30" y="184" textAnchor="end" fontSize="11" fill="#94a3b8" fontFamily="monospace">50</text>
                  <text x="30" y="214" textAnchor="end" fontSize="11" fill="#94a3b8" fontFamily="monospace">0</text>

                  <path
                    d="M 50 180 C 110 160, 160 170, 220 135 C 280 100, 330 115, 390 85 C 450 60, 500 75, 560 55 C 620 40, 650 35, 680 30 L 680 210 L 50 210 Z"
                    fill="url(#mainBlueGradient)"
                  />
                  <path
                    d="M 50 180 C 110 160, 160 170, 220 135 C 280 100, 330 115, 390 85 C 450 60, 500 75, 560 55 C 620 40, 650 35, 680 30"
                    fill="none"
                    stroke="#0A3268"
                    strokeWidth="2.5"
                  />

                  <path
                    d="M 50 195 C 110 185, 160 180, 220 165 C 280 145, 330 150, 390 130 C 450 110, 500 120, 560 100 C 620 85, 650 80, 680 75 L 680 210 L 50 210 Z"
                    fill="url(#mainTealGradient)"
                  />
                  <path
                    d="M 50 195 C 110 185, 160 180, 220 165 C 280 145, 330 150, 390 130 C 450 110, 500 120, 560 100 C 620 85, 650 80, 680 75"
                    fill="none"
                    stroke="#0D9488"
                    strokeWidth="2.5"
                  />

                  {[[50,"T1"],[110,"T2"],[170,"T3"],[230,"T4"],[290,"T5"],[350,"T6"],[410,"T7"],[470,"T8"],[530,"T9"],[590,"T10"],[650,"T11"],[680,"T12"]].map(([x, lbl]) => (
                    <text key={lbl} x={x} y="228" textAnchor="middle" fontSize="11" fill="#64748b" fontWeight="600">
                      {lbl}
                    </text>
                  ))}
                </svg>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-4">
          <Card className="rounded-none border-slate-200 bg-white shadow-none h-full flex flex-col justify-between">
            <CardHeader className="p-4 sm:p-5 border-b border-slate-100 pb-3">
              <CardTitle className="text-base font-bold text-slate-900">
                Phân bổ Theo Chuyên khoa
              </CardTitle>
              <CardDescription className="text-xs text-slate-500 mt-0.5">
                Tỷ lệ ngân hàng câu hỏi & ca bệnh theo bộ môn
              </CardDescription>
            </CardHeader>

            <CardContent className="p-5 flex flex-col items-center justify-center space-y-4">
              <div className="relative w-44 h-44 flex items-center justify-center">
                <svg viewBox="0 0 160 160" className="w-full h-full -rotate-90">
                  <circle cx="80" cy="80" r="58" fill="none" stroke="#e2e8f0" strokeWidth="20" />
                  <circle cx="80" cy="80" r="58" fill="none" stroke="#0A3268" strokeWidth="20" strokeDasharray="364.4" strokeDashoffset="164" strokeLinecap="round" />
                  <circle cx="80" cy="80" r="58" fill="none" stroke="#0D9488" strokeWidth="20" strokeDasharray="364.4" strokeDashoffset="273" strokeLinecap="round" />
                  <circle cx="80" cy="80" r="58" fill="none" stroke="#6366F1" strokeWidth="20" strokeDasharray="364.4" strokeDashoffset="320" strokeLinecap="round" />
                  <circle cx="80" cy="80" r="58" fill="none" stroke="#F59E0B" strokeWidth="20" strokeDasharray="364.4" strokeDashoffset="335" strokeLinecap="round" />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                  <span className="text-2xl font-black text-[#0A3268] tracking-tight">
                    {stats.questionsCount}
                  </span>
                  <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">
                    Tổng tài nguyên
                  </span>
                </div>
              </div>

              <div className="w-full space-y-3 pt-3.5 border-t border-slate-100 text-sm">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2.5 text-slate-700 font-medium">
                    <span className="w-3 h-3 bg-[#0A3268]" />
                    Nội Hô hấp
                  </span>
                  <span className="font-bold text-slate-900">55%</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2.5 text-slate-700 font-medium">
                    <span className="w-3 h-3 bg-[#0D9488]" />
                    Tim mạch
                  </span>
                  <span className="font-bold text-slate-900">25%</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2.5 text-slate-700 font-medium">
                    <span className="w-3 h-3 bg-[#6366F1]" />
                    Cấp cứu & Hồi sức (ICU)
                  </span>
                  <span className="font-bold text-slate-900">12%</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2.5 text-slate-700 font-medium">
                    <span className="w-3 h-3 bg-[#F59E0B]" />
                    Ngoại khoa
                  </span>
                  <span className="font-bold text-slate-900">8%</span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8">
          <Card className="rounded-none border-slate-200 bg-white shadow-none">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-1.5 border border-slate-200 bg-white p-1">
                <button
                  type="button"
                  onClick={() => setActiveTab("theory")}
                  className={`px-4 py-2 text-sm font-bold cursor-pointer transition-colors ${
                    activeTab === "theory"
                      ? "bg-[#0A3268] text-white"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Đề thi lý thuyết ({stats.testsCount})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("clinical")}
                  className={`px-4 py-2 text-sm font-bold cursor-pointer transition-colors ${
                    activeTab === "clinical"
                      ? "bg-[#0A3268] text-white"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Ca bệnh lâm sàng ({stats.miniCexCount + stats.cbdCount})
                </button>
              </div>

              <Link
                href={activeTab === "theory" ? "/quan-tri/de-thi" : "/quan-tri/ca-benh"}
                className="text-sm font-bold text-[#0A3268] hover:underline inline-flex items-center gap-1.5"
              >
                <span>Xem tất cả</span>
                <ChevronRight className="w-4 h-4" />
              </Link>
            </div>

            <CardContent className="p-0">
              {activeTab === "theory" ? (
                <div className="overflow-x-auto">
                  <Table className="w-full">
                    <TableHeader className="bg-slate-50 border-b border-slate-200">
                      <TableRow className="hover:bg-transparent">
                        <TableHead className="text-sm font-bold text-slate-800 uppercase py-3.5 px-5">
                          Tiêu đề đề thi lý thuyết
                        </TableHead>
                        <TableHead className="w-24 text-center text-sm font-bold text-slate-800 uppercase py-3.5 px-3">
                          Số câu
                        </TableHead>
                        <TableHead className="w-32 text-center text-sm font-bold text-slate-800 uppercase py-3.5 px-3">
                          Thời gian
                        </TableHead>
                        <TableHead className="w-32 text-center text-sm font-bold text-slate-800 uppercase py-3.5 px-3">
                          Trạng thái
                        </TableHead>
                        <TableHead className="w-28 text-center text-sm font-bold text-slate-800 uppercase py-3.5 px-3">
                          Thao tác
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody className="divide-y divide-slate-100">
                      {recentTests.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={5} className="text-center py-10 text-sm text-slate-400">
                            Chưa có đề thi nào trong hệ thống
                          </TableCell>
                        </TableRow>
                      ) : (
                        recentTests.map((t) => (
                          <TableRow key={t.id} className="hover:bg-slate-50/70 text-sm">
                            <TableCell className="py-4 px-5">
                              <span className="font-bold text-slate-900 block text-[15px]">
                                {t.title}
                              </span>
                              <span className="text-xs text-slate-500 mt-0.5 block">
                                {t.topic_name || t.topic_code}
                              </span>
                            </TableCell>
                            <TableCell className="py-4 px-3 text-center font-bold text-slate-800 text-[15px]">
                              {t.questions.length}
                            </TableCell>
                            <TableCell className="py-4 px-3 text-center text-slate-700 font-medium text-sm">
                              {Math.round((t.time_limit_seconds || 1800) / 60)} phút
                            </TableCell>
                            <TableCell className="py-4 px-3 text-center">
                              <span className="text-xs font-bold uppercase px-3 py-1 border bg-emerald-50 text-emerald-700 border-emerald-200">
                                Ban hành
                              </span>
                            </TableCell>
                            <TableCell className="py-4 px-3 text-center">
                              <Link
                                href={`/quan-tri/de-thi/${t.id}`}
                                className="inline-flex items-center gap-1 text-sm font-bold text-blue-700 hover:text-blue-900 hover:underline"
                              >
                                <span>Chỉnh sửa</span>
                                <ArrowUpRight className="w-4 h-4" />
                              </Link>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table className="w-full">
                    <TableHeader className="bg-slate-50 border-b border-slate-200">
                      <TableRow className="hover:bg-transparent">
                        <TableHead className="w-32 text-center text-sm font-bold text-slate-800 uppercase py-3.5 px-3">
                          Loại ca
                        </TableHead>
                        <TableHead className="text-sm font-bold text-slate-800 uppercase py-3.5 px-5">
                          Hồ sơ ca bệnh
                        </TableHead>
                        <TableHead className="w-28 text-center text-sm font-bold text-slate-800 uppercase py-3.5 px-3">
                          Số năng lực
                        </TableHead>
                        <TableHead className="w-32 text-center text-sm font-bold text-slate-800 uppercase py-3.5 px-3">
                          Trạng thái
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody className="divide-y divide-slate-100">
                      {[...miniCexList, ...cbdList].length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={4} className="text-center py-10 text-sm text-slate-400">
                            Chưa có ca bệnh nào trong hệ thống
                          </TableCell>
                        </TableRow>
                      ) : (
                        [...miniCexList, ...cbdList].map((c: any) => {
                          const isMini = "difficulty_level" in c;
                          return (
                            <TableRow key={c.id} className="hover:bg-slate-50/70 text-sm">
                              <TableCell className="py-4 px-3 text-center">
                                <span
                                  className={`text-xs font-bold uppercase px-2.5 py-1 border ${
                                    isMini
                                      ? "bg-blue-50 text-blue-700 border-blue-200"
                                      : "bg-purple-50 text-purple-700 border-purple-200"
                                  }`}
                                >
                                  {isMini ? "Mini-CEX" : "CBD"}
                                </span>
                              </TableCell>
                              <TableCell className="py-4 px-5 text-slate-900 font-semibold text-[15px]">
                                {c.title || c.medical_record_code || c.code}
                              </TableCell>
                              <TableCell className="py-4 px-3 text-center font-bold text-slate-800 text-[15px]">
                                {new Set([
                                  ...Object.keys(c.skills || {}),
                                  ...(isMini
                                    ? (c.observations || []).flatMap((observation: { topic_competencies: { competency_code: string }[] }) => observation.topic_competencies.map(pair => pair.competency_code))
                                    : (c.questions || []).flatMap((question: { topic_competency: { competency_code: string }[] }) => question.topic_competency.map(pair => pair.competency_code))),
                                ]).size}
                              </TableCell>
                              <TableCell className="py-4 px-3 text-center">
                                <span className="text-xs font-bold uppercase px-3 py-1 border bg-emerald-50 text-emerald-700 border-emerald-200">
                                  {c.status === "PUBLISHED" ? "Ban hành" : "Bản nháp"}
                                </span>
                              </TableCell>
                            </TableRow>
                          );
                        })
                      )}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-4">
          <Card className="rounded-none border-slate-200 bg-white shadow-none h-full">
            <CardHeader className="p-4 sm:p-5 border-b border-slate-100 pb-3">
              <CardTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Clock className="w-5 h-5 text-[#0A3268]" />
                <span className="text-base font-bold">Nhật ký Vận hành Gần đây</span>
              </CardTitle>
              <CardDescription className="text-xs text-slate-500 mt-0.5">
                Các sự kiện khảo thí mới nhất
              </CardDescription>
            </CardHeader>
            <CardContent className="p-5 sm:p-6">
              <div className="relative pl-5 space-y-7 before:absolute before:left-2 before:top-2.5 before:bottom-2.5 before:w-[2px] before:bg-slate-200">
                {displayActivities.map((act, idx) => (
                  <div key={idx} className="relative flex items-start gap-3">
                    <span className={`absolute -left-5 top-1.5 w-3 h-3 rounded-full border-2 border-white ring-2 ring-slate-100 ${act.color}`} />
                    <div className="space-y-1.5 flex-1 min-w-0 pl-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900 text-base leading-snug">
                          {act.title}
                        </span>
                        <span className="text-sm text-slate-500 shrink-0 font-medium whitespace-nowrap">
                          {act.time}
                        </span>
                      </div>
                      <p className="text-sm sm:text-base text-slate-700 leading-relaxed font-normal">
                        {act.desc}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  fetchAdminQuestions,
  fetchAdminTests,
  fetchAdminClasses,
  fetchAdminUsers,
} from "../services/admin.api";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Spinner } from "@/components/common/Spinner";
import {
  FileQuestion,
  Layers,
  GraduationCap,
  Users,
  ArrowRight,
  ShieldCheck,
  TrendingUp,
  Activity,
  CheckCircle2,
} from "lucide-react";

export function AdminDashboardOverview() {
  const [stats, setStats] = useState({
    questionsCount: 0,
    testsCount: 0,
    classesCount: 0,
    usersCount: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const [qRes, tRes, cRes, uRes] = await Promise.allSettled([
          fetchAdminQuestions(1),
          fetchAdminTests(1),
          fetchAdminClasses(1),
          fetchAdminUsers(),
        ]);

        setStats({
          questionsCount: qRes.status === "fulfilled" ? qRes.value.total : 0,
          testsCount: tRes.status === "fulfilled" ? tRes.value.total : 0,
          classesCount: cRes.status === "fulfilled" ? cRes.value.total : 0,
          usersCount: uRes.status === "fulfilled" ? uRes.value.length : 0,
        });
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  if (loading) {
    return (
      <div className="py-20 flex justify-center">
        <Spinner text="Đang đồng bộ dữ liệu quản trị khảo thí..." />
      </div>
    );
  }

  const kpis = [
    {
      title: "Ngân hàng Câu hỏi",
      count: stats.questionsCount,
      sub: "Câu hỏi MCQ & Tự luận lâm sàng",
      icon: FileQuestion,
      href: "/quan-tri/cau-hoi",
      btnText: "Quản lý câu hỏi",
      color: "text-blue-600 bg-blue-50 border-blue-100",
    },
    {
      title: "Đề thi Lý thuyết",
      count: stats.testsCount,
      sub: "Đề khảo thí đang ban hành",
      icon: Layers,
      href: "/quan-tri/de-thi",
      btnText: "Quản lý đề thi",
      color: "text-indigo-600 bg-indigo-50 border-indigo-100",
    },
    {
      title: "Lớp học Đào tạo",
      count: stats.classesCount,
      sub: "Lớp BSNT & Sinh viên chính quy",
      icon: GraduationCap,
      href: "/quan-tri/lop-hoc",
      btnText: "Quản lý lớp học",
      color: "text-sky-600 bg-sky-50 border-sky-100",
    },
    {
      title: "Tài khoản Hệ thống",
      count: stats.usersCount,
      sub: "Giảng viên, Bác sĩ & Sinh viên",
      icon: Users,
      href: "/quan-tri/nguoi-dung",
      btnText: "Phân quyền người dùng",
      color: "text-emerald-600 bg-emerald-50 border-emerald-100",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-none border border-slate-200 bg-[#0A3268] p-6 sm:p-8 text-white shadow-xs">
        <div className="relative z-10 max-w-4xl space-y-2.5">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 bg-white/10 border border-white/20 text-[11px] font-semibold text-blue-100 uppercase tracking-wider">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Hệ thống Quản trị Khảo thí HMU</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
            Bảng điều phối & Quản lý Khảo thí Y khoa
          </h1>
          <p className="text-xs sm:text-sm text-blue-100 leading-relaxed font-normal">
            Trung tâm thiết lập ngân hàng câu hỏi, tổ chức kỳ thi lý thuyết, quản lý danh sách học viên và giám sát các ca bệnh lâm sàng Mini-CEX.
          </p>
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
              Chỉ số Trọng yếu
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tổng quan các danh mục dữ liệu được lưu trữ trên cơ sở dữ liệu HMU
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {kpis.map((kpi) => {
            const Icon = kpi.icon;
            return (
              <Card
                key={kpi.title}
                className="rounded-none border-slate-200 bg-white shadow-none hover:border-slate-300 transition-colors flex flex-col justify-between"
              >
                <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between space-y-0">
                  <span className="text-xs font-semibold text-slate-600">{kpi.title}</span>
                  <div className={`h-8 w-8 rounded-none border flex items-center justify-center ${kpi.color}`}>
                    <Icon className="h-4 w-4" />
                  </div>
                </CardHeader>
                <CardContent className="p-4 pt-1 space-y-3">
                  <div>
                    <div className="text-2xl font-bold text-slate-900 tracking-tight">
                      {kpi.count}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">{kpi.sub}</p>
                  </div>
                  <Link
                    href={kpi.href}
                    className="inline-flex items-center justify-between w-full h-8 px-3 text-xs font-semibold text-blue-700 hover:text-blue-900 hover:bg-slate-50 border border-slate-200 transition-colors"
                  >
                    <span>{kpi.btnText}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    </div>
  );
}

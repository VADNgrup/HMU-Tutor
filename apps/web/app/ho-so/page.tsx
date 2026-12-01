"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { updateProfile, getSpecialties, SpecialtyItem } from "@/services/auth";
import {
  User as UserIcon,
  Mail,
  Shield,
  Stethoscope,
  Save,
  CheckCircle2,
  AlertCircle,
  ChevronDown,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { toast } from "sonner";

const ROLE_LABELS: Record<string, { label: string; badgeClass: string }> = {
  SYSTEM_ADMIN: {
    label: "Quản trị viên Hệ thống",
    badgeClass: "bg-red-50 text-red-700 border-red-200",
  },
  TEACHER: {
    label: "Giảng viên / Bác sĩ Huấn luyện",
    badgeClass: "bg-purple-50 text-purple-700 border-purple-200",
  },
  RESIDENT: {
    label: "Bác sĩ Nội trú",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
  },
  STUDENT: {
    label: "Sinh viên Y khoa",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
};

export default function ProfilePage() {
  const router = useRouter();
  const { user, loading: authLoading, refreshUser } = useAuth();

  const [specialtyCode, setSpecialtyCode] = useState<string>("");
  const [specialties, setSpecialties] = useState<SpecialtyItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [loadingSpecialties, setLoadingSpecialties] = useState(true);

  useEffect(() => {
    if (user) {
      setSpecialtyCode(user.specialty_code || "");
    }
  }, [user]);

  useEffect(() => {
    async function loadSpecialties() {
      try {
        setLoadingSpecialties(true);
        const data = await getSpecialties();
        setSpecialties(data || []);
      } catch (err) {
        console.error("Failed to load specialties:", err);
      } finally {
        setLoadingSpecialties(false);
      }
    }
    loadSpecialties();
  }, []);

  if (authLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-slate-500 font-medium">Đang tải thông tin cá nhân...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-md mx-auto mt-20 p-6 bg-white border border-slate-200 text-center space-y-4">
        <AlertCircle className="w-12 h-12 text-amber-500 mx-auto" />
        <h2 className="text-lg font-bold text-slate-800">Yêu cầu đăng nhập</h2>
        <p className="text-sm text-slate-600">Vui lòng đăng nhập để truy cập trang hồ sơ cá nhân.</p>
        <button
          onClick={() => router.push("/")}
          className="px-4 py-2 bg-blue-600 text-white text-sm font-semibold rounded hover:bg-blue-700 transition-colors"
        >
          Đăng nhập ngay
        </button>
      </div>
    );
  }

  const roleInfo = ROLE_LABELS[user.role] || {
    label: user.role,
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
  };

  const initials = (user.full_name || "BS")
    .split(" ")
    .filter(Boolean)
    .slice(-2)
    .map((n) => n[0])
    .join("")
    .toUpperCase();

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();

    try {
      setSaving(true);
      await updateProfile({
        specialty_code: specialtyCode || null,
      });

      await refreshUser();
      toast.success("Cập nhật chuyên khoa thành công!");
    } catch (err: any) {
      toast.error(err?.message || "Không thể cập nhật hồ sơ, vui lòng thử lại!");
    } finally {
      setSaving(false);
    }
  };

  const currentSpecialtyName =
    specialties.find((s) => s.code === (specialtyCode || user.specialty_code))?.name ||
    user.specialty_code ||
    "Chưa chọn chuyên khoa";

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div className="bg-white border border-slate-200 shadow-xs overflow-hidden">
        <div className="h-24 bg-gradient-to-r from-[#0A3268] via-[#124182] to-[#1D5BB0]" />
        <div className="px-6 sm:px-8 pb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-10">
          <div className="flex flex-col sm:flex-row sm:items-end gap-4">
            <div className="relative shrink-0">
              <Avatar className="h-24 w-24 ring-4 ring-white shadow-sm">
                {user.avatar_url && (
                  <AvatarImage src={user.avatar_url} alt={user.full_name} />
                )}
                <AvatarFallback className="bg-blue-100 text-[#0A3268] font-bold text-2xl">
                  {initials}
                </AvatarFallback>
              </Avatar>
              <span className="absolute bottom-1 right-1 h-4 w-4 rounded-full border-2 border-white bg-emerald-500" />
            </div>

            <div className="space-y-1 pt-2 sm:pt-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                  {user.full_name}
                </h1>
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-semibold border ${roleInfo.badgeClass}`}>
                  <Shield className="w-3 h-3" />
                  {roleInfo.label}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-500">{user.email}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs border-t sm:border-t-0 pt-3 sm:pt-0 border-slate-100">
            <div className="px-3 py-1.5 bg-emerald-50 border border-emerald-200 text-emerald-700 font-semibold inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Tài khoản hoạt động</span>
            </div>
            <div className="px-3 py-1.5 bg-blue-50 border border-blue-200 text-[#0A3268] font-semibold inline-flex items-center gap-1.5">
              <Stethoscope className="w-3.5 h-3.5" />
              <span>{currentSpecialtyName}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8">
          <form onSubmit={handleSave} className="bg-white border border-slate-200 shadow-xs p-6 sm:p-8 space-y-6">
            <div className="border-b border-slate-100 pb-4">
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-900">
                Thông tin tài khoản & Đào tạo
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Thông tin định danh được đồng bộ từ Google; bạn có thể cập nhật chuyên khoa đào tạo bên dưới.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Họ và tên
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    disabled
                    value={user.full_name}
                    className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 text-xs font-medium text-slate-600 cursor-not-allowed"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Địa chỉ Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    disabled
                    value={user.email}
                    className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 text-xs font-medium text-slate-600 cursor-not-allowed"
                  />
                </div>
              </div>

              <div className="sm:col-span-2 space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Chuyên khoa đào tạo (Specialty)
                </label>
                <div className="relative">
                  <Stethoscope className="w-4 h-4 text-[#0A3268] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    value={specialtyCode}
                    onChange={(e) => setSpecialtyCode(e.target.value)}
                    disabled={loadingSpecialties}
                    className="w-full pl-9 pr-9 py-2.5 bg-white border border-slate-300 text-xs font-medium text-slate-900 focus:outline-none focus:border-[#0A3268] focus:ring-1 focus:ring-[#0A3268] appearance-none cursor-pointer"
                  >
                    <option value="">-- Tất cả / Chưa phân bổ chuyên khoa --</option>
                    {specialties.map((spec) => (
                      <option key={spec.code} value={spec.code}>
                        {spec.name} ({spec.code})
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  setSpecialtyCode(user.specialty_code || "");
                }}
                className="px-4 py-2.5 bg-white border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Hủy thay đổi
              </button>

              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#0A3268] hover:bg-[#104382] text-white text-xs font-bold transition-all shadow-xs cursor-pointer disabled:opacity-50"
              >
                {saving ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Đang lưu...</span>
                  </>
                ) : (
                  <>
                    <Save className="w-3.5 h-3.5" />
                    <span>Lưu thay đổi</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>

        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white border border-slate-200 shadow-xs p-6 space-y-4">
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-900 border-b border-slate-100 pb-3">
              Phân quyền & Lộ trình
            </h3>
            <div className="space-y-3 text-xs">
              <div className="p-3 bg-slate-50 border border-slate-200 space-y-1">
                <span className="text-slate-400 block">Vai trò hệ thống</span>
                <span className="font-bold text-slate-900">{roleInfo.label}</span>
              </div>
              <div className="p-3 bg-slate-50 border border-slate-200 space-y-1">
                <span className="text-slate-400 block">Chuyên khoa áp dụng</span>
                <span className="font-bold text-[#0A3268]">{currentSpecialtyName}</span>
              </div>
              <p className="text-slate-500 leading-relaxed pt-1">
                Việc chọn đúng chuyên khoa giúp hệ thống gợi ý chính xác khung chương trình, câu hỏi lượng giá và ca bệnh lâm sàng phù hợp.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

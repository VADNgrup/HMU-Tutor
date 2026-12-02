"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { updateProfile, getSpecialties, changePassword, SpecialtyItem } from "@/services/auth";
import {
  User as UserIcon,
  Mail,
  Shield,
  Stethoscope,
  Save,
  CheckCircle2,
  AlertCircle,
  ChevronDown,
  Lock,
  Eye,
  EyeOff,
  KeyRound,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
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
  const [activeTab, setActiveTab] = useState<"profile" | "security">("profile");

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [changingPass, setChangingPass] = useState(false);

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

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword || !newPassword) {
      toast.error("Vui lòng nhập đầy đủ mật khẩu hiện tại và mật khẩu mới");
      return;
    }
    if (newPassword.length < 3) {
      toast.error("Mật khẩu mới phải có ít nhất 3 ký tự");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("Xác nhận mật khẩu mới không khớp");
      return;
    }
    try {
      setChangingPass(true);
      await changePassword(currentPassword, newPassword);
      toast.success("Đổi mật khẩu thành công!");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err: any) {
      toast.error(err?.message || "Không thể đổi mật khẩu, vui lòng kiểm tra lại");
    } finally {
      setChangingPass(false);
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
        <div className="lg:col-span-3 space-y-4">
          <div className="bg-white border border-slate-200 shadow-xs p-2 space-y-1">
            <button
              type="button"
              onClick={() => setActiveTab("profile")}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-xs font-bold transition-colors cursor-pointer text-left ${
                activeTab === "profile"
                  ? "bg-blue-50 text-[#0A3268] border-l-3 border-[#0A3268]"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900 border-l-3 border-transparent"
              }`}
            >
              <UserIcon className="w-4 h-4 shrink-0" />
              <span>Thông tin cá nhân</span>
            </button>

            {user.has_password && (
              <button
                type="button"
                onClick={() => setActiveTab("security")}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-xs font-bold transition-colors cursor-pointer text-left ${
                  activeTab === "security"
                    ? "bg-blue-50 text-[#0A3268] border-l-3 border-[#0A3268]"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900 border-l-3 border-transparent"
                }`}
              >
                <KeyRound className="w-4 h-4 shrink-0" />
                <span>Bảo mật & Mật khẩu</span>
              </button>
            )}
          </div>

          <div className="bg-white border border-slate-200 shadow-xs p-5 space-y-3 text-xs">
            <div className="font-bold uppercase tracking-wider text-slate-800 border-b border-slate-100 pb-2">
              Tóm tắt đào tạo
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Vai trò</span>
                <span className="font-semibold text-slate-800 text-right">{roleInfo.label}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Chuyên khoa</span>
                <span className="font-semibold text-[#0A3268] text-right truncate">{currentSpecialtyName}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-9">
          {activeTab === "profile" ? (
            <form onSubmit={handleSave} className="bg-white border border-slate-200 shadow-xs p-6 sm:p-8 space-y-6">
              <div className="border-b border-slate-100 pb-4">
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-900">
                  Thông tin tài khoản & Đào tạo
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Quản lý thông tin định danh và chuyên khoa đào tạo áp dụng cho lộ trình học tập.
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
          ) : (
            <form onSubmit={handleChangePassword} className="bg-white border border-slate-200 shadow-xs p-6 sm:p-8 space-y-6">
              <div className="border-b border-slate-100 pb-4">
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-900 flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[#0A3268]" />
                  <span>Bảo mật & Đổi mật khẩu</span>
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Cập nhật mật khẩu đăng nhập cho tài khoản nội bộ của bạn.
                </p>
              </div>

              <div className="space-y-4 w-full">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Mật khẩu hiện tại
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <Input
                      type={showCurrent ? "text" : "password"}
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="Nhập mật khẩu hiện tại..."
                      required
                      className="w-full h-10 pl-9 pr-10 rounded-none border-slate-300 text-xs focus-visible:ring-[#0A3268]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCurrent((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                      aria-label={showCurrent ? "Ẩn mật khẩu hiện tại" : "Hiện mật khẩu hiện tại"}
                    >
                      {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Mật khẩu mới
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <Input
                      type={showNew ? "text" : "password"}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Tối thiểu 3 ký tự..."
                      required
                      className="w-full h-10 pl-9 pr-10 rounded-none border-slate-300 text-xs focus-visible:ring-[#0A3268]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNew((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                      aria-label={showNew ? "Ẩn mật khẩu mới" : "Hiện mật khẩu mới"}
                    >
                      {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Xác nhận mật khẩu mới
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <Input
                      type={showConfirm ? "text" : "password"}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Nhập lại mật khẩu mới..."
                      required
                      className={`w-full h-10 pl-9 pr-10 rounded-none text-xs ${
                        confirmPassword && confirmPassword !== newPassword
                          ? "border-rose-400 focus-visible:ring-rose-500"
                          : "border-slate-300 focus-visible:ring-[#0A3268]"
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                      aria-label={showConfirm ? "Ẩn xác nhận mật khẩu" : "Hiện xác nhận mật khẩu"}
                    >
                      {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
                <button
                  type="submit"
                  disabled={changingPass || !currentPassword || !newPassword || newPassword !== confirmPassword}
                  className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#0A3268] hover:bg-[#104382] text-white text-xs font-bold transition-all shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {changingPass ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Đang cập nhật...</span>
                    </>
                  ) : (
                    <>
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>Cập nhật mật khẩu</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

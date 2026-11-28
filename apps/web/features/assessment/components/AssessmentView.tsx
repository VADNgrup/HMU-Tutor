"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  FileCheck,
  Stethoscope,
  MessageSquareQuote,
  Clock,
  ArrowRight,
  X,
  User,
  Activity,
  Layers,
  Sparkles,
  ChevronRight,
  ShieldAlert,
  Loader2,
  CheckCircle2,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useAssessmentData } from "../hooks/useAssessmentData";
import { useOsceRecords } from "@/features/minicex/hooks/useOsceRecords";
import { startTheorySession } from "../services/assessment.api";
import {
  createClinicalAssessmentSession,
  fetchMiniCexConfigs,
  fetchCBDConfigs,
} from "@/features/minicex/services/mini-cex.api";
import { CaseConfigItem } from "@/features/minicex/types/mini-cex.types";
import { toast } from "sonner";
import { formatAssessmentError } from "../utils/assessment-error";
import { AdaptiveStartForm } from "./AdaptiveStartForm";
import { fetchAdaptiveTopics } from "../services/adaptive.api";

type AssessmentModalType = "MCQ" | "ADAPTIVE" | "MINI_CEX" | "CBD" | null;

export function AssessmentView() {
  const router = useRouter();
  const { user } = useAuth();
  const { tests, loading: loadingTests } = useAssessmentData();
  const { records, loading: loadingRecords } = useOsceRecords();

  const [minicexConfigs, setMinicexConfigs] = useState<CaseConfigItem[]>([]);
  const [cbdConfigs, setCbdConfigs] = useState<CaseConfigItem[]>([]);
  const [loadingConfigs, setLoadingConfigs] = useState(false);
  const [adaptiveTopicCount, setAdaptiveTopicCount] = useState<number | null>(null);

  const [activeModal, setActiveModal] = useState<AssessmentModalType>(null);
  const [startingId, setStartingId] = useState<string | null>(null);

  useEffect(() => {
    async function loadConfigs() {
      try {
        setLoadingConfigs(true);
        const [miniRes, cbdRes, topicsRes] = await Promise.allSettled([
          fetchMiniCexConfigs(50),
          fetchCBDConfigs(50),
          fetchAdaptiveTopics(),
        ]);
        if (miniRes.status === "fulfilled") setMinicexConfigs(miniRes.value.items || []);
        if (cbdRes.status === "fulfilled") setCbdConfigs(cbdRes.value.items || []);
        if (topicsRes.status === "fulfilled") setAdaptiveTopicCount(topicsRes.value.length);
      } catch {
        //
      } finally {
        setLoadingConfigs(false);
      }
    }
    loadConfigs();
  }, []);

  const isStaff = user?.role === "TEACHER" || user?.role === "SYSTEM_ADMIN";

  const handleStartMcq = async (testId: string) => {
    setStartingId(testId);
    try {
      const session = await startTheorySession(testId);
      router.push(`/danh-gia/${session.id}`);
    } catch (err) {
      toast.error("Không thể khởi tạo bài thi lý thuyết", {
        description: err instanceof Error ? err.message : "Đã xảy ra lỗi khi tạo phiên thi.",
      });
    } finally {
      setStartingId(null);
    }
  };

  const handleStartMiniCex = async (configId: string) => {
    if (!user) return;
    setStartingId(configId);
    try {
      const session = await createClinicalAssessmentSession({
        assessment_type: "MINI_CEX",
        assessment_mode: "AI_SIMULATION",
        learner_id: user.id,
        case_minicex_config_id: configId,
      });
      router.push(`/danh-gia/minicex/${session.id}`);
    } catch (err) {
      const info = formatAssessmentError(err instanceof Error ? err.message : String(err), isStaff);
      toast.error(info.title, {
        description: info.description,
        duration: 7000,
      });
    } finally {
      setStartingId(null);
    }
  };

  const handleStartCbd = async (configId: string) => {
    if (!user) return;
    setStartingId(configId);
    try {
      const session = await createClinicalAssessmentSession({
        assessment_type: "CBD",
        assessment_mode: "AI_SIMULATION",
        learner_id: user.id,
        case_cbd_config_id: configId,
      });
      router.push(`/danh-gia/minicex/${session.id}`);
    } catch (err) {
      const info = formatAssessmentError(err instanceof Error ? err.message : String(err), isStaff);
      toast.error(info.title, {
        description: info.description,
        duration: 7000,
      });
    } finally {
      setStartingId(null);
    }
  };

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* 1. Header Giới thiệu Chuẩn Y khoa */}
      <div className="pb-4 border-b border-slate-200">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Lượng giá & Khảo thí Năng lực Lâm sàng
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 max-w-2xl">
            Lựa chọn 1 trong 3 hình thức lượng giá chuẩn mực y khoa (Workplace-Based Assessment) để bắt đầu phiên kiểm tra trực tuyến.
          </p>
        </div>
      </div>

      {/* 2. Hàng Card Dạng Bài Thi Lâm Sàng & Thích Ứng */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5 items-stretch">
        {/* CARD 1: MCQ */}
        <div
          onClick={() => setActiveModal("MCQ")}
          className="border border-slate-200 bg-white hover:border-blue-400 hover:shadow-lg transition-all cursor-pointer flex flex-col justify-between overflow-hidden group"
        >
          <div>
            {/* Header dải banner */}
            <div className="relative h-28 bg-gradient-to-r from-[#0A3268] via-[#104382] to-[#1A569D] p-4 flex flex-col justify-between text-white overflow-hidden">
              <div className="absolute inset-0 opacity-10 bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:12px_12px]" />
              <div className="flex items-center justify-between z-10">
                <span className="text-[10px] font-bold uppercase tracking-wider bg-white/20 backdrop-blur-xs px-2 py-0.5 border border-white/30 text-white">
                  Lượng giá Kiến thức
                </span>
                <span className="text-xs font-mono font-semibold text-blue-200">
                  {tests.length} Đề thi
                </span>
              </div>
              <div className="flex items-center gap-2.5 z-10">
                <div className="w-9 h-9 rounded-none bg-white/10 backdrop-blur-xs border border-white/20 flex items-center justify-center text-white shrink-0">
                  <FileCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold leading-tight text-white">
                    Trắc nghiệm lý thuyết
                  </h3>
                  <p className="text-[11px] text-blue-200">Đánh giá kiến thức cơ sở (MCQ)</p>
                </div>
              </div>
            </div>

            {/* Nội dung card */}
            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed min-h-[44px]">
                Kiểm tra kiến thức bệnh học nền tảng, dược lý lâm sàng, phân tích case vignette và các phác đồ điều trị của Bộ Y Tế.
              </p>

              <div className="space-y-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Thời lượng bài làm:</span>
                  <span className="font-semibold text-slate-800">15 – 30 phút</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Hình thức câu hỏi:</span>
                  <span className="font-semibold text-slate-800">20 – 50 câu trắc nghiệm</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Mục tiêu đo lường:</span>
                  <span className="font-semibold text-[#0A3268]">Kiến thức nền & Chẩn đoán</span>
                </div>
              </div>
            </div>
          </div>

          <div className="p-5 pt-0">
            <button
              type="button"
              className="w-full py-2.5 bg-slate-50 group-hover:bg-[#0A3268] text-slate-800 group-hover:text-white border border-slate-200 group-hover:border-[#0A3268] text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              <span>Xem danh sách đề thi</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div onClick={() => setActiveModal("ADAPTIVE")} className="border border-slate-200 bg-white hover:border-cyan-600 hover:shadow-lg transition-all cursor-pointer flex flex-col justify-between overflow-hidden group">
          <div>
            <div className="relative h-28 bg-gradient-to-r from-[#0E4C5A] via-[#106072] to-[#16788F] p-4 flex flex-col justify-between text-white overflow-hidden">
              <div className="absolute inset-0 opacity-10 bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:12px_12px]" />
              <div className="flex items-center justify-between z-10">
                <span className="text-[10px] font-bold uppercase tracking-wider bg-white/20 backdrop-blur-xs px-2 py-0.5 border border-white/30 text-white">Luyện tập thích ứng</span>
                <span className="text-xs font-mono font-semibold text-cyan-200">{adaptiveTopicCount ?? "—"} Chủ đề</span>
              </div>
              <div className="flex items-center gap-2.5 z-10">
                <div className="w-9 h-9 rounded-none bg-white/10 backdrop-blur-xs border border-white/20 flex items-center justify-center text-white shrink-0">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold leading-tight text-white">Trắc nghiệm thích ứng</h3>
                  <p className="text-[11px] text-cyan-200">Khảo sát năng lực thích ứng</p>
                </div>
              </div>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed min-h-[44px]">Chọn chủ đề, số câu và độ khó khởi tạo. Câu hỏi tiếp theo thích ứng với câu trả lời của bạn.</p>
              <div className="space-y-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Thời lượng làm bài:</span>
                  <span className="font-semibold text-slate-800">-</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Hình thức luyện tập:</span>
                  <span className="font-semibold text-slate-800">Trả theo mức độ</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Mục tiêu đo lường:</span>
                  <span className="font-semibold text-[#0E4C5A]">Kiến thức củng cố</span>
                </div>
              </div>
            </div>
          </div>
          <div className="p-5 pt-0">
            <button type="button" className="w-full py-2.5 bg-slate-50 group-hover:bg-[#0E4C5A] text-slate-800 group-hover:text-white border border-slate-200 group-hover:border-[#0E4C5A] text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer">
              <span>Bắt đầu luyện tập</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* CARD 2: Mini-CEX */}
        <div
          onClick={() => setActiveModal("MINI_CEX")}
          className="border border-slate-200 bg-white hover:border-teal-500 hover:shadow-lg transition-all cursor-pointer flex flex-col justify-between overflow-hidden group"
        >
          <div>
            {/* Header dải banner */}
            <div className="relative h-28 bg-gradient-to-r from-[#004D40] via-[#00695C] to-[#00796B] p-4 flex flex-col justify-between text-white overflow-hidden">
              <div className="absolute inset-0 opacity-10 bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:12px_12px]" />
              <div className="flex items-center justify-between z-10">
                <span className="text-[10px] font-bold uppercase tracking-wider bg-white/20 backdrop-blur-xs px-2 py-0.5 border border-white/30 text-white">
                  Mô phỏng Trực tiếp
                </span>
                <span className="text-xs font-mono font-semibold text-teal-200">
                  {minicexConfigs.length} Ca lâm sàng
                </span>
              </div>
              <div className="flex items-center gap-2.5 z-10">
                <div className="w-9 h-9 rounded-none bg-white/10 backdrop-blur-xs border border-white/20 flex items-center justify-center text-white shrink-0">
                  <Stethoscope className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold leading-tight text-white">
                    Khám lâm sàng ảo (Mini-CEX)
                  </h3>
                  <p className="text-[11px] text-teal-200">Đánh giá kỹ năng lâm sàng trực tiếp</p>
                </div>
              </div>
            </div>

            {/* Nội dung card */}
            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed min-h-[44px]">
                Đóng vai bác sĩ tương tác trực tiếp với người bệnh ảo AI: khai thác tiền sử, bệnh sử, chỉ định khám thực thể và đề xuất hướng xử trí.
              </p>

              <div className="space-y-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Thời gian khám:</span>
                  <span className="font-semibold text-slate-800">15 phút tương tác</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Khung đánh giá:</span>
                  <span className="font-semibold text-slate-800">8 tiêu chí chuẩn Quốc tế</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Mục tiêu đo lường:</span>
                  <span className="font-semibold text-teal-800">Hỏi bệnh, Khám & Giao tiếp</span>
                </div>
              </div>
            </div>
          </div>

          <div className="p-5 pt-0">
            <button
              type="button"
              className="w-full py-2.5 bg-slate-50 group-hover:bg-[#004D40] text-slate-800 group-hover:text-white border border-slate-200 group-hover:border-[#004D40] text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              <span>Xem danh sách ca bệnh</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* CARD 3: CBD */}
        <div
          onClick={() => setActiveModal("CBD")}
          className="border border-slate-200 bg-white hover:border-indigo-500 hover:shadow-lg transition-all cursor-pointer flex flex-col justify-between overflow-hidden group"
        >
          <div>
            {/* Header dải banner */}
            <div className="relative h-28 bg-gradient-to-r from-[#1E1B4B] via-[#2E2874] to-[#3730A3] p-4 flex flex-col justify-between text-white overflow-hidden">
              <div className="absolute inset-0 opacity-10 bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:12px_12px]" />
              <div className="flex items-center justify-between z-10">
                <span className="text-[10px] font-bold uppercase tracking-wider bg-white/20 backdrop-blur-xs px-2 py-0.5 border border-white/30 text-white">
                  Biện luận Chuyên sâu
                </span>
                <span className="text-xs font-mono font-semibold text-indigo-200">
                  {cbdConfigs.length} Bệnh án
                </span>
              </div>
              <div className="flex items-center gap-2.5 z-10">
                <div className="w-9 h-9 rounded-none bg-white/10 backdrop-blur-xs border border-white/20 flex items-center justify-center text-white shrink-0">
                  <MessageSquareQuote className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold leading-tight text-white">
                    Biện luận ca bệnh (CBD)
                  </h3>
                  <p className="text-[11px] text-indigo-200">Thảo luận lập luận dựa trên ca bệnh</p>
                </div>
              </div>
            </div>

            {/* Nội dung card */}
            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed min-h-[44px]">
                Vấn đáp trực tiếp với hội đồng/AI Assessor về lập luận chẩn đoán phân biệt, đọc cận lâm sàng chuyên sâu và kế hoạch điều trị ca bệnh nặng.
              </p>

              <div className="space-y-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Thời gian vấn đáp:</span>
                  <span className="font-semibold text-slate-800">20 phút thảo luận</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Phương pháp:</span>
                  <span className="font-semibold text-slate-800">Đặt câu hỏi chất vấn sâu</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Mục tiêu đo lường:</span>
                  <span className="font-semibold text-indigo-800">Tư duy lập luận & Điều trị</span>
                </div>
              </div>
            </div>
          </div>

          <div className="p-5 pt-0">
            <button
              type="button"
              className="w-full py-2.5 bg-slate-50 group-hover:bg-[#1E1B4B] text-slate-800 group-hover:text-white border border-slate-200 group-hover:border-[#1E1B4B] text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              <span>Xem danh sách ca thảo luận</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* 3. Modal Popup Danh sách chi tiết */}
      {activeModal && (
        <div
          onClick={() => setActiveModal(null)}
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl border border-slate-200/90 w-full max-w-4xl max-h-[88vh] flex flex-col shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200"
          >
            <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-white">
              <div className="space-y-1">
                {activeModal !== "ADAPTIVE" && (
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 bg-emerald-50 border border-emerald-200/80 px-2.5 py-0.5 rounded-full">
                      {activeModal === "MCQ" && "Hình thức: Trắc nghiệm lý thuyết"}
                      {activeModal === "MINI_CEX" && "Hình thức: Khám lâm sàng ảo Mini-CEX"}
                      {activeModal === "CBD" && "Hình thức: Thảo luận ca bệnh CBD"}
                    </span>
                  </div>
                )}
                <h3 className="text-base sm:text-lg font-bold text-slate-900">
                  {activeModal === "MCQ" && "Danh sách Đề thi Trắc nghiệm Lý thuyết (MCQ)"}
                  {activeModal === "ADAPTIVE" && "Cấu hình bài trắc nghiệm thích ứng"}
                  {activeModal === "MINI_CEX" && "Danh sách Ca bệnh Khám lâm sàng ảo (Mini-CEX)"}
                  {activeModal === "CBD" && "Danh sách Bệnh án Biện luận Ca bệnh (CBD)"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-4 bg-slate-50/50">
              {activeModal === "ADAPTIVE" && <AdaptiveStartForm />}
              {activeModal === "MCQ" && (
                loadingTests ? (
                  <div className="py-16 flex items-center justify-center">
                    <Loader2 className="w-8 h-8 animate-spin text-slate-400" />
                  </div>
                ) : tests.length === 0 ? (
                  <div className="py-16 text-center text-xs text-slate-500">Chưa có bài thi trắc nghiệm nào.</div>
                ) : (
                  <div className="space-y-3">
                    {tests.map((test) => (
                      <div
                        key={test.id}
                        className="p-4 border border-slate-200 bg-white hover:border-blue-400 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 border border-blue-200">
                              {test.topic_name || "Nội khoa"}
                            </span>
                            <span className="text-[11px] font-mono text-slate-400">{test.code}</span>
                          </div>
                          <h4 className="text-sm sm:text-base font-bold text-slate-900">{test.title}</h4>
                          <div className="text-xs text-slate-500 flex items-center gap-3">
                            <span className="flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 text-slate-400" />
                              {test.time_limit_seconds ? Math.round(test.time_limit_seconds / 60) : 30} phút
                            </span>
                            <span>•</span>
                            <span className="flex items-center gap-1">
                              <Layers className="w-3.5 h-3.5 text-slate-400" />
                              {test.questions_count || 20} câu hỏi
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={startingId === test.id}
                          onClick={() => handleStartMcq(test.id)}
                          className="shrink-0 px-5 py-2.5 bg-[#0A3268] hover:bg-blue-800 text-white text-xs font-semibold flex items-center justify-center cursor-pointer disabled:opacity-50 transition-colors"
                        >
                          {startingId === test.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <span>Bắt đầu làm bài</span>
                          )}
                        </button>
                      </div>
                    ))}
                  </div>
                )
              )}

              {activeModal === "MINI_CEX" && (
                loadingConfigs ? (
                  <div className="py-16 flex items-center justify-center">
                    <Loader2 className="w-8 h-8 animate-spin text-slate-400" />
                  </div>
                ) : minicexConfigs.length === 0 ? (
                  <div className="py-16 text-center text-xs text-slate-500">Chưa có ca bệnh Mini-CEX nào được công bố.</div>
                ) : (
                  <div className="space-y-3">
                    {minicexConfigs.map((cfg) => (
                      <div
                        key={cfg.id}
                        className="p-4 border border-slate-200 bg-white hover:border-teal-400 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-semibold text-teal-800 bg-teal-50 px-2 py-0.5 border border-teal-200">
                              Mini-CEX Case Config
                            </span>
                            <span className="text-[11px] font-mono text-slate-400">{cfg.code}</span>
                          </div>
                          <h4 className="text-sm sm:text-base font-bold text-slate-900">{cfg.title}</h4>
                          <p className="text-xs text-slate-500">
                            Khảo thí kỹ năng lâm sàng toàn diện: Hỏi bệnh, khám thực thể, chỉ định CLS &amp; tóm tắt bệnh án.
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={startingId === cfg.id}
                          onClick={() => handleStartMiniCex(cfg.id)}
                          className="shrink-0 px-5 py-2.5 bg-[#004D40] hover:bg-[#00382E] text-white text-xs font-semibold flex items-center justify-center cursor-pointer disabled:opacity-50 transition-colors"
                        >
                          {startingId === cfg.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <span>Vào phòng khám</span>
                          )}
                        </button>
                      </div>
                    ))}
                  </div>
                )
              )}

              {activeModal === "CBD" && (
                loadingConfigs ? (
                  <div className="py-16 flex items-center justify-center">
                    <Loader2 className="w-8 h-8 animate-spin text-slate-400" />
                  </div>
                ) : cbdConfigs.length === 0 ? (
                  <div className="py-16 text-center text-xs text-slate-500">Chưa có ca bệnh thảo luận nào được công bố.</div>
                ) : (
                  <div className="space-y-3">
                    {cbdConfigs.map((cfg) => (
                      <div
                        key={cfg.id}
                        className="p-4 border border-slate-200 bg-white hover:border-indigo-400 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-semibold text-indigo-800 bg-indigo-50 px-2 py-0.5 border border-indigo-200">
                              {cfg.mode === "advance" ? "CBD Advance Mode" : "CBD Basic Mode"}
                            </span>
                            <span className="text-[11px] font-mono text-slate-400">{cfg.code}</span>
                          </div>
                          <h4 className="text-sm sm:text-base font-bold text-slate-900">{cfg.title}</h4>
                          <p className="text-xs text-slate-500 line-clamp-1">
                            Biện luận chẩn đoán phân biệt &amp; giải thích quyết định cận lâm sàng dựa trên ca lâm sàng thực tế.
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={startingId === cfg.id}
                          onClick={() => handleStartCbd(cfg.id)}
                          className="shrink-0 px-5 py-2.5 bg-[#1E1B4B] hover:bg-[#16133B] text-white text-xs font-semibold flex items-center justify-center cursor-pointer disabled:opacity-50 transition-colors"
                        >
                          {startingId === cfg.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <span>Vào thảo luận ca</span>
                          )}
                        </button>
                      </div>
                    ))}
                  </div>
                )
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

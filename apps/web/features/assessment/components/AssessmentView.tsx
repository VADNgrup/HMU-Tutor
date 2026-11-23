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
  BrainCircuit,
  Sliders,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useAssessmentData } from "../hooks/useAssessmentData";
import { useOsceRecords } from "@/features/minicex/hooks/useOsceRecords";
import {
  startTheorySession,
  startAdaptiveSession,
  fetchPublishedTopics,
} from "../services/assessment.api";
import {
  createClinicalAssessmentSession,
  fetchMiniCexConfigs,
  fetchCBDConfigs,
} from "@/features/minicex/services/mini-cex.api";
import { CaseConfigItem } from "@/features/minicex/types/mini-cex.types";
import { KnowledgeTopicOption } from "../types/assessment.types";
import { toast } from "sonner";
import { formatAssessmentError } from "../utils/assessment-error";

type AssessmentModalType = "MCQ" | "ADAPTIVE_MCQ" | "MINI_CEX" | "CBD" | null;

export function AssessmentView() {
  const router = useRouter();
  const { user } = useAuth();
  const { tests, loading: loadingTests } = useAssessmentData();
  const { records, loading: loadingRecords } = useOsceRecords();

  const [minicexConfigs, setMinicexConfigs] = useState<CaseConfigItem[]>([]);
  const [cbdConfigs, setCbdConfigs] = useState<CaseConfigItem[]>([]);
  const [loadingConfigs, setLoadingConfigs] = useState(false);
  const [errorConfigs, setErrorConfigs] = useState<string | null>(null);

  const [topics, setTopics] = useState<KnowledgeTopicOption[]>([]);
  const [loadingTopics, setLoadingTopics] = useState(false);
  const [selectedTopics, setSelectedTopics] = useState<string[]>([]);
  const [maxQuestions, setMaxQuestions] = useState<number>(10);
  const [initialDifficulty, setInitialDifficulty] = useState<"EASY" | "MEDIUM" | "HARD">("MEDIUM");

  const [activeModal, setActiveModal] = useState<AssessmentModalType>(null);
  const [startingId, setStartingId] = useState<string | null>(null);
  const [startingAdaptive, setStartingAdaptive] = useState(false);

  useEffect(() => {
    async function loadConfigs() {
      try {
        setLoadingConfigs(true);
        setErrorConfigs(null);
        const [miniRes, cbdRes] = await Promise.allSettled([
          fetchMiniCexConfigs(50),
          fetchCBDConfigs(50),
        ]);
        if (miniRes.status === "fulfilled") {
          setMinicexConfigs(miniRes.value.items || []);
        } else {
          console.error("Lỗi tải Mini-CEX configs:", miniRes.reason);
        }
        if (cbdRes.status === "fulfilled") {
          setCbdConfigs(cbdRes.value.items || []);
        } else {
          console.error("Lỗi tải CBD configs:", cbdRes.reason);
          setErrorConfigs(cbdRes.reason instanceof Error ? cbdRes.reason.message : String(cbdRes.reason));
        }
      } catch (err) {
        setErrorConfigs(err instanceof Error ? err.message : String(err));
      } finally {
        setLoadingConfigs(false);
      }
    }
    loadConfigs();
  }, []);

  useEffect(() => {
    async function loadTopics() {
      try {
        setLoadingTopics(true);
        const data = await fetchPublishedTopics();
        setTopics(data);
      } catch (err) {
        console.error("Lỗi tải topics:", err);
      } finally {
        setLoadingTopics(false);
      }
    }
    loadTopics();
  }, []);

  const isStaff = user?.role === "TEACHER" || user?.role === "SYSTEM_ADMIN";

  const handleStartAdaptive = async () => {
    if (selectedTopics.length === 0) {
      toast.error("Vui lòng chọn ít nhất 1 chủ đề kiến thức");
      return;
    }
    setStartingAdaptive(true);
    try {
      const session = await startAdaptiveSession({
        topic_codes: selectedTopics,
        max_questions: maxQuestions,
        initial_difficulty: initialDifficulty,
      });
      router.push(`/danh-gia/thich-ung/${session.id}`);
    } catch (err) {
      toast.error("Không thể khởi tạo bài luyện tập thích ứng", {
        description:
          err instanceof Error
            ? err.message
            : "Đã xảy ra lỗi khi tạo phiên thích ứng.",
      });
    } finally {
      setStartingAdaptive(false);
    }
  };

  const handleToggleTopic = (code: string) => {
    setSelectedTopics((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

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
            Lựa chọn hình thức lượng giá kiến thức hoặc chuẩn mực y khoa (Workplace-Based Assessment) để bắt đầu phiên kiểm tra trực tuyến.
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
            <div className="relative min-h-[110px] bg-gradient-to-r from-[#0A3268] via-[#104382] to-[#1A569D] p-3.5 flex flex-col justify-between text-white overflow-hidden">
              <div className="absolute inset-0 opacity-10 bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:12px_12px]" />
              <div className="flex items-center justify-between gap-2 z-10 mb-2">
                <span className="text-[10px] font-bold uppercase tracking-wider bg-white/20 backdrop-blur-xs px-2 py-0.5 border border-white/30 text-white whitespace-nowrap">
                  Lượng giá Kiến thức
                </span>
                <span className="text-xs font-mono font-semibold text-blue-200 shrink-0">
                  {tests.length} Đề thi
                </span>
              </div>
              <div className="flex items-center gap-2.5 z-10">
                <div className="w-8 h-8 bg-white/10 backdrop-blur-xs border border-white/20 flex items-center justify-center text-white shrink-0">
                  <FileCheck className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-bold leading-tight text-white truncate">
                    Trắc nghiệm lý thuyết
                  </h3>
                  <p className="text-[11px] text-blue-200 truncate">MCQ Standard Test</p>
                </div>
              </div>
            </div>

            {/* Nội dung card */}
            <div className="p-4 space-y-3.5">
              <p className="text-xs text-slate-600 leading-relaxed min-h-[44px]">
                Kiểm tra kiến thức bệnh học nền tảng, dược lý lâm sàng, phân tích case vignette và các phác đồ điều trị của Bộ Y Tế.
              </p>

              <div className="space-y-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400 shrink-0">Thời lượng:</span>
                  <span className="font-semibold text-slate-800 text-right">15 – 30 phút</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400 shrink-0">Hình thức:</span>
                  <span className="font-semibold text-slate-800 text-right">20 – 50 câu</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400 shrink-0">Đo lường:</span>
                  <span className="font-semibold text-[#0A3268] text-right truncate">Kiến thức nền &amp; Chẩn đoán</span>
                </div>
              </div>
            </div>
          </div>

          <div className="p-4 pt-0">
            <button
              type="button"
              className="w-full py-2 bg-slate-50 group-hover:bg-[#0A3268] text-slate-800 group-hover:text-white border border-slate-200 group-hover:border-[#0A3268] text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              <span>Xem danh sách đề thi</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* CARD 2: ADAPTIVE MCQ */}
        <div
          onClick={() => setActiveModal("ADAPTIVE_MCQ")}
          className="border border-slate-200 bg-white hover:border-cyan-600 hover:shadow-lg transition-all cursor-pointer flex flex-col justify-between overflow-hidden group"
        >
          <div>
            {/* Header dải banner */}
            <div className="relative min-h-[110px] bg-gradient-to-r from-[#0E4C5A] via-[#106072] to-[#16788F] p-3.5 flex flex-col justify-between text-white overflow-hidden">
              <div className="absolute inset-0 opacity-10 bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:12px_12px]" />
              <div className="flex items-center justify-between gap-2 z-10 mb-2">
                <span className="text-[10px] font-bold uppercase tracking-wider bg-white/20 backdrop-blur-xs px-2 py-0.5 border border-white/30 text-white whitespace-nowrap">
                  Luyện tập Thích ứng
                </span>
                <span className="text-xs font-mono font-semibold text-cyan-200 shrink-0">
                  1 – 1 câu hỏi
                </span>
              </div>
              <div className="flex items-center gap-2.5 z-10">
                <div className="w-8 h-8 bg-white/10 backdrop-blur-xs border border-white/20 flex items-center justify-center text-white shrink-0">
                  <BrainCircuit className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-bold leading-tight text-white truncate">
                    Trắc nghiệm thích ứng
                  </h3>
                  <p className="text-[11px] text-cyan-200 truncate">Adaptive Testing</p>
                </div>
              </div>
            </div>

            {/* Nội dung card */}
            <div className="p-4 space-y-3.5">
              <p className="text-xs text-slate-600 leading-relaxed min-h-[44px]">
                Thi từng câu hỏi tương tác 1-1: hệ thống tự động đánh giá năng lực tức thì và điều chỉnh độ khó câu tiếp theo phù hợp với bạn.
              </p>

              <div className="space-y-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400 shrink-0">Tương tác:</span>
                  <span className="font-semibold text-slate-800 text-right">Từng câu 1-1</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400 shrink-0">Thuật toán:</span>
                  <span className="font-semibold text-slate-800 text-right truncate">Cân bằng chủ đề</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400 shrink-0">Đo lường:</span>
                  <span className="font-semibold text-cyan-800 text-right truncate">Năng lực thực chất</span>
                </div>
              </div>
            </div>
          </div>

          <div className="p-4 pt-0">
            <button
              type="button"
              className="w-full py-2 bg-slate-50 group-hover:bg-[#0E4C5A] text-slate-800 group-hover:text-white border border-slate-200 group-hover:border-[#0E4C5A] text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              <span>Cấu hình &amp; Bắt đầu</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* CARD 3: Mini-CEX */}
        <div
          onClick={() => setActiveModal("MINI_CEX")}
          className="border border-slate-200 bg-white hover:border-teal-500 hover:shadow-lg transition-all cursor-pointer flex flex-col justify-between overflow-hidden group"
        >
          <div>
            {/* Header dải banner */}
            <div className="relative min-h-[110px] bg-gradient-to-r from-[#004D40] via-[#00695C] to-[#00796B] p-3.5 flex flex-col justify-between text-white overflow-hidden">
              <div className="absolute inset-0 opacity-10 bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:12px_12px]" />
              <div className="flex items-center justify-between gap-2 z-10 mb-2">
                <span className="text-[10px] font-bold uppercase tracking-wider bg-white/20 backdrop-blur-xs px-2 py-0.5 border border-white/30 text-white whitespace-nowrap">
                  Mô phỏng Trực tiếp
                </span>
                <span className="text-xs font-mono font-semibold text-teal-200 shrink-0">
                  {minicexConfigs.length} Ca lâm sàng
                </span>
              </div>
              <div className="flex items-center gap-2.5 z-10">
                <div className="w-8 h-8 bg-white/10 backdrop-blur-xs border border-white/20 flex items-center justify-center text-white shrink-0">
                  <Stethoscope className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-bold leading-tight text-white truncate">
                    Khám lâm sàng ảo (Mini-CEX)
                  </h3>
                  <p className="text-[11px] text-teal-200 truncate">Mini-CEX Simulation</p>
                </div>
              </div>
            </div>

            {/* Nội dung card */}
            <div className="p-4 space-y-3.5">
              <p className="text-xs text-slate-600 leading-relaxed min-h-[44px]">
                Đóng vai bác sĩ tương tác trực tiếp với người bệnh ảo AI: khai thác tiền sử, bệnh sử, chỉ định khám thực thể và đề xuất hướng xử trí.
              </p>

              <div className="space-y-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400 shrink-0">Thời lượng:</span>
                  <span className="font-semibold text-slate-800 text-right">15 phút tương tác</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400 shrink-0">Tiêu chuẩn:</span>
                  <span className="font-semibold text-slate-800 text-right truncate">8 tiêu chí Quốc tế</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400 shrink-0">Đo lường:</span>
                  <span className="font-semibold text-teal-800 text-right truncate">Khám &amp; Giao tiếp</span>
                </div>
              </div>
            </div>
          </div>

          <div className="p-4 pt-0">
            <button
              type="button"
              className="w-full py-2 bg-slate-50 group-hover:bg-[#004D40] text-slate-800 group-hover:text-white border border-slate-200 group-hover:border-[#004D40] text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              <span>Xem danh sách ca bệnh</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* CARD 4: CBD */}
        <div
          onClick={() => setActiveModal("CBD")}
          className="border border-slate-200 bg-white hover:border-indigo-500 hover:shadow-lg transition-all cursor-pointer flex flex-col justify-between overflow-hidden group"
        >
          <div>
            {/* Header dải banner */}
            <div className="relative min-h-[110px] bg-gradient-to-r from-[#1E1B4B] via-[#2E2874] to-[#3730A3] p-3.5 flex flex-col justify-between text-white overflow-hidden">
              <div className="absolute inset-0 opacity-10 bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:12px_12px]" />
              <div className="flex items-center justify-between gap-2 z-10 mb-2">
                <span className="text-[10px] font-bold uppercase tracking-wider bg-white/20 backdrop-blur-xs px-2 py-0.5 border border-white/30 text-white whitespace-nowrap">
                  Biện luận Chuyên sâu
                </span>
                <span className="text-xs font-mono font-semibold text-indigo-200 shrink-0">
                  {cbdConfigs.length} Bệnh án
                </span>
              </div>
              <div className="flex items-center gap-2.5 z-10">
                <div className="w-8 h-8 bg-white/10 backdrop-blur-xs border border-white/20 flex items-center justify-center text-white shrink-0">
                  <MessageSquareQuote className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-bold leading-tight text-white truncate">
                    Biện luận ca bệnh (CBD)
                  </h3>
                  <p className="text-[11px] text-indigo-200 truncate">Case-Based Discussion</p>
                </div>
              </div>
            </div>

            {/* Nội dung card */}
            <div className="p-4 space-y-3.5">
              <p className="text-xs text-slate-600 leading-relaxed min-h-[44px]">
                Vấn đáp trực tiếp với hội đồng/AI Assessor về lập luận chẩn đoán phân biệt, đọc cận lâm sàng chuyên sâu và kế hoạch điều trị ca bệnh nặng.
              </p>

              <div className="space-y-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400 shrink-0">Thời lượng:</span>
                  <span className="font-semibold text-slate-800 text-right">20 phút vấn đáp</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400 shrink-0">Phương pháp:</span>
                  <span className="font-semibold text-slate-800 text-right truncate">Chất vấn chuyên sâu</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400 shrink-0">Đo lường:</span>
                  <span className="font-semibold text-indigo-800 text-right truncate">Tư duy lập luận &amp; Điều trị</span>
                </div>
              </div>
            </div>
          </div>

          <div className="p-4 pt-0">
            <button
              type="button"
              className="w-full py-2 bg-slate-50 group-hover:bg-[#1E1B4B] text-slate-800 group-hover:text-white border border-slate-200 group-hover:border-[#1E1B4B] text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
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
            className="bg-white border border-slate-300 w-full max-w-5xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200"
          >
            <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 bg-white border border-slate-200 px-2 py-0.5">
                    {activeModal === "MCQ" && "Hình thức: Trắc nghiệm lý thuyết"}
                    {activeModal === "ADAPTIVE_MCQ" && "Hình thức: Luyện tập thích ứng 1-1"}
                    {activeModal === "MINI_CEX" && "Hình thức: Khám lâm sàng ảo Mini-CEX"}
                    {activeModal === "CBD" && "Hình thức: Thảo luận ca bệnh CBD"}
                  </span>
                </div>
                <h3 className="text-base sm:text-lg font-bold text-slate-900">
                  {activeModal === "MCQ" && "Danh sách Đề thi Trắc nghiệm Lý thuyết (MCQ)"}
                  {activeModal === "ADAPTIVE_MCQ" && "Thiết lập Bài kiểm tra Thích ứng"}
                  {activeModal === "MINI_CEX" && "Danh sách Ca bệnh Khám lâm sàng ảo (Mini-CEX)"}
                  {activeModal === "CBD" && "Danh sách Bệnh án Biện luận Ca bệnh (CBD)"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/80 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex-1 space-y-3 bg-slate-50/30">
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

              {activeModal === "ADAPTIVE_MCQ" && (
                <div className="space-y-6 p-2">
                  <div className="space-y-3">
                    <label className="text-xs font-bold text-slate-800 block">
                      1. Chọn các chủ đề kiến thức ôn luyện ({selectedTopics.length} đã chọn)
                    </label>
                    {loadingTopics ? (
                      <div className="py-8 flex items-center justify-center">
                        <Loader2 className="w-6 h-6 animate-spin text-slate-400" />
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto p-1 border border-slate-200 bg-white">
                        {topics.map((t) => {
                          const isChecked = selectedTopics.includes(t.code);
                          return (
                            <div
                              key={t.code}
                              onClick={() => handleToggleTopic(t.code)}
                              className={`p-2.5 border text-xs cursor-pointer flex items-center justify-between transition-colors ${
                                isChecked
                                  ? "border-cyan-600 bg-cyan-50 text-cyan-950 font-medium"
                                  : "border-slate-100 hover:bg-slate-50 text-slate-700"
                              }`}
                            >
                              <div className="min-w-0 pr-2">
                                <span className="font-mono text-[10px] text-slate-400 block">{t.code}</span>
                                <span className="line-clamp-1">{t.name}</span>
                              </div>
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => {}}
                                className="w-4 h-4 accent-cyan-700 cursor-pointer"
                              />
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="space-y-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-800">
                        2. Số lượng câu hỏi tối đa
                      </label>
                      <select
                        value={maxQuestions}
                        onChange={(e) => setMaxQuestions(Number(e.target.value))}
                        className="w-full text-xs p-2.5 border border-slate-300 bg-white focus:outline-hidden focus:border-cyan-600"
                      >
                        <option value={5}>5 câu hỏi</option>
                        <option value={10}>10 câu hỏi</option>
                        <option value={15}>15 câu hỏi</option>
                        <option value={20}>20 câu hỏi</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-800">
                        3. Độ khó khởi đầu
                      </label>
                      <select
                        value={initialDifficulty}
                        onChange={(e) => setInitialDifficulty(e.target.value as "EASY" | "MEDIUM" | "HARD")}
                        className="w-full text-xs p-2.5 border border-slate-300 bg-white focus:outline-hidden focus:border-cyan-600"
                      >
                        <option value="EASY">Dễ (EASY)</option>
                        <option value="MEDIUM">Trung bình (MEDIUM)</option>
                        <option value="HARD">Nâng cao (HARD)</option>
                      </select>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-200 flex justify-end">
                    <button
                      type="button"
                      disabled={startingAdaptive || selectedTopics.length === 0}
                      onClick={handleStartAdaptive}
                      className="px-6 py-2.5 bg-cyan-800 hover:bg-cyan-900 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-colors"
                    >
                      {startingAdaptive ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Đang khởi tạo phiên thích ứng...</span>
                        </>
                      ) : (
                        <span>Bắt đầu làm bài thích ứng</span>
                      )}
                    </button>
                  </div>
                </div>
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
                ) : errorConfigs ? (
                  <div className="py-12 text-center text-xs text-rose-600 bg-rose-50 border border-rose-200 p-4">
                    <p className="font-semibold">Không thể tải danh sách ca bệnh CBD</p>
                    <p className="text-slate-500 mt-1">{errorConfigs}</p>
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
                              CBD Basic Mode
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

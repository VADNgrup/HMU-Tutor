"use client";

import { useEffect, useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  fetchAdminTests,
  fetchAdminQuestions,
  createAdminTest,
  updateAdminTest,
} from "../services/admin.api";
import { AdminTestItem, AdminQuestionItem } from "../types/admin.types";
import { notifyAdminError, notifyAdminSuccess } from "../utils/admin-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/common/Spinner";
import {
  Search,
  Check,
  Plus,
  Trash2,
  AlertCircle,
  Eye,
  SlidersHorizontal,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface TestEditorPageProps {
  mode: "create" | "edit";
  testId?: string;
}

const SPECIALTY_OPTIONS = [
  { code: "ALL", name: "Tất cả chuyên ngành" },
  { code: "RESP", name: "Hô hấp" },
  { code: "CARD", name: "Tim mạch" },
  { code: "ORTHO", name: "Chấn thương chỉnh hình" },
];

const KNOWN_TOPICS: Record<string, string> = {
  "RESP-T0018": "Suy hô hấp tăng CO2 cấp ở người lớn",
  "RESP-T0017": "Chẩn đoán và xử trí suy hô hấp cấp",
  "RESP-T0031": "Bệnh phổi tắc nghẽn mạn tính (COPD)",
  "RESP-T0030": "Hen phế quản",
  "RESP-T0016": "Phân tích kết quả thăm dò chức năng hô hấp",
  "RESP-T0028": "Rối loạn thông khí",
  "RESP-T0027": "Sinh lý hô hấp",
  "NOI_TM": "Nội khoa - Tim mạch",
};

export function TestEditorPage({ mode, testId }: TestEditorPageProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [existingTests, setExistingTests] = useState<AdminTestItem[]>([]);
  const [allQuestions, setAllQuestions] = useState<AdminQuestionItem[]>([]);
  const [currentTest, setCurrentTest] = useState<AdminTestItem | null>(null);

  const [title, setTitle] = useState("");
  const [specialtyCode, setSpecialtyCode] = useState("RESP");
  const [topicCode, setTopicCode] = useState("");
  const [topicName, setTopicName] = useState("");
  const [durationMinutes, setDurationMinutes] = useState(15);
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<string[]>([]);

  const [questionSearch, setQuestionSearch] = useState("");
  const [filterType, setFilterType] = useState<"ALL" | "MCQ" | "SA">("ALL");
  const [previewQuestion, setPreviewQuestion] = useState<AdminQuestionItem | null>(null);

  const [creationMode, setCreationMode] = useState<"manual" | "ai">("manual");
  const [aiTargetCount, setAiTargetCount] = useState(10);
  const [aiOverlapWarning, setAiOverlapWarning] = useState<{
    overlapPercent: number;
    matchedTestTitle: string;
  } | null>(null);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    async function init() {
      try {
        setLoading(true);
        const [testsRes, questionsRes] = await Promise.all([
          fetchAdminTests(100, 0, true),
          fetchAdminQuestions(100, 0, "PUBLISHED"),
        ]);
        setExistingTests((testsRes.items || []).filter((t) => t.is_active !== false));
        setAllQuestions((questionsRes.items || []).filter((q) => q.status === "PUBLISHED"));

        if (mode === "edit" && testId) {
          const found = (testsRes.items || []).find((t) => t.id === testId);
          if (found) {
            setCurrentTest(found);
            setTitle(found.title);
            setTopicCode(found.topic_code);
            setTopicName(found.topic_name);
            setDurationMinutes(found.time_limit_seconds ? Math.round(found.time_limit_seconds / 60) : 15);
            setSelectedQuestionIds(found.questions.map((q) => q.question_id));
            if (found.topic_code.startsWith("RESP")) setSpecialtyCode("RESP");
            else if (found.topic_code.startsWith("CARD") || found.topic_code.includes("TM")) setSpecialtyCode("CARD");
            else if (found.topic_code.startsWith("ORTHO")) setSpecialtyCode("ORTHO");
          }
        }
      } finally {
        setLoading(false);
      }
    }
    init();
  }, [mode, testId]);

  const availableTopics = useMemo(() => {
    const topicMap = new Map<string, string>();
    existingTests.forEach((t) => {
      if (t.topic_code && t.topic_name) {
        topicMap.set(t.topic_code, t.topic_name);
      }
    });
    allQuestions.forEach((q) => {
      [...new Set(q.topic_competencies.map(key => key.topic_code))].forEach((tc) => {
        if (!topicMap.has(tc)) {
          topicMap.set(tc, KNOWN_TOPICS[tc] || tc);
        }
      });
    });

    const list: Array<{ code: string; name: string }> = [];
    topicMap.forEach((name, code) => {
      if (specialtyCode === "ALL") {
        list.push({ code, name });
      } else if (specialtyCode === "RESP" && code.startsWith("RESP")) {
        list.push({ code, name });
      } else if (specialtyCode === "CARD" && (code.startsWith("CARD") || code.includes("TM"))) {
        list.push({ code, name });
      } else if (specialtyCode === "ORTHO" && code.startsWith("ORTHO")) {
        list.push({ code, name });
      }
    });
    return list;
  }, [allQuestions, existingTests, specialtyCode]);

  const candidateQuestions = useMemo(() => {
    return allQuestions.filter((q) => {
      const matchSearch =
        !questionSearch.trim() ||
        q.content.stem.toLowerCase().includes(questionSearch.toLowerCase());
      const matchType = filterType === "ALL" || q.content.type === filterType;
      const matchTopic =
        !topicCode ||
        topicCode === "ALL_TOPICS" ||
        [...new Set(q.topic_competencies.map(key => key.topic_code))].length === 0 ||
        [...new Set(q.topic_competencies.map(key => key.topic_code))].includes(topicCode);
      return matchSearch && matchType && matchTopic;
    });
  }, [allQuestions, questionSearch, filterType, topicCode]);

  const selectedQuestions = useMemo(() => {
    const map = new Map(allQuestions.map((q) => [q.id, q]));
    return selectedQuestionIds
      .map((id) => map.get(id))
      .filter((q): q is AdminQuestionItem => Boolean(q));
  }, [allQuestions, selectedQuestionIds]);

  const handleToggleQuestion = (id: string) => {
    setSelectedQuestionIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleAiSuggest = () => {
    setAiOverlapWarning(null);
    let pool = candidateQuestions;
    if (pool.length === 0) pool = allQuestions;

    const shuffled = [...pool].sort(() => 0.5 - Math.random());
    const picked = shuffled.slice(0, Math.min(aiTargetCount, pool.length));
    const pickedIds = picked.map((q) => q.id);

    let maxOverlap = 0;
    let mostOverlapTest: AdminTestItem | null = null;

    existingTests.forEach((t) => {
      if (mode === "edit" && t.id === testId) return;
      const existingIds = new Set(t.questions.map((q) => q.question_id));
      const overlapCount = pickedIds.filter((id) => existingIds.has(id)).length;
      const overlapPercent = pickedIds.length > 0 ? (overlapCount / pickedIds.length) * 100 : 0;
      if (overlapPercent > maxOverlap) {
        maxOverlap = overlapPercent;
        mostOverlapTest = t;
      }
    });

    if (maxOverlap > 50 && mostOverlapTest) {
      setAiOverlapWarning({
        overlapPercent: Math.round(maxOverlap),
        matchedTestTitle: (mostOverlapTest as AdminTestItem).title,
      });
    }

    setSelectedQuestionIds(pickedIds);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    if (!title.trim()) {
      setFormError("Vui lòng nhập tên đề thi.");
      notifyAdminError("Vui lòng nhập tên đề thi.", "Thiếu thông tin bắt buộc");
      return;
    }
    if (selectedQuestionIds.length === 0) {
      setFormError("Vui lòng chọn ít nhất 1 câu hỏi vào đề thi.");
      notifyAdminError("Vui lòng chọn ít nhất 1 câu hỏi vào đề thi.", "Chưa có câu hỏi");
      return;
    }

    try {
      setSaving(true);
      const generatedCode =
        currentTest?.code ||
        `TEST-${specialtyCode}-${Date.now().toString(36).toUpperCase().slice(-5)}`;

      const payload = {
        code: generatedCode,
        title: title.trim(),
        topic_code: topicCode.trim() || `${specialtyCode}-GENERAL`,
        topic_name:
          topicName.trim() ||
          availableTopics.find((t) => t.code === topicCode)?.name ||
          "Chuyên đề tổng hợp",
        questions: selectedQuestionIds.map((qid) => ({
          question_id: qid,
          max_score: 1.0,
        })),
        time_limit_seconds: durationMinutes * 60,
        is_active: true,
      };

      if (mode === "edit" && currentTest) {
        await updateAdminTest(currentTest.id, {
          ...payload,
          expected_version: currentTest.version,
        });
      } else {
        await createAdminTest(payload);
      }

      notifyAdminSuccess(mode === "edit" ? "Cập nhật đề thi thành công" : "Tạo đề thi mới thành công");
      router.push("/quan-tri/de-thi");
    } catch (err: unknown) {
      notifyAdminError(err, "Không thể lưu đề thi");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="py-24 flex justify-center">
        <Spinner text="Đang tải dữ liệu đề thi và kho câu hỏi..." />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            {mode === "edit" ? "Chỉnh sửa Đề thi Lý thuyết" : "Soạn thảo Đề thi Lý thuyết Mới"}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Hệ thống khảo thí y khoa • Đọc trực tiếp câu hỏi và thiết lập cấu trúc đề
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => router.push("/quan-tri/de-thi")}
            className="h-10 px-4 rounded-none text-xs font-medium border-slate-200 cursor-pointer"
          >
            Hủy thao tác
          </Button>
          <Button
            onClick={handleSave}
            disabled={saving}
            className="h-10 px-6 rounded-none text-xs font-bold bg-[#0A3268] hover:bg-blue-800 text-white cursor-pointer shadow-none disabled:opacity-50"
          >
            {saving ? "Đang lưu..." : mode === "edit" ? "Cập nhật đề thi" : "Lưu & Xuất bản đề thi"}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-5 2xl:col-span-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-1 gap-5">
          <div className="bg-white border border-slate-200 p-5 space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
                Thông tin chung đề thi
              </h2>
            </div>

            {formError && (
              <div role="alert" className="p-3 bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
                {formError}
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="title" className="text-xs font-semibold text-slate-700">
                Tên đề thi <span className="text-rose-500">*</span>
              </Label>
              <Input
                id="title"
                required
                placeholder="Ví dụ: Thi cuối đợt: Hô hấp & Hồi sức cấp cứu..."
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="h-9 rounded-none border-slate-200 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">Chuyên ngành</Label>
                <Select
                  value={specialtyCode}
                  onValueChange={(val) => {
                    setSpecialtyCode(val || "RESP");
                    setTopicCode("");
                  }}
                >
                  <SelectTrigger className="h-9 rounded-none border-slate-200 text-xs">
                    <SelectValue placeholder="Chọn ngành" />
                  </SelectTrigger>
                  <SelectContent className="rounded-none">
                    <SelectItem value="RESP">Hô hấp</SelectItem>
                    <SelectItem value="CARD">Tim mạch</SelectItem>
                    <SelectItem value="ORTHO">Chấn thương chỉnh hình</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="duration" className="text-xs font-semibold text-slate-700">
                  Thời lượng (phút)
                </Label>
                <Input
                  id="duration"
                  type="number"
                  min="5"
                  max="180"
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(parseInt(e.target.value) || 15)}
                  className="h-9 rounded-none border-slate-200 text-xs font-mono text-center"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold text-slate-700">Chuyên đề bài học</Label>
                <span className="text-[11px] text-slate-400">Lọc câu hỏi theo bài</span>
              </div>
              <Select
                value={topicCode || "ALL_TOPICS"}
                onValueChange={(val) => {
                  const selectedVal = val || "";
                  if (!selectedVal || selectedVal === "ALL_TOPICS") {
                    setTopicCode("");
                    setTopicName("Tổng hợp chuyên ngành");
                  } else {
                    setTopicCode(selectedVal);
                    const found = availableTopics.find((t) => t.code === selectedVal);
                    if (found) setTopicName(found.name);
                  }
                }}
              >
                <SelectTrigger className="h-9 rounded-none border-slate-200 text-xs">
                  <SelectValue placeholder="Tất cả bài học trong chuyên ngành" />
                </SelectTrigger>
                <SelectContent className="rounded-none max-h-56">
                  <SelectItem value="ALL_TOPICS">Tất cả bài học trong chuyên ngành (Đề tổng hợp)</SelectItem>
                  {availableTopics.map((top) => (
                    <SelectItem key={top.code} value={top.code}>
                      {top.name} ({top.code})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="bg-white border border-slate-200 p-5 space-y-4">
            <div className="border-b border-slate-100 pb-3 flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wide shrink-0">
                Chế độ chọn câu hỏi
              </h2>
              <span className="text-xs font-mono font-medium text-slate-500 shrink-0">
                Đã chọn: <strong className="text-slate-900">{selectedQuestionIds.length}</strong> câu
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setCreationMode("manual")}
                className={`py-2 px-3 text-xs font-medium border text-center transition-colors cursor-pointer ${
                  creationMode === "manual"
                    ? "border-[#0A3268] bg-blue-50 text-[#0A3268] font-semibold"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                Chọn thủ công
              </button>
              <button
                type="button"
                onClick={() => setCreationMode("ai")}
                className={`py-2 px-3 text-xs font-medium border text-center transition-colors cursor-pointer ${
                  creationMode === "ai"
                    ? "border-blue-700 bg-blue-50 text-blue-800 font-semibold"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                Chọn ngẫu nhiên đề
              </button>
            </div>

            {creationMode === "ai" && (
              <div className="p-3.5 bg-slate-50 border border-slate-200 space-y-3">
                <div className="space-y-1">
                  <Label className="text-xs font-medium text-slate-700">
                    Số lượng câu muốn tạo tự động:
                  </Label>
                  <Input
                    type="number"
                    min="5"
                    max="50"
                    value={aiTargetCount}
                    onChange={(e) => setAiTargetCount(parseInt(e.target.value) || 10)}
                    className="h-8 rounded-none border-slate-200 text-xs font-mono bg-white text-center"
                  />
                </div>

                <Button
                  type="button"
                  onClick={handleAiSuggest}
                  className="w-full h-8 text-xs font-bold rounded-none bg-[#0A3268] hover:bg-blue-800 text-white cursor-pointer"
                >
                  Sinh danh sách câu hỏi
                </Button>

                {aiOverlapWarning && (
                  <div className="p-3 bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1.5">
                    <div className="flex items-center gap-1.5 font-bold text-amber-800">
                      <AlertCircle className="h-4 w-4 shrink-0 text-amber-700" />
                      <span>Cảnh báo trùng lặp &gt; 50%</span>
                    </div>
                    <p className="leading-relaxed">
                      Danh sách gợi ý trùng <strong>{aiOverlapWarning.overlapPercent}%</strong> so với đề thi gốc:
                      <em className="block font-semibold mt-0.5">&quot;{aiOverlapWarning.matchedTestTitle}&quot;</em>
                    </p>
                    <p className="text-[11px] text-amber-800">
                      Bạn có thể bấm sinh lại hoặc điều chỉnh bớt các câu bị lặp.
                    </p>
                  </div>
                )}
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Các câu đã chọn vào đề
                </h3>
                <span className="text-xs font-mono font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5">
                  {selectedQuestions.length} câu
                </span>
              </div>
              {selectedQuestions.length === 0 ? (
                <div className="p-6 border border-dashed border-slate-200 text-center text-xs text-slate-400">
                  Chưa có câu hỏi nào được chọn vào đề thi
                </div>
              ) : (
                <div className="space-y-2 max-h-[480px] overflow-y-auto pr-1">
                  {selectedQuestions.map((q, idx) => (
                    <div
                      key={q.id}
                      className="p-3 border border-slate-200 bg-slate-50/60 hover:bg-white hover:border-slate-300 transition-colors space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-slate-700 bg-white border border-slate-300 px-2 py-0.5">
                            #{idx + 1}
                          </span>
                          <span
                            className={`text-[10px] font-semibold uppercase px-1.5 py-0.5 border ${
                              q.content.type === "MCQ"
                                ? "bg-blue-50 text-blue-700 border-blue-200"
                                : "bg-purple-50 text-purple-700 border-purple-200"
                            }`}
                          >
                            {q.content.type === "MCQ" ? "Trắc nghiệm" : "Tự luận"}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleToggleQuestion(q.id)}
                          className="h-6 w-6 flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-none cursor-pointer transition-colors"
                          title="Bỏ câu này khỏi đề thi"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <p className="text-xs sm:text-sm font-medium text-slate-900 leading-relaxed line-clamp-2">
                        {q.content.stem}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="xl:col-span-7 2xl:col-span-8 bg-white border border-slate-200">
          <div className="p-4 border-b border-slate-200 bg-slate-50/50 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
                  Kho câu hỏi khảo thí
                </h2>
                <p className="text-xs text-slate-500">
                  Đọc toàn bộ nội dung và lựa chọn trực tiếp vào đề thi
                </p>
              </div>
              <span className="text-xs font-mono text-slate-500">
                Tìm thấy {candidateQuestions.length} câu hỏi
              </span>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-2">
              <div className="relative flex-1 w-full">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <Input
                  placeholder="Tìm kiếm nội dung câu hỏi..."
                  value={questionSearch}
                  onChange={(e) => setQuestionSearch(e.target.value)}
                  className="pl-9 h-8 rounded-none border-slate-200 text-xs bg-white"
                />
              </div>

              <div className="flex items-center gap-1.5 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setFilterType("ALL")}
                  className={`h-8 px-2.5 text-xs border rounded-none cursor-pointer ${
                    filterType === "ALL"
                      ? "bg-[#0A3268] text-white border-[#0A3268]"
                      : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  Tất cả
                </button>
                <button
                  type="button"
                  onClick={() => setFilterType("MCQ")}
                  className={`h-8 px-2.5 text-xs border rounded-none cursor-pointer ${
                    filterType === "MCQ"
                      ? "bg-[#0A3268] text-white border-[#0A3268]"
                      : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  Trắc nghiệm
                </button>
                <button
                  type="button"
                  onClick={() => setFilterType("SA")}
                  className={`h-8 px-2.5 text-xs border rounded-none cursor-pointer ${
                    filterType === "SA"
                      ? "bg-[#0A3268] text-white border-[#0A3268]"
                      : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  Tự luận
                </button>
              </div>
            </div>
          </div>

          <div className="divide-y divide-slate-100 max-h-[750px] overflow-y-auto">
            {candidateQuestions.length === 0 ? (
              <div className="p-12 text-center text-xs text-slate-400">
                Không tìm thấy câu hỏi nào phù hợp với bộ lọc hiện tại.
              </div>
            ) : (
              candidateQuestions.map((q) => {
                const isSelected = selectedQuestionIds.includes(q.id);
                const isMcq = q.content.type === "MCQ";
                const opts = q.content.mcq_content?.options || q.content.options || [];
                const correctKey = q.content.mcq_content?.correct_key || q.content.correct_key;

                return (
                  <div
                    key={q.id}
                    className={`p-4 transition-colors ${
                      isSelected ? "bg-blue-50/40" : "hover:bg-slate-50/60"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        <span
                          className={`text-xs font-normal py-0.5 px-2 border rounded-none bg-white ${
                            isMcq
                              ? "text-blue-700 border-blue-300"
                              : "text-purple-700 border-purple-300"
                          }`}
                        >
                          {isMcq ? "Trắc nghiệm" : "Tự luận"}
                        </span>
                        {[...new Set(q.topic_competencies.map(key => key.topic_code))].map((tc) => (
                          <span
                            key={tc}
                            className="text-[11px] font-mono text-slate-500 bg-slate-100 px-1.5 py-0.5 border border-slate-200"
                          >
                            {tc}
                          </span>
                        ))}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setPreviewQuestion(q)}
                          className="h-7 px-2 text-xs text-slate-500 hover:text-slate-900 border border-slate-200 rounded-none cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5 mr-1" />
                          <span>Chi tiết</span>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => handleToggleQuestion(q.id)}
                          className={`h-7 px-3 text-xs font-medium rounded-none cursor-pointer ${
                            isSelected
                              ? "bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100"
                              : "bg-[#0A3268] text-white hover:bg-blue-800"
                          }`}
                        >
                          {isSelected ? (
                            <>
                              <Check className="h-3.5 w-3.5 mr-1" />
                              <span>Đã thêm</span>
                            </>
                          ) : (
                            <>
                              <Plus className="h-3.5 w-3.5 mr-1" />
                              <span>Chọn vào đề</span>
                            </>
                          )}
                        </Button>
                      </div>
                    </div>

                    <div className="mt-2.5">
                      <p className="text-sm font-normal text-slate-800 leading-relaxed break-words whitespace-normal">
                        {q.content.stem}
                      </p>

                      {isMcq && opts.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 mt-2.5">
                          {opts.map((opt) => {
                            const isCorrect = opt.key === correctKey;
                            return (
                              <div
                                key={opt.key}
                                className={`text-xs px-2.5 py-1.5 border break-words leading-relaxed ${
                                  isCorrect
                                    ? "border-emerald-300 bg-emerald-50 text-emerald-900 font-medium"
                                    : "border-slate-200 bg-white text-slate-600 font-normal"
                                }`}
                              >
                                <span className="font-semibold mr-1">{opt.key}.</span>
                                <span>{opt.text}</span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      <Dialog
        open={!!previewQuestion}
        onOpenChange={(open) => {
          if (!open) setPreviewQuestion(null);
        }}
      >
        <DialogContent className="sm:max-w-4xl lg:max-w-5xl xl:max-w-6xl w-[96vw] rounded-none p-6 sm:p-8 bg-white border border-slate-200 shadow-2xl max-h-[90vh] overflow-y-auto">
          {previewQuestion && (
            <div className="space-y-4">
              <DialogHeader className="text-left pb-2 border-b border-slate-100">
                <DialogTitle className="text-base font-bold text-slate-900">
                  Xem chi tiết câu hỏi
                </DialogTitle>
              </DialogHeader>

              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-slate-500 uppercase">Câu hỏi</span>
                <p className="text-sm text-slate-900 p-3 bg-slate-50 border border-slate-200 leading-relaxed whitespace-pre-wrap">
                  {previewQuestion.content.stem}
                </p>
              </div>

              {previewQuestion.content.type === "MCQ" && (
                <div className="space-y-2">
                  <span className="text-xs font-semibold text-slate-500 uppercase">Các phương án</span>
                  {(previewQuestion.content.mcq_content?.options || previewQuestion.content.options || []).map((o) => {
                    const isCorrect = o.key === (previewQuestion.content.mcq_content?.correct_key || previewQuestion.content.correct_key);
                    return (
                      <div
                        key={o.key}
                        className={`p-2.5 border text-xs leading-relaxed ${
                          isCorrect
                            ? "border-emerald-300 bg-emerald-50 text-emerald-900 font-medium"
                            : "border-slate-200 bg-white text-slate-700"
                        }`}
                      >
                        <span className="font-bold mr-1.5">{o.key}.</span>
                        <span>{o.text}</span>
                      </div>
                    );
                  })}
                </div>
              )}

              {previewQuestion.content.type === "SA" && (
                <div className="space-y-3">
                  {(previewQuestion.content.sa_content?.reference_answer || previewQuestion.content.reference_answer) && (
                    <div className="space-y-1">
                      <span className="text-xs font-semibold text-slate-500 uppercase">Đáp án mẫu</span>
                      <p className="text-xs text-slate-800 p-3 bg-slate-50 border border-slate-200 leading-relaxed whitespace-pre-wrap">
                        {previewQuestion.content.sa_content?.reference_answer || previewQuestion.content.reference_answer}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

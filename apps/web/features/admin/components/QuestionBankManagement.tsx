"use client";

import { useEffect, useState, useMemo } from "react";
import { fetchAdminQuestions, createAdminQuestion, updateAdminQuestion, deleteAdminQuestion, updateAdminQuestionStatus, copyAdminQuestionVersion, fetchCompetencyFrameworks, fetchTrainingTree, fetchAdminSpecialties, fetchAdminKnowledgeTopics } from "../services/admin.api";
import { AdminQuestionItem, QuestionCompetencyRef, QuestionIRT, CompetencyFrameworkSummary, TrainingTreeNode } from "../types/admin.types";
import { formatAdminError, notifyAdminError, notifyAdminSuccess } from "../utils/admin-error";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/common/Spinner";
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
  TooltipProvider,
} from "@/components/ui/tooltip";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { toast } from "sonner";
import { Plus, Trash2, Edit2, Search, FileQuestion, Eye, Copy, X, CheckCircle2, Archive } from "lucide-react";

export function QuestionBankManagement() {
  const [questions, setQuestions] = useState<AdminQuestionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [viewingQuestion, setViewingQuestion] = useState<AdminQuestionItem | null>(null);
  const [editingQuestion, setEditingQuestion] = useState<AdminQuestionItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminQuestionItem | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [specialtyFilter, setSpecialtyFilter] = useState<string>("ALL");
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  const [frameworks, setFrameworks] = useState<CompetencyFrameworkSummary[]>([]);
  const [specialties, setSpecialties] = useState<Array<{ code: string; name: string }>>([]);
  const [topics, setTopics] = useState<Array<{ id?: string; code: string; name: string; specialty_code: string }>>([]);
  const [topicSearch, setTopicSearch] = useState("");
  const [topicSpecialtyFilter, setTopicSpecialtyFilter] = useState("ALL");
  const [specialtyError, setSpecialtyError] = useState("");
  const [frameworkTrees, setFrameworkTrees] = useState<TrainingTreeNode[]>([]);
  const [formError, setFormError] = useState("");
  const [metadataError, setMetadataError] = useState("");
  const [formTopicCodes, setFormTopicCodes] = useState("");
  const [formCompetencyRefs, setFormCompetencyRefs] = useState<QuestionCompetencyRef[]>([]);
  const [formIRT, setFormIRT] = useState<QuestionIRT>({ model: "2pl", a: 1, b: 0, eta: 0, tau: [], score_values: [] });
  const [formTau, setFormTau] = useState("");
  const [formScoreValues, setFormScoreValues] = useState("");

  const competencyOptions = frameworkTrees.flatMap((tree) =>
    (tree.children || []).flatMap((domain) =>
      (domain.children || []).map((competency) => ({
        ref: { framework_id: tree.document_id, framework_version: tree.version || 1, competency_code: competency.code },
        name: `${tree.name} (v${tree.version}) / ${competency.name}`,
      }))
    )
  );
  const sameRef = (a: QuestionCompetencyRef, b: QuestionCompetencyRef) =>
    a.framework_id === b.framework_id && a.framework_version === b.framework_version && a.competency_code === b.competency_code;
  const competencyName = (ref: QuestionCompetencyRef) =>
    competencyOptions.find((option) => sameRef(option.ref, ref))?.name ||
    `${frameworks.find((framework) => framework.id === ref.framework_id && framework.version === ref.framework_version)?.name || ref.framework_id} (v${ref.framework_version}) / ${ref.competency_code}`;

  const [formCode, setFormCode] = useState("");
  const [formType, setFormType] = useState<"MCQ" | "SA">("MCQ");
  const [formStem, setFormStem] = useState("");
  const [formCorrectKey, setFormCorrectKey] = useState("A");
  const [formOptA, setFormOptA] = useState("");
  const [formOptB, setFormOptB] = useState("");
  const [formOptC, setFormOptC] = useState("");
  const [formOptD, setFormOptD] = useState("");

  const [formReferenceAnswer, setFormReferenceAnswer] = useState("");
  const [formAnswerPoints, setFormAnswerPoints] = useState<
    Array<{ description: string; accepted_answer: string; weight: number }>
  >([
    { description: "", accepted_answer: "", weight: 1.0 },
  ]);

  const selectedTopicCodes = useMemo(() => {
    return formTopicCodes
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }, [formTopicCodes]);

  const filteredTopics = useMemo(() => {
    return topics.filter((t) => {
      if (topicSpecialtyFilter !== "ALL" && t.specialty_code !== topicSpecialtyFilter) {
        return false;
      }
      if (topicSearch.trim()) {
        const q = topicSearch.toLowerCase().trim();
        return (
          t.name.toLowerCase().includes(q) ||
          t.code.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [topics, topicSpecialtyFilter, topicSearch]);

  const toggleTopic = (code: string) => {
    const isSelected = selectedTopicCodes.includes(code);
    if (isSelected) {
      setFormTopicCodes(selectedTopicCodes.filter((c) => c !== code).join(", "));
    } else {
      setFormTopicCodes([...selectedTopicCodes, code].join(", "));
    }
  };

  const loadData = async () => {
    try {
      setLoading(true);
      const res = await fetchAdminQuestions(100);
      setQuestions(res.items || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    const loadSpecialties = async () => {
      try {
        const loadTopics = async () => {
          const items: Array<{ id?: string; code: string; name: string; specialty_code: string }> = [];
          let offset = 0;
          while (true) {
            const res = await fetchAdminKnowledgeTopics(100, offset);
            items.push(...res.items);
            offset += res.items.length;
            if (!res.items.length || offset >= res.total) break;
          }
          return items;
        };
        const [specialtyItems, topicItems] = await Promise.all([fetchAdminSpecialties(), loadTopics()]);
        setSpecialties(specialtyItems);
        setTopics(topicItems);
      } catch {
        setSpecialtyError("Không tải được tên chuyên ngành. Vui lòng tải lại trang.");
      }
    };
    loadSpecialties();
  }, []);

  useEffect(() => {
    const loadMetadata = async () => {
      try {
        const items: CompetencyFrameworkSummary[] = [];
        let offset = 0;
        while (true) {
          const res = await fetchCompetencyFrameworks(100, offset);
          items.push(...res.items);
          offset += res.items.length;
          if (!res.items.length || offset >= res.total) break;
        }
        setFrameworks(items);
        const results = await Promise.allSettled(items.map((item) => fetchTrainingTree(item.id)));
        setFrameworkTrees(results.flatMap((result) => result.status === "fulfilled" ? [result.value] : []));
        if (results.some((result) => result.status === "rejected")) setMetadataError("Không tải được đầy đủ danh sách năng lực. Vui lòng tải lại trang.");
      } catch {
        setMetadataError("Không tải được khung năng lực. Vui lòng tải lại trang.");
      }
    };
    loadMetadata();
  }, []);

  const generateAutoCode = (type: "MCQ" | "SA" = "MCQ") => {
    const timestamp = Date.now().toString(36).toUpperCase().slice(-5);
    const random = Math.floor(100 + Math.random() * 900);
    return `${type}-Q${timestamp}${random}`;
  };

  const resetForm = () => {
    setFormError("");
    setFormTopicCodes("");
    setTopicSearch("");
    setTopicSpecialtyFilter("ALL");
    setFormCompetencyRefs([]);
    setFormIRT({ model: "2pl", a: 1, b: 0, eta: 0, tau: [], score_values: [] });
    setFormTau("");
    setFormScoreValues("");
    setEditingQuestion(null);
    setFormCode(generateAutoCode("MCQ"));
    setFormType("MCQ");
    setFormStem("");
    setFormOptA("");
    setFormOptB("");
    setFormOptC("");
    setFormOptD("");
    setFormCorrectKey("A");
    setFormReferenceAnswer("");
    setFormAnswerPoints([]);
  };

  const handleOpenEdit = (q: AdminQuestionItem) => {
    if (q.status !== "DRAFT") { void handleCopyQuestion(q); return; }
    setFormError("");
    setTopicSearch("");
    setTopicSpecialtyFilter("ALL");
    setFormTopicCodes((q.topic_codes || []).join(", "));
    setFormCompetencyRefs(q.competency_refs || []);
    setFormIRT(q.irt || { model: q.content.type === "MCQ" ? "2pl" : "gpcm", a: 1, b: 0, eta: 0, tau: [], score_values: [] });
    setFormTau((q.irt?.tau || []).join(", "));
    setFormScoreValues((q.irt?.score_values || []).join(", "));
    setEditingQuestion(q);
    setFormCode(q.code);
    setFormType(q.content.type);
    setFormStem(q.content.stem);
    if (q.content.type === "MCQ") {
      const opts = q.content.mcq_content?.options || q.content.options || [];
      const correctKey = q.content.mcq_content?.correct_key || q.content.correct_key || "A";
      setFormOptA(opts.find((o) => o.key === "A")?.text || "");
      setFormOptB(opts.find((o) => o.key === "B")?.text || "");
      setFormOptC(opts.find((o) => o.key === "C")?.text || "");
      setFormOptD(opts.find((o) => o.key === "D")?.text || "");
      setFormCorrectKey(correctKey);
      setFormReferenceAnswer("");
      setFormAnswerPoints([]);
    } else {
      setFormOptA("");
      setFormOptB("");
      setFormOptC("");
      setFormOptD("");
      setFormCorrectKey("A");
      const refAnswer = q.content.sa_content?.reference_answer || q.content.reference_answer || "";
      const pts = q.content.sa_content?.answer_points || q.content.answer_points || [];
      setFormReferenceAnswer(refAnswer);
      if (pts && pts.length > 0) {
        setFormAnswerPoints(
          pts.map((p) => ({
            description: p.description || "",
            accepted_answer: Array.isArray(p.accepted_answer) ? p.accepted_answer.join(", ") : String(p.accepted_answer || ""),
            weight: p.weight || 1.0,
          }))
        );
      } else {
        setFormAnswerPoints([]);
      }
    }
    setShowAddModal(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formCode.trim() || !formStem.trim()) {
      const msg = "Vui lòng nhập nội dung câu hỏi.";
      setFormError(msg);
      toast.error("Thiếu thông tin câu hỏi", { description: msg });
      return;
    }
    const topicCodes = [...new Set(formTopicCodes.split(",").map((code) => code.trim()).filter(Boolean))];
    if (!topicCodes.length || !formCompetencyRefs.length) {
      const msg = "Vui lòng gắn ít nhất một chuyên đề bài học và chọn khung năng lực áp dụng.";
      setFormError(msg);
      toast.error("Chưa gắn chuyên đề hoặc năng lực", { description: msg, duration: 6000 });
      return;
    }
    if (formType === "MCQ" && [formOptA, formOptB, formOptC, formOptD].some((value) => !value.trim())) {
      const msg = "Vui lòng nhập đầy đủ bốn phương án trả lời A, B, C, D.";
      setFormError(msg);
      toast.error("Thiếu phương án trả lời", { description: msg });
      return;
    }
    const irt = {
      ...formIRT,
      tau: formTau.trim() ? formTau.split(",").map((value) => value.trim() ? Number(value.trim()) : NaN) : [],
      score_values: formScoreValues.trim() ? formScoreValues.split(",").map((value) => value.trim() ? Number(value.trim()) : NaN) : [],
    };
    if (irt.model !== (formType === "MCQ" ? "2pl" : "gpcm") ||
      ![irt.a, irt.b, irt.eta, ...irt.tau, ...irt.score_values].every(Number.isFinite) || irt.a <= 0 ||
      (irt.model === "gpcm" && (irt.score_values.join(",") !== "1,2,3,4" || irt.tau.length !== irt.score_values.length - 1 ||
        !irt.score_values.every((value, index, values) => Number.isInteger(value) && (index === 0 || value > values[index - 1])) ||
        Math.abs(irt.tau.reduce((sum, value) => sum + value, 0)) > 1e-6))) {
      const msg = "MCQ dùng 2PL, SA dùng GPCM; a phải > 0. GPCM cần mức điểm 1, 2, 3, 4 và ba giá trị tau có tổng bằng 0.";
      setFormError(msg);
      toast.error("Sai tham số IRT", { description: msg, duration: 6000 });
      return;
    }
    setFormError("");
    setCreating(true);

    try {
      const options =
        formType === "MCQ"
          ? [
              { key: "A", text: formOptA },
              { key: "B", text: formOptB },
              { key: "C", text: formOptC },
              { key: "D", text: formOptD },
            ]
          : undefined;

      const answerPointsPayload =
        formType === "SA"
          ? formAnswerPoints
              .filter((p) => p.description.trim())
              .map((p) => ({
                description: p.description.trim(),
                accepted_answer: p.accepted_answer
                  .split(",")
                  .map((s) => s.trim())
                  .filter(Boolean),
                weight: Number(p.weight) || 1.0,
              }))
          : undefined;

      if (editingQuestion) {
        const updated = await updateAdminQuestion(editingQuestion.id, {
          difficulty: editingQuestion.difficulty,
          topic_codes: topicCodes,
          competency_refs: formCompetencyRefs,
          irt,
          code: formCode.trim(),
          expected_version: editingQuestion.version,
          content: {
            type: formType,
            stem: formStem.trim(),
            options,
            correct_key: formType === "MCQ" ? formCorrectKey : undefined,
            reference_answer: formType === "SA" ? formReferenceAnswer.trim() || undefined : undefined,
            answer_points: answerPointsPayload,
          },
        });
        setQuestions((prev) =>
          prev.map((q) => (q.id === editingQuestion.id ? updated : q))
        );
      } else {
        const created = await createAdminQuestion({
          topic_codes: topicCodes,
          competency_refs: formCompetencyRefs,
          irt,
          code: formCode.trim(),
          content: {
            type: formType,
            stem: formStem.trim(),
            options,
            correct_key: formType === "MCQ" ? formCorrectKey : undefined,
            reference_answer: formType === "SA" ? formReferenceAnswer.trim() || undefined : undefined,
            answer_points: answerPointsPayload,
          },
        });
        setQuestions((prev) => [created, ...prev]);
      }

      setShowAddModal(false);
      resetForm();
      notifyAdminSuccess(editingQuestion ? "Cập nhật câu hỏi thành công" : "Tạo câu hỏi mới thành công");
    } catch (err: unknown) {
      const formatted = formatAdminError(err, "Không lưu được câu hỏi");
      setFormError(`${formatted.title}: ${formatted.description}`);
      notifyAdminError(err, "Không lưu được câu hỏi");
    } finally {
      setCreating(false);
    }
  };

  const handleCopyQuestion = async (q: AdminQuestionItem) => {
    try {
      const baseCode = q.code.replace(/_V\d+$/i, "");
      let nextVersion = 2;
      const existingVersions = questions
        .map((item) => {
          const match = item.code.match(new RegExp(`^${baseCode}_V(\\d+)$`, "i"));
          return match ? parseInt(match[1], 10) : 0;
        })
        .filter((num) => num > 0);
      if (existingVersions.length > 0) {
        nextVersion = Math.max(...existingVersions) + 1;
      }
      const newCode = `${baseCode}_V${nextVersion}`;
      const copied = await copyAdminQuestionVersion(q.id, newCode);
      setQuestions((prev) => [copied, ...prev]);
      handleOpenEdit(copied);
      notifyAdminSuccess("Nhân bản câu hỏi thành công", `Đã tạo bản sao DRAFT với mã ${copied.code || newCode}`);
    } catch (err: unknown) {
      notifyAdminError(err, "Không thể nhân bản câu hỏi");
    }
  };

  const handleStatusChange = async (q: AdminQuestionItem, status: "PUBLISHED" | "ARCHIVED") => {
    setActionLoading(true);
    try {
      const updated = await updateAdminQuestionStatus(q.id, status);
      setQuestions(prev => prev.map(item => item.id === q.id ? updated : item));
      notifyAdminSuccess(status === "PUBLISHED" ? "Đã ban hành câu hỏi" : "Đã lưu trữ câu hỏi");
    } catch (err) { notifyAdminError(err, "Không thể cập nhật trạng thái câu hỏi"); }
    finally { setActionLoading(false); }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteAdminQuestion(deleteTarget.id, deleteTarget.version || 1);
      setQuestions((prev) => prev.filter((q) => q.id !== deleteTarget.id));
      notifyAdminSuccess("Đã xóa câu hỏi thành công");
      setDeleteTarget(null);
    } catch (err: unknown) {
      notifyAdminError(err, "Không thể xóa câu hỏi");
    }
  };

  const filteredQuestions = questions.filter((q) => {
    const matchSearch =
      q.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
      q.content.stem.toLowerCase().includes(searchQuery.toLowerCase());
    const matchType = typeFilter === "ALL" || q.content.type === typeFilter;
    const matchStatus = statusFilter === "ALL" || q.status === statusFilter;
    const matchSpecialty = specialtyFilter === "ALL" || (q.topic_codes || []).some((code) => {
      const topic = topics.find((item) => item.code === code);
      return topic?.specialty_code === specialtyFilter;
    });
    return matchSearch && matchType && matchStatus && matchSpecialty;
  });

  const totalPages = Math.ceil(filteredQuestions.length / pageSize) || 1;
  const paginatedQuestions = filteredQuestions.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Ngân hàng Câu hỏi Khảo thí & Tình huống
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Quản trị ngân hàng câu hỏi trắc nghiệm (MCQ) và tự luận ngắn (SA) tích hợp chuẩn đo lường IRT
          </p>
        </div>

        <Button
          onClick={() => {
            resetForm();
            setShowAddModal(true);
          }}
          className="bg-[#0A3268] hover:bg-blue-800 text-white rounded-none h-11 px-5 font-bold text-sm shadow-sm gap-2 shrink-0 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>Thêm câu hỏi mới</span>
        </Button>
      </div>

      {specialtyError && <p role="alert" className="text-sm text-red-600">{specialtyError}</p>}
      <div className="bg-white border border-slate-200 shadow-xs">
        <div className="p-3.5 border-b border-slate-200 bg-slate-50/60">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
            <div className="relative sm:col-span-5">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Tìm kiếm mã câu hỏi, từ khóa nội dung..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                className="pl-10 h-9 rounded-none text-xs sm:text-sm border-slate-200 bg-white focus-visible:ring-blue-600"
              />
            </div>

            <div className="sm:col-span-7 flex flex-wrap items-center gap-2.5 justify-end">
              <Select
                value={specialtyFilter}
                onValueChange={(val) => {
                  setSpecialtyFilter(val || "ALL");
                  setCurrentPage(1);
                }}
              >
                <SelectTrigger className="h-9 rounded-none border-slate-200 bg-white text-xs sm:text-sm font-medium w-full sm:w-44">
                  <SelectValue placeholder="Chuyên ngành" />
                </SelectTrigger>
                <SelectContent className="rounded-none">
                  <SelectItem value="ALL">Tất cả chuyên ngành</SelectItem>
                  {specialties.map((s) => (
                    <SelectItem key={s.code} value={s.code}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={typeFilter}
                onValueChange={(val) => {
                  setTypeFilter(val || "ALL");
                  setCurrentPage(1);
                }}
              >
                <SelectTrigger className="h-9 rounded-none border-slate-200 bg-white text-xs sm:text-sm font-medium w-full sm:w-40">
                  <SelectValue placeholder="Loại câu hỏi" />
                </SelectTrigger>
                <SelectContent className="rounded-none">
                  <SelectItem value="ALL">Tất cả định dạng</SelectItem>
                  <SelectItem value="MCQ">Trắc nghiệm (MCQ)</SelectItem>
                  <SelectItem value="SA">Tự luận ngắn (SA)</SelectItem>
                </SelectContent>
              </Select>

              <Select
                value={statusFilter}
                onValueChange={(val) => {
                  setStatusFilter(val || "ALL");
                  setCurrentPage(1);
                }}
              >
                <SelectTrigger className="h-9 rounded-none border-slate-200 bg-white text-xs sm:text-sm font-medium w-full sm:w-36">
                  <SelectValue placeholder="Trạng thái" />
                </SelectTrigger>
                <SelectContent className="rounded-none">
                  <SelectItem value="ALL">Tất cả trạng thái</SelectItem>
                  <SelectItem value="PUBLISHED">Đã xuất bản</SelectItem>
                  <SelectItem value="DRAFT">Bản nháp</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="py-20 flex justify-center">
            <Spinner text="Đang tải danh sách câu hỏi khảo thí..." />
          </div>
        ) : filteredQuestions.length === 0 ? (
          <div className="p-16 text-center">
            <FileQuestion className="h-12 w-12 text-slate-300 mx-auto mb-3" />
            <h3 className="text-base font-bold text-slate-800">Không tìm thấy câu hỏi</h3>
            <p className="text-sm text-slate-500 mt-1">
              Không có câu hỏi nào khớp với từ khóa tìm kiếm hoặc bộ lọc hiện tại.
            </p>
          </div>
        ) : (
          <TooltipProvider delay={100}>
            <div className="w-full overflow-hidden">
              <Table className="w-full table-fixed">
                <colgroup>
                  <col className="w-12" />
                  <col className="w-[62%]" />
                  <col className="w-[16%]" />
                  <col className="w-[12%]" />
                  <col className="w-32" />
                </colgroup>
                <TableHeader className="bg-slate-50 border-b border-slate-200">
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="w-12 text-center text-xs font-bold text-slate-700 uppercase tracking-wider py-3 px-1">
                      STT
                    </TableHead>
                    <TableHead className="text-left text-xs font-bold text-slate-700 uppercase tracking-wider py-3 px-3">
                      Nội dung câu hỏi
                    </TableHead>
                    <TableHead className="text-left text-xs font-bold text-slate-700 uppercase tracking-wider py-3 px-2">
                      Chuyên ngành
                    </TableHead>
                    <TableHead className="text-center text-xs font-bold text-slate-700 uppercase tracking-wider py-3 px-2">
                      Định dạng
                    </TableHead>
                    <TableHead className="w-32 text-center text-xs font-bold text-slate-700 uppercase tracking-wider py-3 px-2">
                      Thao tác
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-slate-100">
                  {paginatedQuestions.map((q, idx) => {
                    const isMcq = q.content.type === "MCQ";
                    const itemIndex = (currentPage - 1) * pageSize + idx + 1;
                    const specName = [...new Set((q.topic_codes || []).flatMap((code) => {
                      const topic = topics.find((item) => item.code === code);
                      const specialty = specialties.find((item) => item.code === topic?.specialty_code);
                      return specialty ? [specialty.name] : [];
                    }))].join(", ");

                    return (
                      <TableRow key={q.id} className="hover:bg-slate-50/80 transition-colors">
                        <TableCell className="w-12 text-center align-top py-3.5 px-1 text-xs font-semibold text-slate-500 font-mono">
                          {itemIndex}
                        </TableCell>
                        <TableCell className="align-top py-3.5 px-3 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-xs text-slate-800 font-mono">
                              {q.code}
                            </span>
                            {q.status && (
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                                  q.status === "PUBLISHED"
                                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                    : q.status === "DRAFT"
                                    ? "bg-amber-50 text-amber-700 border-amber-200"
                                    : "bg-slate-100 text-slate-600 border-slate-200"
                                }`}
                              >
                                {q.status === "PUBLISHED" ? "Đã xuất bản" : q.status === "DRAFT" ? "Bản nháp" : "Lưu trữ"}
                              </span>
                            )}
                          </div>
                          <p className="text-xs sm:text-[13px] font-medium text-slate-900 leading-relaxed break-words whitespace-normal">
                            {q.content.stem}
                          </p>
                        </TableCell>
                        <TableCell className="align-top py-3.5 px-2">
                          <p className="text-xs font-medium text-slate-700 truncate" title={specName || "Chưa gán bộ môn"}>
                            {specName || "Chưa gán"}
                          </p>
                        </TableCell>
                        <TableCell className="text-center align-top py-3.5 px-2">
                          <span
                            className={`text-xs font-semibold ${
                              isMcq ? "text-blue-700" : "text-purple-700"
                            }`}
                          >
                            {isMcq ? "Trắc nghiệm" : "Tự luận"}
                          </span>
                        </TableCell>
                        <TableCell className="text-center align-top py-3.5 px-2">
                          <div className="flex items-center justify-center gap-0.5">
                            <Tooltip><TooltipTrigger render={<Button variant="ghost" size="icon" disabled={actionLoading} aria-label={q.status === "PUBLISHED" ? "Lưu trữ câu hỏi" : "Ban hành câu hỏi"} onClick={() => handleStatusChange(q, q.status === "PUBLISHED" ? "ARCHIVED" : "PUBLISHED")} className={`h-7 w-7 rounded-none cursor-pointer ${q.status === "PUBLISHED" ? "text-slate-500 hover:text-amber-700 hover:bg-amber-50" : "text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50"}`}>{q.status === "PUBLISHED" ? <Archive className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5" />}</Button>} /><TooltipContent side="top">{q.status === "PUBLISHED" ? "Lưu trữ câu hỏi" : "Ban hành câu hỏi"}</TooltipContent></Tooltip>
                            <Tooltip>
                              <TooltipTrigger
                                render={
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => handleOpenEdit(q)}
                                    className="h-7 w-7 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded-none cursor-pointer"
                                  >
                                    <Edit2 className="h-3.5 w-3.5" />
                                  </Button>
                                }
                              />
                              <TooltipContent side="top">Chỉnh sửa</TooltipContent>
                            </Tooltip>

                            <Tooltip>
                              <TooltipTrigger
                                render={
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => setViewingQuestion(q)}
                                    className="h-7 w-7 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-none cursor-pointer"
                                  >
                                    <Eye className="h-3.5 w-3.5" />
                                  </Button>
                                }
                              />
                              <TooltipContent side="top">Xem chi tiết</TooltipContent>
                            </Tooltip>

                            <Tooltip>
                              <TooltipTrigger
                                render={
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => handleCopyQuestion(q)}
                                    className="h-7 w-7 text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 rounded-none cursor-pointer"
                                  >
                                    <Copy className="h-3.5 w-3.5" />
                                  </Button>
                                }
                              />
                              <TooltipContent side="top">Nhân bản</TooltipContent>
                            </Tooltip>

                            <Tooltip>
                              <TooltipTrigger
                                render={
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    disabled={actionLoading || q.status !== "DRAFT"}
                                    onClick={() => setDeleteTarget(q)}
                                    className="h-7 w-7 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-none cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                }
                              />
                              <TooltipContent side="top">Xóa</TooltipContent>
                            </Tooltip>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>

            <div className="px-5 py-3.5 bg-slate-50/70 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-sm">
              <span className="text-slate-600 font-medium">
                Hiển thị <span className="font-bold text-slate-900">{filteredQuestions.length === 0 ? 0 : (currentPage - 1) * pageSize + 1}</span> – <span className="font-bold text-slate-900">{Math.min(currentPage * pageSize, filteredQuestions.length)}</span> trên tổng số <span className="font-bold text-slate-900">{filteredQuestions.length}</span> câu hỏi
              </span>

              <Pagination className="mx-0 w-auto justify-end">
                <PaginationContent>
                  <PaginationItem>
                    <PaginationPrevious
                      text="Trước"
                      onClick={(e) => {
                        e.preventDefault();
                        if (currentPage > 1) setCurrentPage((p) => p - 1);
                      }}
                      aria-disabled={currentPage === 1}
                      className={`h-9 px-3 rounded-none border border-slate-200 text-xs font-semibold cursor-pointer ${
                        currentPage === 1 ? "pointer-events-none opacity-40 bg-slate-50" : "hover:bg-slate-100"
                      }`}
                    />
                  </PaginationItem>

                  {Array.from({ length: totalPages }, (_, i) => i + 1)
                    .filter((page) => {
                      if (totalPages <= 5) return true;
                      if (page === 1 || page === totalPages) return true;
                      return Math.abs(page - currentPage) <= 1;
                    })
                    .map((page, idx, arr) => {
                      const prev = arr[idx - 1];
                      const showEllipsis = prev && page - prev > 1;

                      return (
                        <span key={page} className="inline-flex items-center gap-0.5">
                          {showEllipsis && (
                            <PaginationItem>
                              <PaginationEllipsis className="h-9 w-8 text-slate-400" />
                            </PaginationItem>
                          )}
                          <PaginationItem>
                            <PaginationLink
                              isActive={currentPage === page}
                              onClick={(e) => {
                                e.preventDefault();
                                setCurrentPage(page);
                              }}
                              className={`h-9 min-w-9 px-3 text-xs font-mono font-bold rounded-none cursor-pointer border ${
                                currentPage === page
                                  ? "bg-blue-700 text-white border-blue-700 hover:bg-blue-800"
                                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                              }`}
                            >
                              {page}
                            </PaginationLink>
                          </PaginationItem>
                        </span>
                      );
                    })}

                  <PaginationItem>
                    <PaginationNext
                      text="Sau"
                      onClick={(e) => {
                        e.preventDefault();
                        if (currentPage < totalPages) setCurrentPage((p) => p + 1);
                      }}
                      aria-disabled={currentPage >= totalPages}
                      className={`h-9 px-3 rounded-none border border-slate-200 text-xs font-semibold cursor-pointer ${
                        currentPage >= totalPages ? "pointer-events-none opacity-40 bg-slate-50" : "hover:bg-slate-100"
                      }`}
                    />
                  </PaginationItem>
                </PaginationContent>
              </Pagination>
            </div>
          </TooltipProvider>
        )}
      </div>

      <Dialog
        open={showAddModal}
        onOpenChange={(open) => {
          setShowAddModal(open);
          if (!open) resetForm();
        }}
      >
        <DialogContent className="sm:max-w-5xl lg:max-w-6xl xl:max-w-7xl w-[96vw] max-w-[96vw] rounded-none p-6 sm:p-7 bg-white border border-slate-200 shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
          <DialogHeader className="text-left space-y-1 pb-3 border-b border-slate-100 shrink-0">
            <div className="flex items-center justify-between gap-3">
              <div>
                <DialogTitle className="text-xl font-bold text-slate-900 tracking-tight">
                  {editingQuestion ? "Chỉnh sửa Câu hỏi Khảo thí" : "Thêm Câu hỏi mới vào Ngân hàng"}
                </DialogTitle>
                <DialogDescription className="text-sm text-slate-500 mt-0.5">
                  {editingQuestion
                    ? "Cập nhật nội dung câu hỏi, phương án đáp án, chuyên đề và tiêu chí năng lực."
                    : "Soạn thảo câu hỏi trắc nghiệm hoặc tự luận ngắn theo đúng chuẩn khảo thí y khoa."}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {editingQuestion && editingQuestion.status === "PUBLISHED" && (
            <div className="p-3.5 bg-amber-50 border border-amber-300 text-amber-950 text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0 my-2">
              <div className="leading-relaxed">
                <span className="font-bold uppercase tracking-wide text-amber-800 mr-1.5">[ĐÃ XUẤT BẢN]</span>
                Câu hỏi này đang ở trạng thái <strong>PUBLISHED</strong>. Theo quy tắc khảo thí, không được sửa trực tiếp. Vui lòng bấm <strong>Nhân bản bản sao mới</strong> để chỉnh sửa trên bản DRAFT.
              </div>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setShowAddModal(false);
                  void handleCopyQuestion(editingQuestion);
                }}
                className="rounded-none h-8 px-3.5 text-xs bg-amber-700 hover:bg-amber-800 text-white shrink-0 font-bold cursor-pointer"
              >
                Nhân bản bản sao mới
              </Button>
            </div>
          )}

          <form onSubmit={handleCreate} className="flex-1 overflow-y-auto overflow-x-hidden space-y-4 pt-2 pr-1">
            {formError && <p role="alert" className="text-sm font-semibold text-red-600 bg-red-50 p-3 border border-red-200">{formError}</p>}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start w-full">
              {/* CỘT TRÁI (50%): NỘI DUNG CÂU HỎI & ĐÁP ÁN */}
              <div className="space-y-4">
                <div className="border border-slate-200 bg-white p-5 space-y-3.5">
                  <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
                    <Label className="text-sm font-bold uppercase tracking-wide text-[#0A3268]">
                      1. Nội dung & Định dạng câu hỏi
                    </Label>
                    <span className="text-xs text-slate-400 font-medium">Trọng tâm khảo thí</span>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-sm font-semibold text-slate-700">Định dạng câu hỏi</Label>
                    <Select
                      value={formType}
                      onValueChange={(val) => {
                        const nextType = (val as "MCQ" | "SA") || "MCQ";
                        setFormType(nextType);
                        setFormIRT((prev) => ({ ...prev, model: nextType === "MCQ" ? "2pl" : "gpcm" }));
                        if (!editingQuestion) {
                          setFormCode(generateAutoCode(nextType));
                        }
                      }}
                    >
                      <SelectTrigger className="w-full rounded-none h-10 border-slate-200 text-sm bg-white">
                        <SelectValue placeholder="Chọn định dạng" />
                      </SelectTrigger>
                      <SelectContent className="w-[var(--anchor-width)] min-w-[240px] rounded-none bg-white shadow-lg border border-slate-200">
                        <SelectItem value="MCQ">Trắc nghiệm chọn 1 đáp án (MCQ)</SelectItem>
                        <SelectItem value="SA">Tự luận ngắn (Short Answer)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="qstem" className="text-sm font-semibold text-slate-700">Nội dung câu hỏi / Tình huống lâm sàng</Label>
                    <Textarea
                      id="qstem"
                      required
                      rows={6}
                      placeholder="Ví dụ: Người bệnh AHRF còn toan tăng CO2 nặng pH 7,12 dù đã tối ưu thông khí xâm nhập chiến lược bảo vệ phổi... Theo khuyến cáo, lựa chọn nào đúng?"
                      value={formStem}
                      onChange={(e) => setFormStem(e.target.value)}
                      className="rounded-none border-slate-200 text-sm sm:text-base resize-y leading-relaxed font-normal p-3"
                    />
                  </div>
                </div>

                {/* PHƯƠNG ÁN ĐÁP ÁN */}
                <div className="border border-slate-200 bg-white p-5 space-y-3.5">
                  <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
                    <Label className="text-sm font-bold uppercase tracking-wide text-[#0A3268]">
                      2. Phương án & Đáp án chuẩn
                    </Label>
                    {formType === "MCQ" && (
                      <span className="text-xs text-blue-600 font-semibold">
                        Chọn nút tròn cho đáp án đúng
                      </span>
                    )}
                  </div>

                  {formType === "MCQ" && (
                    <div className="space-y-3">
                      {[
                        { key: "A", val: formOptA, setVal: setFormOptA },
                        { key: "B", val: formOptB, setVal: setFormOptB },
                        { key: "C", val: formOptC, setVal: setFormOptC },
                        { key: "D", val: formOptD, setVal: setFormOptD },
                      ].map((item) => (
                        <div key={item.key} className="flex items-center gap-3">
                          <label className="flex items-center gap-1.5 cursor-pointer font-bold text-sm text-slate-700 shrink-0">
                            <input
                              type="radio"
                              name="correct_choice"
                              checked={formCorrectKey === item.key}
                              onChange={() => setFormCorrectKey(item.key)}
                              className="h-4.5 w-4.5 text-blue-600 cursor-pointer"
                            />
                            <span className={`w-6 h-6 flex items-center justify-center text-xs font-bold border ${formCorrectKey === item.key ? "bg-emerald-600 text-white border-emerald-600" : "bg-slate-100 text-slate-700 border-slate-200"}`}>{item.key}</span>
                          </label>
                          <Input
                            required
                            placeholder={`Nội dung phương án ${item.key}...`}
                            value={item.val}
                            onChange={(e) => item.setVal(e.target.value)}
                            className={`rounded-none h-10 border-slate-200 text-sm ${
                              formCorrectKey === item.key ? "border-emerald-500 bg-emerald-50/30 font-medium" : ""
                            }`}
                          />
                        </div>
                      ))}
                    </div>
                  )}

                  {formType === "SA" && (
                    <div className="space-y-4">
                      <div className="space-y-1.5">
                        <Label htmlFor="qref" className="text-sm font-semibold text-slate-700">
                          Đáp án mẫu của giảng viên
                        </Label>
                        <Textarea
                          id="qref"
                          rows={3}
                          placeholder="Trình bày đáp án mẫu đầy đủ của giảng viên..."
                          value={formReferenceAnswer}
                          onChange={(e) => setFormReferenceAnswer(e.target.value)}
                          className="rounded-none border-slate-200 text-sm resize-y leading-relaxed"
                        />
                      </div>

                      <div className="space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <Label className="text-sm font-semibold text-slate-700 block">
                              Bộ tiêu chí chấm tự luận
                            </Label>
                            <span className="text-xs text-slate-500">
                              Hệ thống đối chiếu vector cosine similarity với các cụm từ chấp nhận để xếp Level 1 - 4
                            </span>
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              setFormAnswerPoints((prev) => [
                                ...prev,
                                { description: "", accepted_answer: "", weight: 1.0 },
                              ])
                            }
                            className="rounded-none text-xs h-8 px-3 border-blue-200 text-blue-700 hover:bg-blue-50 shrink-0 cursor-pointer"
                          >
                            + Thêm tiêu chí
                          </Button>
                        </div>

                        <div className="space-y-3">
                          {formAnswerPoints.map((pt, idx) => (
                            <div
                              key={idx}
                              className="p-3.5 rounded-none border border-slate-200 bg-slate-50/70 space-y-3"
                            >
                              <div className="flex items-center justify-between border-b border-slate-200/60 pb-2">
                                <span className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                                  Tiêu chí #{idx + 1}
                                </span>
                                {formAnswerPoints.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setFormAnswerPoints((prev) =>
                                        prev.filter((_, i) => i !== idx)
                                      )
                                    }
                                    className="text-xs text-red-600 hover:text-red-700 font-medium cursor-pointer"
                                  >
                                    Xóa tiêu chí
                                  </button>
                                )}
                              </div>

                              <div className="space-y-2.5">
                                <div className="space-y-1">
                                  <Label className="text-xs font-semibold text-slate-600">
                                    Mô tả ý cần đạt
                                  </Label>
                                  <Input
                                    placeholder="Ví dụ: Nhận diện toan chuyển hóa nặng..."
                                    value={pt.description}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setFormAnswerPoints((prev) =>
                                        prev.map((item, i) =>
                                          i === idx ? { ...item, description: val } : item
                                        )
                                      );
                                    }}
                                    className="rounded-none h-9 text-xs border-slate-200 bg-white"
                                  />
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                                  <div className="sm:col-span-3 space-y-1">
                                    <Label className="text-xs font-semibold text-slate-600">
                                      Từ khóa chấp nhận (cách nhau bởi dấu phẩy)
                                    </Label>
                                    <Input
                                      placeholder="toan chuyển hóa, pH thấp..."
                                      value={pt.accepted_answer}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        setFormAnswerPoints((prev) =>
                                          prev.map((item, i) =>
                                            i === idx ? { ...item, accepted_answer: val } : item
                                          )
                                        );
                                      }}
                                      className="rounded-none h-9 text-xs border-slate-200 bg-white font-mono"
                                    />
                                  </div>
                                  <div className="sm:col-span-1 space-y-1">
                                    <Label className="text-xs font-semibold text-slate-600">
                                      Trọng số
                                    </Label>
                                    <Input
                                      type="number"
                                      step="0.5"
                                      min="0.5"
                                      value={pt.weight}
                                      onChange={(e) => {
                                        const val = parseFloat(e.target.value) || 1.0;
                                        setFormAnswerPoints((prev) =>
                                          prev.map((item, i) =>
                                            i === idx ? { ...item, weight: val } : item
                                          )
                                        );
                                      }}
                                      className="rounded-none h-9 text-xs border-slate-200 bg-white text-center font-mono"
                                    />
                                  </div>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* CỘT PHẢI (50%): CHUYÊN ĐỀ, KHUNG NĂNG LỰC & IRT */}
              <div className="space-y-4">
                {/* 1. CHUYÊN ĐỀ BÀI HỌC */}
                <div className="border border-slate-200 bg-slate-50/60 p-4 space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-200/70">
                    <Label className="text-sm font-bold uppercase tracking-wide text-slate-800">
                      Chuyên đề bài học ({selectedTopicCodes.length})
                    </Label>
                    {selectedTopicCodes.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setFormTopicCodes("")}
                        className="text-xs text-red-600 hover:text-red-700 font-semibold cursor-pointer"
                      >
                        Xóa tất cả
                      </button>
                    )}
                  </div>

                  {selectedTopicCodes.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 p-2 bg-white border border-slate-200 max-h-28 overflow-y-auto">
                      {selectedTopicCodes.map((code) => {
                        const t = topics.find((item) => item.code === code);
                        return (
                          <span
                            key={code}
                            className="inline-flex items-center gap-1.5 bg-blue-50 border border-blue-200 text-[#0A3268] text-xs px-2 py-1"
                          >
                            <span className="font-semibold truncate max-w-[220px]" title={t?.name || code}>
                              {t?.name || code}
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleTopic(code)}
                              className="text-slate-400 hover:text-red-600 font-bold cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  )}

                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                        <Input
                          value={topicSearch}
                          onChange={(e) => setTopicSearch(e.target.value)}
                          placeholder="Tìm theo tên/mã chuyên đề..."
                          className="pl-8 h-9 rounded-none border-slate-200 text-xs sm:text-sm bg-white"
                        />
                      </div>
                      <Select
                        value={topicSpecialtyFilter}
                        onValueChange={(val) => setTopicSpecialtyFilter(val || "ALL")}
                      >
                        <SelectTrigger className="w-36 h-9 rounded-none border-slate-200 text-xs bg-white">
                          <SelectValue placeholder="Bộ môn" />
                        </SelectTrigger>
                        <SelectContent className="rounded-none">
                          <SelectItem value="ALL">Tất cả chuyên ngành</SelectItem>
                          {specialties.map((s) => (
                            <SelectItem key={s.code} value={s.code}>
                              {s.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="border border-slate-200 bg-white max-h-48 overflow-y-auto divide-y divide-slate-100">
                      {filteredTopics.length > 0 ? (
                        filteredTopics.slice(0, 40).map((t) => {
                          const isSelected = selectedTopicCodes.includes(t.code);
                          return (
                            <div
                              key={t.code}
                              onClick={() => toggleTopic(t.code)}
                              className={`p-2.5 flex items-center justify-between gap-3 text-xs cursor-pointer ${
                                isSelected ? "bg-blue-50/80 font-medium" : "hover:bg-slate-50"
                              }`}
                            >
                              <div className="min-w-0 space-y-0.5">
                                <p className="text-slate-900 truncate leading-tight text-xs sm:text-[13px] font-semibold">{t.name}</p>
                                <span className="font-mono text-[11px] text-slate-500">{t.code}</span>
                              </div>
                              <span className={`text-[11px] font-bold px-2 py-0.5 border shrink-0 ${isSelected ? "bg-[#0A3268] text-white border-[#0A3268]" : "bg-white text-slate-600 border-slate-200"}`}>
                                {isSelected ? "Đã chọn" : "+ Chọn"}
                              </span>
                            </div>
                          );
                        })
                      ) : (
                        <div className="p-4 text-center text-xs text-slate-400">Không tìm thấy bài học</div>
                      )}
                    </div>
                  </div>
                </div>

                {/* 2. KHUNG NĂNG LỰC ÁP DỤNG */}
                <div className="border border-slate-200 bg-slate-50/60 p-4 space-y-2.5">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-200/70">
                    <Label className="text-sm font-bold uppercase tracking-wide text-slate-800">
                      Khung năng lực áp dụng
                    </Label>
                    <span className="text-xs text-blue-700 font-bold">
                      {formCompetencyRefs.length} tiêu chí đã chọn
                    </span>
                  </div>

                  {metadataError && <p role="alert" className="text-xs text-red-600">{metadataError}</p>}

                  <div className="max-h-52 overflow-y-auto space-y-2 bg-white border border-slate-200 p-3">
                    {competencyOptions.map((option) => (
                      <label
                        key={`${option.ref.framework_id}-${option.ref.framework_version}-${option.ref.competency_code}`}
                        className="flex items-start gap-2.5 text-xs sm:text-[12.5px] text-slate-700 cursor-pointer hover:text-slate-950"
                      >
                        <input
                          type="checkbox"
                          className="mt-0.5 h-3.5 w-3.5 text-blue-600 cursor-pointer"
                          checked={formCompetencyRefs.some((ref) => sameRef(ref, option.ref))}
                          onChange={(e) =>
                            setFormCompetencyRefs((prev) =>
                              e.target.checked
                                ? [...prev, option.ref]
                                : prev.filter((ref) => !sameRef(ref, option.ref))
                            )
                          }
                        />
                        <span className="leading-snug break-words">{option.name}</span>
                      </label>
                    ))}
                    {formCompetencyRefs
                      .filter((ref) => !competencyOptions.some((option) => sameRef(option.ref, ref)))
                      .map((ref) => (
                        <label
                          key={`${ref.framework_id}-${ref.framework_version}-${ref.competency_code}`}
                          className="flex items-start gap-2.5 text-xs sm:text-[12.5px] text-slate-700 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked
                            onChange={() =>
                              setFormCompetencyRefs((prev) =>
                                prev.filter((item) => !sameRef(item, ref))
                              )
                            }
                          />
                          <span className="break-all">{competencyName(ref)}</span>
                        </label>
                      ))}
                  </div>
                </div>

                {/* 3. THAM SỐ IRT (GỌN GÀNG) */}
                <div className="border border-slate-200 bg-slate-50/60 p-4 space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-200/70">
                    <Label className="text-sm font-bold uppercase tracking-wide text-slate-800">
                      Tham số đo lường IRT
                    </Label>
                    <span className="text-xs font-mono font-bold text-slate-600 uppercase">Mô hình: {formIRT.model}</span>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="text-xs font-semibold text-slate-600">Mô hình</Label>
                      <Select
                        value={formIRT.model}
                        onValueChange={(value) => {
                          if (value === "2pl" || value === "gpcm")
                            setFormIRT({ ...formIRT, model: value });
                        }}
                      >
                        <SelectTrigger className="w-full h-9 rounded-none bg-white text-xs sm:text-sm border-slate-200">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="rounded-none">
                          <SelectItem value="2pl">2PL (Trắc nghiệm)</SelectItem>
                          <SelectItem value="gpcm">GPCM (Tự luận)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1">
                      <Label htmlFor="qirt-a" className="text-xs font-semibold text-slate-600">Độ phân biệt (a)</Label>
                      <Input
                        id="qirt-a"
                        type="number"
                        step="any"
                        required
                        value={formIRT.a}
                        onChange={(e) => setFormIRT({ ...formIRT, a: e.target.valueAsNumber })}
                        className="rounded-none h-9 bg-white text-xs sm:text-sm border-slate-200 font-mono"
                      />
                    </div>
                  </div>

                  {formIRT.model === "2pl" ? (
                    <div className="space-y-1">
                      <Label htmlFor="qirt-b" className="text-xs font-semibold text-slate-600">Độ khó (b)</Label>
                      <Input
                        id="qirt-b"
                        type="number"
                        step="any"
                        required
                        value={formIRT.b}
                        onChange={(e) => setFormIRT({ ...formIRT, b: e.target.valueAsNumber })}
                        className="rounded-none h-9 bg-white text-xs sm:text-sm border-slate-200 font-mono"
                      />
                    </div>
                  ) : (
                    <div className="space-y-2.5 pt-1 border-t border-slate-200/50">
                      <div className="space-y-1">
                        <Label htmlFor="qirt-eta" className="text-xs font-semibold text-slate-600">Tham số eta</Label>
                        <Input
                          id="qirt-eta"
                          type="number"
                          step="any"
                          required
                          value={formIRT.eta}
                          onChange={(e) => setFormIRT({ ...formIRT, eta: e.target.valueAsNumber })}
                          className="rounded-none h-9 bg-white text-xs sm:text-sm border-slate-200 font-mono"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="qirttau" className="text-xs font-semibold text-slate-600">tau (phẩy)</Label>
                        <Input
                          id="qirttau"
                          required
                          value={formTau}
                          onChange={(e) => setFormTau(e.target.value)}
                          className="rounded-none h-9 bg-white text-xs sm:text-sm border-slate-200 font-mono"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="qirtscores" className="text-xs font-semibold text-slate-600">Mức điểm (phẩy)</Label>
                        <Input
                          id="qirtscores"
                          required
                          value={formScoreValues}
                          onChange={(e) => setFormScoreValues(e.target.value)}
                          className="rounded-none h-9 bg-white text-xs sm:text-sm border-slate-200 font-mono"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <DialogFooter className="pt-4 border-t border-slate-100 flex flex-row items-center justify-end gap-3 shrink-0">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowAddModal(false)}
                className="rounded-none h-10 px-5 text-sm font-medium border-slate-200 cursor-pointer"
              >
                Hủy bỏ
              </Button>
              <Button
                type="submit"
                disabled={creating}
                className="rounded-none h-10 px-6 text-sm font-bold bg-[#0A3268] hover:bg-blue-800 text-white shadow-none cursor-pointer disabled:opacity-50"
              >
                {creating ? "Đang lưu..." : editingQuestion ? "Cập nhật câu hỏi" : "Lưu vào ngân hàng"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Shadcn Alert Dialog Confirm Delete */}
      <Dialog
        open={!!viewingQuestion}
        onOpenChange={(open) => {
          if (!open) setViewingQuestion(null);
        }}
      >
        <DialogContent className="sm:max-w-4xl lg:max-w-5xl xl:max-w-6xl w-[96vw] rounded-none p-6 sm:p-8 bg-white border border-slate-200 shadow-2xl max-h-[90vh] overflow-y-auto">
          {viewingQuestion && (() => {
            const isMcq = viewingQuestion.content.type === "MCQ";
            const mcqOptions = viewingQuestion.content.mcq_content?.options || viewingQuestion.content.options || [];
            const correctKey = viewingQuestion.content.mcq_content?.correct_key || viewingQuestion.content.correct_key;
            const refAnswer = viewingQuestion.content.sa_content?.reference_answer || viewingQuestion.content.reference_answer;
            const answerPoints = viewingQuestion.content.sa_content?.answer_points || viewingQuestion.content.answer_points || [];

            return (
              <div className="space-y-6">
                <DialogHeader className="text-left space-y-2 pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`text-xs font-normal py-0.5 px-2.5 rounded-none border ${
                        isMcq
                          ? "text-blue-700 border-blue-300"
                          : "text-purple-700 border-purple-300"
                      }`}
                    >
                      {isMcq ? "Trắc nghiệm MCQ" : "Tự luận ngắn SA"}
                    </span>
                  </div>
                  <DialogTitle className="text-base font-bold text-slate-900 leading-snug">
                    Chi tiết câu hỏi khảo thí
                  </DialogTitle>
                </DialogHeader>

                <div className="space-y-3">
                  <div className="border border-slate-200 bg-slate-50 p-4 space-y-2 min-w-0">
                    <h4 className="text-xs font-bold text-slate-700">Chuyên đề bài học</h4>
                    <div className="flex flex-wrap gap-2">
                      {viewingQuestion.topic_codes?.length ? (
                        viewingQuestion.topic_codes.map((code) => {
                          const t = topics.find((item) => item.code === code);
                          return (
                            <span
                              key={code}
                              className="inline-flex items-center gap-1.5 bg-white border border-slate-200 px-2 py-1 text-xs text-slate-800"
                            >
                              <span className="font-semibold">{t?.name || code}</span>
                              <span className="text-[10px] text-slate-500 font-mono">({code})</span>
                            </span>
                          );
                        })
                      ) : (
                        <span className="text-sm text-slate-500">Chưa gắn chuyên đề</span>
                      )}
                    </div>
                  </div>
                  <div className="border border-slate-200 bg-slate-50 p-4 space-y-2 min-w-0">
                    <h4 className="text-xs font-bold text-slate-700">Khung năng lực áp dụng</h4>
                    {metadataError && <p role="alert" className="text-xs text-red-600">{metadataError}</p>}
                    {viewingQuestion.competency_refs?.length ? viewingQuestion.competency_refs.map((ref) => <p key={`${ref.framework_id}-${ref.framework_version}-${ref.competency_code}`} className="text-sm text-slate-700 break-words">{competencyName(ref)}</p>) : <p className="text-sm text-slate-500">Chưa gắn khung năng lực</p>}
                  </div>
                  <div className="border border-slate-200 bg-slate-50 p-4 space-y-2 min-w-0">
                    <h4 className="text-xs font-bold text-slate-700">Tham số IRT</h4>
                    {viewingQuestion.irt ? <dl className="text-sm text-slate-700 space-y-1">{Object.entries(viewingQuestion.irt).filter(([key]) => key !== "model_version").map(([key, value]) => <div key={key} className="break-words"><dt className="inline font-medium">{key}: </dt><dd className="inline">{Array.isArray(value) ? value.join(", ") || "—" : String(value)}</dd></div>)}</dl> : <p className="text-sm text-slate-500">Chưa cấu hình IRT</p>}
                  </div>
                </div>

                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                    Nội dung dẫn câu hỏi
                  </h4>
                  <div className="p-4 bg-slate-50 border border-slate-200 text-sm text-slate-900 leading-relaxed break-words whitespace-pre-wrap">
                    {viewingQuestion.content.stem}
                  </div>
                </div>

                {isMcq && (
                  <div className="space-y-2.5">
                    <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                      Các phương án lựa chọn
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {mcqOptions.map((opt) => {
                        const isCorrect = opt.key === correctKey;
                        return (
                          <div
                            key={opt.key}
                            className={`flex items-start gap-3 p-3.5 border transition-colors ${
                              isCorrect
                                ? "border-emerald-400 bg-emerald-50/70 text-emerald-950 font-medium"
                                : "border-slate-200 bg-white text-slate-700"
                            }`}
                          >
                            <span
                              className={`inline-flex items-center justify-center h-6 w-6 text-xs font-bold shrink-0 ${
                                isCorrect
                                  ? "bg-emerald-600 text-white"
                                  : "bg-slate-100 text-slate-700 border border-slate-200"
                              }`}
                            >
                              {opt.key}
                            </span>
                            <div className="flex-1 text-sm pt-0.5 leading-relaxed break-words">
                              {opt.text}
                            </div>
                            {isCorrect && (
                              <span className="text-xs font-semibold text-emerald-700 shrink-0 pt-0.5">
                                Đáp án đúng
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {!isMcq && (
                  <div className="space-y-4">
                    {refAnswer && (
                      <div className="space-y-2">
                        <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                          Đáp án mẫu của giảng viên
                        </h4>
                        <div className="p-4 bg-slate-50 border border-slate-200 text-sm text-slate-800 leading-relaxed whitespace-pre-wrap">
                          {refAnswer}
                        </div>
                      </div>
                    )}

                    {answerPoints.length > 0 && (
                      <div className="space-y-2.5">
                        <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                          Bộ tiêu chí chấm (Rubric tự luận)
                        </h4>
                        <div className="space-y-2.5">
                          {answerPoints.map((pt, i) => (
                            <div key={i} className="p-4 bg-white border border-slate-200 space-y-2.5">
                              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                                <div className="text-sm font-medium text-slate-900 leading-snug break-words">
                                  <span className="font-bold text-slate-700 mr-1.5">Tiêu chí #{i + 1}:</span>
                                  {pt.description}
                                </div>
                                <span className="inline-flex self-start px-2 py-0.5 bg-slate-100 border border-slate-200 text-xs font-mono font-medium text-slate-700 shrink-0">
                                  Trọng số: {pt.weight}
                                </span>
                              </div>
                              <div className="text-xs bg-slate-50 p-2.5 border border-slate-100 text-slate-700 leading-relaxed break-words">
                                <span className="font-semibold text-slate-600 block sm:inline mr-1">Từ khóa chấp nhận:</span>
                                <span className="font-mono text-slate-900">
                                  {Array.isArray(pt.accepted_answer) ? pt.accepted_answer.join(", ") : String(pt.accepted_answer)}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <DialogFooter className="pt-4 border-t border-slate-100 flex flex-row items-center justify-between">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setViewingQuestion(null)}
                    className="rounded-none text-xs h-9 px-4 cursor-pointer"
                  >
                    Đóng
                  </Button>
                  <Button
                    type="button"
                    onClick={() => {
                      const q = viewingQuestion;
                      setViewingQuestion(null);
                      handleOpenEdit(q);
                    }}
                    className="rounded-none bg-[#0A3268] hover:bg-blue-800 text-white text-xs font-bold h-9 px-4 cursor-pointer"
                  >
                    Chỉnh sửa câu hỏi này
                  </Button>
                </DialogFooter>
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!deleteTarget}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <DialogContent className="rounded-none border border-slate-200 bg-white p-6 shadow-xl max-w-md">
          <DialogHeader className="space-y-2">
            <DialogTitle className="text-base font-bold text-slate-900">
              Xác nhận xóa câu hỏi khảo thí?
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500 leading-relaxed">
              Bạn có chắc chắn muốn xóa câu hỏi này khỏi ngân hàng khảo thí? Thao tác này không thể hoàn tác.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="pt-4 border-t border-slate-100 flex flex-row items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteTarget(null)}
              className="rounded-none text-xs h-9 px-4 cursor-pointer"
            >
              Hủy bỏ
            </Button>
            <Button
              type="button"
              onClick={handleConfirmDelete}
              className="rounded-none bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold h-9 px-4 cursor-pointer"
            >
              Xóa câu hỏi
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

"use client";

import { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import {
  fetchAdminTests,
  deleteAdminTest,
  fetchAdminQuestions,
} from "../services/admin.api";
import { AdminTestItem, AdminQuestionItem } from "../types/admin.types";
import { notifyAdminError, notifyAdminSuccess } from "../utils/admin-error";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import {
  Plus,
  Trash2,
  Edit2,
  Eye,
  Search,
  Layers,
  ExternalLink,
  MoreHorizontal,
} from "lucide-react";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu";

export function TestManagement() {
  const [tests, setTests] = useState<AdminTestItem[]>([]);
  const [allQuestions, setAllQuestions] = useState<AdminQuestionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState<AdminTestItem | null>(null);
  const [viewingTest, setViewingTest] = useState<AdminTestItem | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [specialtyFilter, setSpecialtyFilter] = useState<string>("ALL");
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  const loadData = async () => {
    try {
      setLoading(true);
      const [resTests, resQuestions] = await Promise.all([
        fetchAdminTests(100, 0, true),
        fetchAdminQuestions(100, 0, "PUBLISHED"),
      ]);
      setTests((resTests.items || []).filter((t) => t.is_active !== false));
      setAllQuestions(resQuestions.items || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const questionsMap = useMemo(() => {
    return new Map(allQuestions.map((q) => [q.id, q]));
  }, [allQuestions]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteAdminTest(deleteTarget.id, deleteTarget.version || 1);
      setTests((prev) => prev.filter((t) => t.id !== deleteTarget.id));
      notifyAdminSuccess("Đã xóa đề thi thành công");
      setDeleteTarget(null);
    } catch (err: unknown) {
      notifyAdminError(err, "Không thể xóa đề thi");
    }
  };

  const getSpecialtyFromTopic = (topicCode: string) => {
    if (topicCode.startsWith("RESP"))
      return {
        code: "RESP",
        label: "Hô hấp",
        className: "bg-sky-50 text-sky-700 border-sky-200",
      };
    if (topicCode.startsWith("CARD") || topicCode.includes("TM"))
      return {
        code: "CARD",
        label: "Tim mạch",
        className: "bg-rose-50 text-rose-700 border-rose-200",
      };
    if (topicCode.startsWith("ORTHO"))
      return {
        code: "ORTHO",
        label: "CT Chỉnh hình",
        className: "bg-amber-50 text-amber-700 border-amber-200",
      };
    return {
      code: "OTHER",
      label: "Chung",
      className: "bg-slate-50 text-slate-700 border-slate-200",
    };
  };

  const filteredTests = useMemo(() => {
    return tests.filter((t) => {
      const q = searchQuery.toLowerCase().trim();
      const matchSearch =
        !q ||
        t.title.toLowerCase().includes(q) ||
        t.topic_name.toLowerCase().includes(q) ||
        t.topic_code.toLowerCase().includes(q);

      const spec = getSpecialtyFromTopic(t.topic_code);
      const matchSpecialty =
        specialtyFilter === "ALL" || spec.code === specialtyFilter;

      return matchSearch && matchSpecialty;
    });
  }, [tests, searchQuery, specialtyFilter]);

  const totalPages = Math.ceil(filteredTests.length / pageSize) || 1;
  const paginatedTests = filteredTests.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Quản lý Đề thi Lý thuyết
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Danh mục các đề thi lượng giá lý thuyết phân cấp theo chuyên ngành và chủ đề đào tạo
          </p>
        </div>

        <Link href="/quan-tri/de-thi/tao-moi" target="_blank" rel="noopener noreferrer">
          <Button className="bg-[#0A3268] hover:bg-blue-800 text-white rounded-none h-11 px-5 font-bold text-sm shadow-none gap-2 shrink-0 cursor-pointer">
            <Plus className="h-4 w-4" />
            <span>Tạo đề thi mới</span>
            <ExternalLink className="h-3 w-3 opacity-60 ml-0.5" />
          </Button>
        </Link>
      </div>

      <div className="bg-white border border-slate-200 shadow-xs">
        <div className="p-3 border-b border-slate-200 bg-slate-50/50">
          <div className="flex flex-col sm:flex-row items-center gap-3">
            <div className="relative flex-1 w-full">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Tìm kiếm đề thi theo tên hoặc chủ đề..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                className="pl-10 h-9 rounded-none text-sm border-slate-200 bg-white focus-visible:ring-blue-600"
              />
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <Select
                value={specialtyFilter}
                onValueChange={(val) => {
                  setSpecialtyFilter(val || "ALL");
                  setCurrentPage(1);
                }}
              >
                <SelectTrigger className="h-9 rounded-none border-slate-200 bg-white text-sm font-normal w-full sm:w-48">
                  <SelectValue placeholder="Chuyên ngành" />
                </SelectTrigger>
                <SelectContent className="rounded-none">
                  <SelectItem value="ALL">Tất cả chuyên ngành</SelectItem>
                  <SelectItem value="RESP">Hô hấp (RESP)</SelectItem>
                  <SelectItem value="CARD">Tim mạch (CARD)</SelectItem>
                  <SelectItem value="ORTHO">Chấn thương chỉnh hình</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="py-20 flex justify-center">
            <Spinner text="Đang tải danh sách đề thi..." />
          </div>
        ) : filteredTests.length === 0 ? (
          <div className="p-16 text-center">
            <Layers className="h-12 w-12 text-slate-300 mx-auto mb-3" />
            <h3 className="text-base font-bold text-slate-800">Không tìm thấy đề thi</h3>
            <p className="text-sm text-slate-500 mt-1">
              Chưa có đề thi nào khớp với từ khóa tìm kiếm hoặc chuyên ngành đã chọn.
            </p>
          </div>
        ) : (
          <TooltipProvider delay={100}>
            <div className="overflow-x-auto">
              <Table className="w-full min-w-[920px] table-fixed">
                <colgroup>
                  <col className="w-14" />
                  <col />
                  <col className="w-36" />
                  <col className="w-56" />
                  <col className="w-24" />
                  <col className="w-28" />
                  <col className="w-16" />
                </colgroup>
                <TableHeader className="bg-slate-50 border-b border-slate-200">
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="w-14 text-center text-xs font-semibold text-slate-500 uppercase tracking-wider py-3 px-2">
                      STT
                    </TableHead>
                    <TableHead className="text-xs font-semibold text-slate-500 uppercase tracking-wider py-3 px-4">
                      Tên đề thi
                    </TableHead>
                    <TableHead className="w-36 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider py-3 px-3">
                      Chuyên ngành
                    </TableHead>
                    <TableHead className="w-56 text-xs font-semibold text-slate-500 uppercase tracking-wider py-3 px-4">
                      Chủ đề
                    </TableHead>
                    <TableHead className="w-24 text-center text-xs font-semibold text-slate-500 uppercase tracking-wider py-3 px-3">
                      Số câu
                    </TableHead>
                    <TableHead className="w-28 text-center text-xs font-semibold text-slate-500 uppercase tracking-wider py-3 px-3">
                      Thời lượng
                    </TableHead>
                    <TableHead className="w-16 text-center text-xs font-semibold text-slate-500 uppercase tracking-wider py-3 px-2">
                      Thao tác
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-slate-100">
                  {paginatedTests.map((t, idx) => {
                    const itemIndex = (currentPage - 1) * pageSize + idx + 1;
                    const spec = getSpecialtyFromTopic(t.topic_code);

                    return (
                      <TableRow
                        key={t.id}
                        className="hover:bg-slate-50/70 transition-colors cursor-pointer group"
                        onClick={() => setViewingTest(t)}
                      >
                        <TableCell className="w-14 text-center align-middle py-3.5 px-2 text-sm text-slate-400 font-mono">
                          {itemIndex}
                        </TableCell>
                        <TableCell className="align-middle py-3.5 px-4">
                          <p className="text-sm text-slate-800 leading-snug break-words whitespace-normal group-hover:text-[#0A3268] transition-colors">
                            {t.title}
                          </p>
                        </TableCell>
                        <TableCell className="w-36 align-middle py-3.5 px-3">
                          <p className="text-xs text-slate-600 truncate" title={spec.label}>
                            {spec.label}
                          </p>
                        </TableCell>
                        <TableCell className="w-56 align-middle py-3.5 px-4">
                          <p className="text-xs text-slate-600 truncate" title={t.topic_name || t.topic_code}>
                            {t.topic_name || t.topic_code}
                          </p>
                        </TableCell>
                        <TableCell className="w-24 text-center align-middle py-3.5 px-3 text-xs font-mono text-slate-600">
                          {t.questions.length} câu
                        </TableCell>
                        <TableCell className="w-28 text-center align-middle py-3.5 px-3 text-xs font-mono text-slate-600">
                          {t.time_limit_seconds ? Math.round(t.time_limit_seconds / 60) : 15} phút
                        </TableCell>
                        <TableCell
                          className="w-16 text-center align-middle py-3.5 px-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <DropdownMenu>
                            <DropdownMenuTrigger
                              render={
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-none cursor-pointer"
                                  aria-label="Tùy chọn thao tác"
                                >
                                  <MoreHorizontal className="h-4 w-4" />
                                </Button>
                              }
                            />
                            <DropdownMenuContent align="end" className="w-44 rounded-none border border-slate-200 shadow-md">
                              <DropdownMenuItem
                                className="cursor-pointer text-xs flex items-center gap-2 py-2"
                                onClick={() => setViewingTest(t)}
                              >
                                <Eye className="h-3.5 w-3.5 text-slate-500" />
                                <span>Xem chi tiết</span>
                              </DropdownMenuItem>

                              <DropdownMenuItem
                                className="cursor-pointer text-xs flex items-center gap-2 py-2"
                                onClick={() => window.open(`/quan-tri/de-thi/${t.id}`, "_blank")}
                              >
                                <Edit2 className="h-3.5 w-3.5 text-slate-500" />
                                <span>Chỉnh sửa đề thi</span>
                              </DropdownMenuItem>

                              <DropdownMenuItem
                                className="cursor-pointer text-xs flex items-center gap-2 py-2 text-rose-600 focus:text-rose-700"
                                onClick={() => setDeleteTarget(t)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>Xóa đề thi</span>
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
            </Table>
          </div>

            <div className="px-5 py-3.5 bg-slate-50/70 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-sm">
              <span className="text-slate-600 font-medium">
                Hiển thị{" "}
                <span className="font-bold text-slate-900">
                  {filteredTests.length === 0 ? 0 : (currentPage - 1) * pageSize + 1}
                </span>{" "}
                –{" "}
                <span className="font-bold text-slate-900">
                  {Math.min(currentPage * pageSize, filteredTests.length)}
                </span>{" "}
                trên tổng số <span className="font-bold text-slate-900">{filteredTests.length}</span> đề thi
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
                                  ? "bg-[#0A3268] text-white border-[#0A3268] hover:bg-blue-800"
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
        open={!!viewingTest}
        onOpenChange={(open) => {
          if (!open) setViewingTest(null);
        }}
      >
        <DialogContent className="sm:max-w-4xl lg:max-w-5xl xl:max-w-6xl w-[96vw] rounded-none border border-slate-200 bg-white p-6 sm:p-8 shadow-2xl max-h-[90vh] flex flex-col">
          {viewingTest && (
            <>
              <DialogHeader className="space-y-2 border-b border-slate-200 pb-4 shrink-0 text-left">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[11px] font-semibold py-0.5 px-2.5 rounded-full border uppercase tracking-wider ${
                        getSpecialtyFromTopic(viewingTest.topic_code).className
                      }`}
                    >
                      {getSpecialtyFromTopic(viewingTest.topic_code).label}
                    </span>
                    <span className="text-xs font-mono font-bold text-slate-500">
                      {viewingTest.code}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-xs font-mono text-slate-500">
                    <span>{viewingTest.questions.length} câu</span>
                    <span>•</span>
                    <span>{viewingTest.time_limit_seconds ? Math.round(viewingTest.time_limit_seconds / 60) : 15} phút</span>
                  </div>
                </div>
                <DialogTitle className="text-xl font-bold text-slate-900 leading-snug">
                  {viewingTest.title}
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-500">
                  Chủ đề đào tạo: {viewingTest.topic_name || viewingTest.topic_code}
                </DialogDescription>
              </DialogHeader>

              <div className="flex-1 overflow-y-auto py-5 space-y-4 pr-1">
                {viewingTest.questions.length === 0 ? (
                  <div className="py-12 text-center text-sm text-slate-400">
                    Đề thi chưa có câu hỏi nào.
                  </div>
                ) : (
                  viewingTest.questions.map((item, qIdx) => {
                    const qData = questionsMap.get(item.question_id);
                    const content = item.question_snapshot || qData?.content;
                    const isMcq = content?.type === "MCQ";
                    const mcqOptions = content?.mcq_content?.options || content?.options || [];
                    const correctKey = content?.mcq_content?.correct_key || content?.correct_key;
                    const rubricGuide = content?.rubric_guide;
                    const refAnswer = content?.sa_content?.reference_answer || content?.reference_answer;
                    const points = content?.sa_content?.answer_points || content?.answer_points || [];

                    return (
                      <div
                        key={item.question_id || qIdx}
                        className="p-5 border border-slate-200 bg-slate-50/40 space-y-3.5"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold font-mono text-slate-700 bg-white border border-slate-300 px-2.5 py-0.5">
                              Câu {qIdx + 1}
                            </span>
                            {content?.type ? (
                              <span
                                className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full border ${
                                  isMcq
                                    ? "bg-blue-50 text-blue-700 border-blue-200"
                                    : "bg-purple-50 text-purple-700 border-purple-200"
                                }`}
                              >
                                {isMcq ? "Trắc nghiệm MCQ" : "Tự luận ngắn SA"}
                              </span>
                            ) : null}
                            {qData?.code && (
                              <span className="text-xs font-mono font-medium text-slate-500">
                                {qData.code}
                              </span>
                            )}
                          </div>
                          <span className="text-xs font-mono font-semibold text-slate-600 bg-white border border-slate-200 px-2 py-0.5">
                            Điểm tối đa: {item.max_score || 1}
                          </span>
                        </div>

                        <p className="text-sm font-medium text-slate-900 leading-relaxed break-words whitespace-pre-wrap">
                          {content?.stem || `Mã câu hỏi: ${item.question_id}`}
                        </p>

                        {isMcq && mcqOptions.length > 0 && (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1">
                            {mcqOptions.map((opt) => {
                              const isCorrect = opt.key === correctKey;
                              return (
                                <div
                                  key={opt.key}
                                  className={`p-3 text-sm border flex items-start gap-3 transition-colors ${
                                    isCorrect
                                      ? "bg-emerald-50 border-emerald-400 text-emerald-950 font-medium"
                                      : "bg-white border-slate-200 text-slate-700"
                                  }`}
                                >
                                  <span
                                    className={`h-6 w-6 rounded-none flex items-center justify-center font-mono font-bold shrink-0 text-xs ${
                                      isCorrect
                                        ? "bg-emerald-600 text-white"
                                        : "bg-slate-100 text-slate-700 border border-slate-200"
                                    }`}
                                  >
                                    {opt.key}
                                  </span>
                                  <span className="leading-relaxed pt-0.5 flex-1 break-words">{opt.text}</span>
                                  {isCorrect && (
                                    <span className="text-[11px] font-semibold text-emerald-700 shrink-0 pt-1">
                                      Đáp án đúng
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {!isMcq && (refAnswer || points.length > 0 || rubricGuide) && (
                          <div className="p-4 bg-white border border-slate-200 text-xs space-y-3">
                            {refAnswer && (
                              <div className="space-y-1">
                                <span className="font-bold text-slate-700 uppercase tracking-wider text-[11px]">
                                  Đáp án chuẩn:
                                </span>
                                <p className="text-slate-800 text-sm leading-relaxed p-2.5 bg-slate-50 border border-slate-200 break-words whitespace-pre-wrap">
                                  {refAnswer}
                                </p>
                              </div>
                            )}
                            {rubricGuide && (
                              <div className="space-y-1">
                                <span className="font-bold text-slate-700 uppercase tracking-wider text-[11px]">
                                  Hướng dẫn chấm:
                                </span>
                                <p className="text-slate-700 text-xs leading-relaxed p-2.5 bg-slate-50 border border-slate-200 break-words whitespace-pre-wrap">
                                  {rubricGuide}
                                </p>
                              </div>
                            )}
                            {points.length > 0 && (
                              <div className="space-y-2">
                                <span className="font-bold text-slate-700 uppercase tracking-wider text-[11px]">
                                  Tiêu chí chấm (Rubric):
                                </span>
                                <div className="space-y-2 pt-0.5">
                                  {points.map((pt, pIdx) => (
                                    <div
                                      key={pIdx}
                                      className="p-3 bg-slate-50 border border-slate-200 space-y-1.5"
                                    >
                                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                                        <div className="text-sm font-medium text-slate-900 leading-snug break-words">
                                          <span className="font-bold text-slate-700 mr-1.5">
                                            Tiêu chí #{pIdx + 1}:
                                          </span>
                                          {pt.description}
                                        </div>
                                        <span className="inline-flex self-start px-2 py-0.5 bg-white border border-slate-200 text-xs font-mono font-bold text-slate-700 shrink-0">
                                          Trọng số: {pt.weight}
                                        </span>
                                      </div>
                                      {pt.accepted_answer && pt.accepted_answer.length > 0 && (
                                        <div className="text-xs bg-white p-2 border border-slate-100 text-slate-700 leading-relaxed break-words">
                                          <span className="font-semibold text-slate-600 block sm:inline mr-1">
                                            Từ khóa chấp nhận:
                                          </span>
                                          <span className="font-mono text-slate-900">
                                            {Array.isArray(pt.accepted_answer)
                                              ? pt.accepted_answer.join(", ")
                                              : String(pt.accepted_answer)}
                                          </span>
                                        </div>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              <DialogFooter className="pt-3 border-t border-slate-200 flex flex-row items-center justify-between gap-2 shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setViewingTest(null)}
                  className="rounded-none text-xs h-9 px-4 cursor-pointer"
                >
                  Đóng
                </Button>
                <Link
                  href={`/quan-tri/de-thi/${viewingTest.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Button
                    type="button"
                    className="rounded-none bg-[#0A3268] hover:bg-blue-800 text-white text-xs font-bold h-9 px-4 cursor-pointer gap-1.5"
                  >
                    <span>Chỉnh sửa đề thi</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Button>
                </Link>
              </DialogFooter>
            </>
          )}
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
              Xác nhận xóa đề thi?
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500 leading-relaxed">
              Bạn có chắc chắn muốn xóa đề thi này? Thao tác này sẽ hủy kích hoạt đề thi khỏi các đợt thi.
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
              Xóa đề thi
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

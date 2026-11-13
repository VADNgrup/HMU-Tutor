"use client";

import { useEffect, useState } from "react";
import { fetchAdminQuestions, createAdminQuestion, deleteAdminQuestion } from "../services/admin.api";
import { AdminQuestionItem } from "../types/admin.types";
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
import { Plus, Trash2, Search, FileQuestion, Filter, CheckCircle2, ChevronLeft, ChevronRight } from "lucide-react";

export function QuestionBankManagement() {
  const [questions, setQuestions] = useState<AdminQuestionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("ALL");
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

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

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formCode.trim() || !formStem.trim()) return;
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

      await createAdminQuestion({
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

      setShowAddModal(false);
      setFormCode("");
      setFormStem("");
      setFormOptA("");
      setFormOptB("");
      setFormOptC("");
      setFormOptD("");
      setFormReferenceAnswer("");
      setFormAnswerPoints([{ description: "", accepted_answer: "", weight: 1.0 }]);
      await loadData();
    } catch {
      //
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteAdminQuestion(id);
      setQuestions((prev) => prev.filter((q) => q.id !== id));
    } catch {
      //
    }
  };

  const filteredQuestions = questions.filter((q) => {
    const matchSearch =
      q.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
      q.content.stem.toLowerCase().includes(searchQuery.toLowerCase());
    const matchType = typeFilter === "ALL" || q.content.type === typeFilter;
    return matchSearch && matchType;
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
            Ngân hàng Câu hỏi Khảo thí
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Quản lý tập trung các câu hỏi trắc nghiệm MCQ và tự luận ngắn cho các bài kiểm tra lý thuyết Y khoa
          </p>
        </div>

        <Button
          onClick={() => setShowAddModal(true)}
          className="bg-blue-600 hover:bg-blue-700 text-white rounded-xl h-11 px-5 font-semibold text-sm shadow-sm gap-2 shrink-0 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>Thêm câu hỏi mới</span>
        </Button>
      </div>

      <Card className="rounded-2xl border-slate-200/80 bg-white shadow-xs p-4">
        <div className="flex flex-col sm:flex-row items-center gap-3">
          <div className="relative flex-1 w-full">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Tìm kiếm theo mã câu hỏi hoặc nội dung dẫn..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              className="pl-10 h-11 rounded-xl text-sm border-slate-200 focus-visible:ring-blue-600"
            />
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <Select
              value={typeFilter}
              onValueChange={(val) => {
                setTypeFilter(val || "ALL");
                setCurrentPage(1);
              }}
            >
              <SelectTrigger className="h-11 rounded-xl border-slate-200 text-sm font-medium w-full sm:w-48">
                <SelectValue placeholder="Loại câu hỏi" />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                <SelectItem value="ALL">Tất cả định dạng</SelectItem>
                <SelectItem value="MCQ">Trắc nghiệm (MCQ)</SelectItem>
                <SelectItem value="SA">Tự luận ngắn (SA)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </Card>

      {loading ? (
        <div className="py-20 flex justify-center">
          <Spinner text="Đang tải danh sách câu hỏi khảo thí..." />
        </div>
      ) : filteredQuestions.length === 0 ? (
        <Card className="rounded-2xl border-dashed border-slate-200 p-12 text-center bg-white">
          <FileQuestion className="h-12 w-12 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-800">Không tìm thấy câu hỏi</h3>
          <p className="text-sm text-slate-500 mt-1">
            Không có câu hỏi nào khớp với bộ lọc tìm kiếm hiện tại.
          </p>
        </Card>
      ) : (
        <Card className="rounded-none border-slate-200 bg-white shadow-none overflow-hidden">
          <div className="overflow-x-auto">
            <Table className="w-full table-fixed">
              <TableHeader className="bg-slate-50 border-b border-slate-200">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-36 text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Mã câu
                  </TableHead>
                  <TableHead className="w-28 text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Định dạng
                  </TableHead>
                  <TableHead className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Nội dung câu hỏi & Các phương án
                  </TableHead>
                  <TableHead className="w-28 text-xs font-bold text-slate-700 uppercase tracking-wider text-center">
                    Trạng thái
                  </TableHead>
                  <TableHead className="w-24 text-right text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Thao tác
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-slate-100">
                {paginatedQuestions.map((q) => {
                  const isMcq = q.content.type === "MCQ";

                  return (
                    <TableRow key={q.id} className="hover:bg-slate-50/70 transition-colors">
                      <TableCell className="font-mono font-bold text-blue-700 text-xs align-top py-3.5">
                        {q.code}
                      </TableCell>
                      <TableCell className="align-top py-3.5">
                        <Badge
                          variant="secondary"
                          className={`text-[10px] font-bold py-0.5 px-2 rounded-none border ${
                            isMcq
                              ? "bg-blue-50 text-blue-800 border-blue-200"
                              : "bg-purple-50 text-purple-800 border-purple-200"
                          }`}
                        >
                          {isMcq ? "MCQ" : "Tự luận SA"}
                        </Badge>
                      </TableCell>
                      <TableCell className="align-top py-3.5 space-y-2.5">
                        <p className="text-xs font-medium text-slate-900 leading-relaxed break-words whitespace-normal">
                          {q.content.stem}
                        </p>

                        {isMcq && q.content.options && (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 text-xs pt-1">
                            {q.content.options.map((opt) => (
                              <div
                                key={opt.key}
                                className={`p-2 border transition-colors ${
                                  opt.key === q.content.correct_key
                                    ? "border-emerald-300 bg-emerald-50/80 font-bold text-emerald-950"
                                    : "border-slate-200/80 bg-slate-50/60 text-slate-700"
                                }`}
                              >
                                <span className="inline-block w-4 font-bold text-slate-500 mr-1">{opt.key}.</span>
                                <span className="break-words">{opt.text}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-center align-top py-3.5">
                        {q.is_active ? (
                          <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px] font-bold rounded-none">
                            Hoạt động
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-slate-400 text-[10px] font-medium rounded-none">
                            Ngừng dùng
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right align-top py-3.5">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleDelete(q.id)}
                          className="h-8 w-8 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-none cursor-pointer"
                          title="Xóa câu hỏi khỏi ngân hàng"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          <div className="px-5 py-3.5 bg-slate-50/70 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
            <span className="text-slate-600 font-medium">
              Hiển thị <span className="font-bold text-slate-900">{filteredQuestions.length === 0 ? 0 : (currentPage - 1) * pageSize + 1}</span> – <span className="font-bold text-slate-900">{Math.min(currentPage * pageSize, filteredQuestions.length)}</span> trên tổng số <span className="font-bold text-slate-900">{filteredQuestions.length}</span> câu hỏi
            </span>

            <div className="flex items-center gap-1.5">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="h-8 px-2.5 rounded-none border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer gap-1"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Trước</span>
              </Button>

              <div className="flex items-center px-2 font-mono font-bold text-slate-800">
                {currentPage} / {totalPages}
              </div>

              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage >= totalPages}
                className="h-8 px-2.5 rounded-none border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer gap-1"
              >
                <span>Sau</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </Card>
      )}

      <Dialog open={showAddModal} onOpenChange={setShowAddModal}>
        <DialogContent className="sm:max-w-2xl rounded-3xl p-6 sm:p-8 bg-white border border-slate-200 shadow-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader className="text-left space-y-1.5 pb-2">
            <DialogTitle className="text-xl font-bold text-slate-900">
              Thêm Câu hỏi mới vào Ngân hàng
            </DialogTitle>
            <DialogDescription className="text-xs sm:text-sm text-slate-500">
              Soạn thảo câu hỏi trắc nghiệm hoặc tự luận ngắn theo đúng chuẩn khảo thí y khoa.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreate} className="space-y-5 pt-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="qcode" className="text-xs font-bold text-slate-700">Mã câu hỏi (Code)</Label>
                <Input
                  id="qcode"
                  required
                  placeholder="Ví dụ: MCQ_TIM_MACH_01"
                  value={formCode}
                  onChange={(e) => setFormCode(e.target.value)}
                  className="rounded-xl h-10 border-slate-200 text-sm font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700">Định dạng câu hỏi</Label>
                <Select
                  value={formType}
                  onValueChange={(val) => setFormType((val as "MCQ" | "SA") || "MCQ")}
                >
                  <SelectTrigger className="w-full rounded-xl h-10 border-slate-200 text-sm">
                    <SelectValue placeholder="Chọn định dạng" />
                  </SelectTrigger>
                  <SelectContent className="w-[var(--anchor-width)] min-w-[240px] rounded-xl bg-white shadow-lg border border-slate-200">
                    <SelectItem value="MCQ">Trắc nghiệm chọn 1 đáp án (MCQ)</SelectItem>
                    <SelectItem value="SA">Tự luận ngắn (Short Answer)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="qstem" className="text-xs font-bold text-slate-700">Nội dung dẫn câu hỏi (Stem)</Label>
              <Textarea
                id="qstem"
                required
                rows={4}
                placeholder="Ví dụ: Theo hướng dẫn của ESC về tăng huyết áp, mục tiêu huyết áp tâm thu khuyến cáo..."
                value={formStem}
                onChange={(e) => setFormStem(e.target.value)}
                className="rounded-xl border-slate-200 text-sm resize-y leading-relaxed"
              />
            </div>

            {formType === "MCQ" && (
              <div className="space-y-3 pt-3 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-bold text-slate-700">4 Phương án lựa chọn</Label>
                  <span className="text-xs text-blue-600 font-medium">Chọn nút tròn tương ứng với đáp án đúng</span>
                </div>

                <div className="space-y-2.5">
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
                          className="h-4 w-4 text-blue-600"
                        />
                        <span>{item.key}</span>
                      </label>
                      <Input
                        required
                        placeholder={`Nội dung đáp án ${item.key}...`}
                        value={item.val}
                        onChange={(e) => item.setVal(e.target.value)}
                        className={`rounded-xl h-10 border-slate-200 text-sm ${
                          formCorrectKey === item.key ? "border-emerald-400 bg-emerald-50/40" : ""
                        }`}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {formType === "SA" && (
              <div className="space-y-4 pt-3 border-t border-slate-100">
                <div className="space-y-1.5">
                  <Label htmlFor="qref" className="text-xs font-bold text-slate-700">
                    Đáp án chuẩn toàn văn (Reference Answer)
                  </Label>
                  <Textarea
                    id="qref"
                    rows={3}
                    placeholder="Trình bày đáp án mẫu đầy đủ của giảng viên..."
                    value={formReferenceAnswer}
                    onChange={(e) => setFormReferenceAnswer(e.target.value)}
                    className="rounded-xl border-slate-200 text-sm resize-y leading-relaxed"
                  />
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <Label className="text-xs font-bold text-slate-700 block">
                        Bộ tiêu chí chấm tự luận (Sentence Transformer Answer Points)
                      </Label>
                      <span className="text-[11px] text-slate-500">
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
                      className="rounded-xl text-xs h-8 px-3 border-blue-200 text-blue-700 hover:bg-blue-50"
                    >
                      + Thêm tiêu chí
                    </Button>
                  </div>

                  <div className="space-y-2.5">
                    {formAnswerPoints.map((pt, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-700">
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
                              className="text-xs text-red-500 hover:underline cursor-pointer"
                            >
                              Xóa
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                          <div className="sm:col-span-7">
                            <Input
                              required
                              placeholder="Mô tả ý cần đạt (Ví dụ: Nhận diện toan chuyển hóa nặng)"
                              value={pt.description}
                              onChange={(e) => {
                                const val = e.target.value;
                                setFormAnswerPoints((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, description: val } : item
                                  )
                                );
                              }}
                              className="rounded-xl h-9 text-xs border-slate-200 bg-white"
                            />
                          </div>
                          <div className="sm:col-span-4">
                            <Input
                              required
                              placeholder="Từ khóa, cách nhau dấu phẩy (toan chuyển hóa, pH thấp)"
                              value={pt.accepted_answer}
                              onChange={(e) => {
                                const val = e.target.value;
                                setFormAnswerPoints((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, accepted_answer: val } : item
                                  )
                                );
                              }}
                              className="rounded-xl h-9 text-xs border-slate-200 bg-white font-mono"
                            />
                          </div>
                          <div className="sm:col-span-1">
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
                              className="rounded-xl h-9 text-xs border-slate-200 bg-white text-center"
                              title="Hệ số trọng số (Weight)"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <DialogFooter className="pt-4 border-t border-slate-100 flex flex-row items-center justify-end gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowAddModal(false)}
                className="rounded-xl h-10 px-5 text-sm font-medium border-slate-200"
              >
                Hủy bỏ
              </Button>
              <Button
                type="submit"
                disabled={creating}
                className="rounded-xl h-10 px-6 text-sm font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-none cursor-pointer"
              >
                {creating ? "Đang lưu..." : "Lưu vào ngân hàng"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import {
  fetchAdminTests,
  createAdminTest,
  updateAdminTest,
  deleteAdminTest,
  fetchAdminQuestions,
} from "../services/admin.api";
import { AdminTestItem, AdminQuestionItem } from "../types/admin.types";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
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
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Spinner } from "@/components/common/Spinner";
import {
  Plus,
  Trash2,
  Edit2,
  Search,
  Layers,
  ChevronLeft,
  ChevronRight,
  Clock,
  CheckCircle2,
} from "lucide-react";

export function TestManagement() {
  const [tests, setTests] = useState<AdminTestItem[]>([]);
  const [allQuestions, setAllQuestions] = useState<AdminQuestionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editingTest, setEditingTest] = useState<AdminTestItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminTestItem | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  const [formCode, setFormCode] = useState("");
  const [formTitle, setFormTitle] = useState("");
  const [formTopicCode, setFormTopicCode] = useState("");
  const [formTopicName, setFormTopicName] = useState("");
  const [formDurationMinutes, setFormDurationMinutes] = useState(15);
  const [formSelectedQuestionIds, setFormSelectedQuestionIds] = useState<string[]>([]);
  const [formQuestionSearch, setFormQuestionSearch] = useState("");

  const loadData = async () => {
    try {
      setLoading(true);
      const [resTests, resQuestions] = await Promise.all([
        fetchAdminTests(100),
        fetchAdminQuestions(100),
      ]);
      setTests(resTests.items || []);
      setAllQuestions(resQuestions.items || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const resetForm = () => {
    setEditingTest(null);
    setFormCode("");
    setFormTitle("");
    setFormTopicCode("");
    setFormTopicName("");
    setFormDurationMinutes(15);
    setFormSelectedQuestionIds([]);
    setFormQuestionSearch("");
  };

  const handleOpenCreate = () => {
    resetForm();
    setShowModal(true);
  };

  const handleOpenEdit = (t: AdminTestItem) => {
    setEditingTest(t);
    setFormCode(t.code);
    setFormTitle(t.title);
    setFormTopicCode(t.topic_code);
    setFormTopicName(t.topic_name);
    setFormDurationMinutes(
      t.time_limit_seconds ? Math.round(t.time_limit_seconds / 60) : 15
    );
    setFormSelectedQuestionIds(t.questions.map((q) => q.question_id));
    setFormQuestionSearch("");
    setShowModal(true);
  };

  const handleToggleQuestion = (id: string) => {
    setFormSelectedQuestionIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formCode.trim() || !formTitle.trim() || !formTopicCode.trim()) return;
    if (formSelectedQuestionIds.length === 0) {
      alert("Vui lòng chọn ít nhất 1 câu hỏi vào đề thi.");
      return;
    }

    setSaving(true);
    try {
      const questionsPayload = formSelectedQuestionIds.map((qid) => ({
        question_id: qid,
        max_score: 1.0,
      }));

      const payload = {
        code: formCode.trim(),
        title: formTitle.trim(),
        topic_code: formTopicCode.trim(),
        topic_name: formTopicName.trim() || formTopicCode.trim(),
        questions: questionsPayload,
        time_limit_seconds: formDurationMinutes * 60,
        is_active: true,
      };

      if (editingTest) {
        const updated = await updateAdminTest(editingTest.id, {
          ...payload,
          expected_version: editingTest.version,
        });
        setTests((prev) =>
          prev.map((t) => (t.id === editingTest.id ? updated : t))
        );
      } else {
        const created = await createAdminTest(payload);
        setTests((prev) => [created, ...prev]);
      }

      setShowModal(false);
      resetForm();
    } catch (err: any) {
      alert(err.message || "Lỗi lưu đề thi");
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteAdminTest(deleteTarget.id);
      setTests((prev) => prev.filter((t) => t.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch {
      //
    }
  };

  const filteredTests = tests.filter((t) => {
    const q = searchQuery.toLowerCase();
    return (
      t.code.toLowerCase().includes(q) ||
      t.title.toLowerCase().includes(q) ||
      t.topic_name.toLowerCase().includes(q) ||
      t.topic_code.toLowerCase().includes(q)
    );
  });

  const totalPages = Math.ceil(filteredTests.length / pageSize) || 1;
  const paginatedTests = filteredTests.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  const modalFilteredQuestions = allQuestions.filter((q) => {
    const search = formQuestionSearch.toLowerCase();
    return (
      q.code.toLowerCase().includes(search) ||
      q.content.stem.toLowerCase().includes(search)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Quản lý Đề thi Khảo thí
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Danh mục các đề thi lý thuyết được kích hoạt cho các kỳ thi thử và lượng giá định kỳ
          </p>
        </div>

        <Button
          onClick={handleOpenCreate}
          className="bg-[#0A3268] hover:bg-blue-800 text-white rounded-none h-11 px-5 font-bold text-sm shadow-sm gap-2 shrink-0 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>Tạo đề thi mới</span>
        </Button>
      </div>

      <Card className="rounded-none border-slate-200/80 bg-white shadow-xs p-4">
        <div className="relative w-full">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input
            placeholder="Tìm kiếm theo mã đề, tên đề thi hoặc tên chuyên đề..."
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            className="pl-10 h-11 rounded-none text-sm border-slate-200 focus-visible:ring-[#0A3268]"
          />
        </div>
      </Card>

      {loading ? (
        <div className="py-20 flex justify-center">
          <Spinner text="Đang tải danh sách đề thi..." />
        </div>
      ) : filteredTests.length === 0 ? (
        <Card className="rounded-none border-dashed border-slate-200 p-12 text-center bg-white">
          <Layers className="h-12 w-12 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-800">Không tìm thấy đề thi</h3>
          <p className="text-sm text-slate-500 mt-1">
            Chưa có đề thi nào khớp với bộ lọc tìm kiếm hiện tại.
          </p>
        </Card>
      ) : (
        <Card className="rounded-none border-slate-200 bg-white shadow-none overflow-hidden">
          <div className="overflow-x-auto">
            <Table className="w-full table-fixed">
              <TableHeader className="bg-slate-50 border-b border-slate-200">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-44 text-sm font-bold text-slate-800 uppercase tracking-wider py-4">
                    Mã đề
                  </TableHead>
                  <TableHead className="text-sm font-bold text-slate-800 uppercase tracking-wider py-4">
                    Tên đề thi & Chuyên đề
                  </TableHead>
                  <TableHead className="w-36 text-sm font-bold text-slate-800 uppercase tracking-wider text-center py-4">
                    Số lượng câu
                  </TableHead>
                  <TableHead className="w-36 text-sm font-bold text-slate-800 uppercase tracking-wider text-center py-4">
                    Thời lượng
                  </TableHead>
                  <TableHead className="w-36 text-sm font-bold text-slate-800 uppercase tracking-wider text-center py-4">
                    Trạng thái
                  </TableHead>
                  <TableHead className="w-28 text-right text-sm font-bold text-slate-800 uppercase tracking-wider py-4">
                    Thao tác
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-slate-100">
                {paginatedTests.map((t) => (
                  <TableRow key={t.id} className="hover:bg-slate-50/70 transition-colors">
                    <TableCell className="font-mono font-bold text-blue-800 text-sm align-top py-4">
                      {t.code}
                    </TableCell>
                    <TableCell className="space-y-1 align-top py-4">
                      <p className="text-sm font-bold text-slate-900 leading-snug break-words">
                        {t.title}
                      </p>
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        <span className="text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-none inline-block">
                          {t.topic_name || t.topic_code}
                        </span>
                        <span className="text-xs font-mono text-slate-500 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded-none">
                          {t.topic_code}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="text-center align-top py-4">
                      <span className="font-bold text-sm text-slate-800">
                        {t.questions.length}
                      </span>
                      <span className="text-xs text-slate-400 font-normal ml-1">câu</span>
                    </TableCell>
                    <TableCell className="text-center font-medium text-sm text-slate-700 align-top py-4">
                      {t.time_limit_seconds ? Math.round(t.time_limit_seconds / 60) : 15} phút
                    </TableCell>
                    <TableCell className="text-center align-top py-4">
                      {t.is_active ? (
                        <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 text-xs font-bold rounded-none py-0.5 px-2.5">
                          Đang mở thi
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-slate-500 text-xs font-medium rounded-none py-0.5 px-2.5">
                          Đã đóng
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right align-top py-4">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleOpenEdit(t)}
                          className="h-9 w-9 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-none cursor-pointer"
                          title="Chỉnh sửa đề thi"
                        >
                          <Edit2 className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setDeleteTarget(t)}
                          className="h-9 w-9 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-none cursor-pointer"
                          title="Xóa đề thi"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="px-5 py-4 bg-slate-50/70 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-sm">
            <span className="text-slate-600 font-medium">
              Hiển thị{" "}
              <span className="font-bold text-slate-900">
                {filteredTests.length === 0 ? 0 : (currentPage - 1) * pageSize + 1}
              </span>{" "}
              –{" "}
              <span className="font-bold text-slate-900">
                {Math.min(currentPage * pageSize, filteredTests.length)}
              </span>{" "}
              trên tổng số{" "}
              <span className="font-bold text-slate-900">{filteredTests.length}</span> đề thi
            </span>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="h-9 px-3 rounded-none border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer gap-1.5 text-xs font-semibold"
              >
                <ChevronLeft className="h-4 w-4" />
                <span>Trước</span>
              </Button>

              <div className="flex items-center px-2 font-mono font-bold text-slate-800 text-sm">
                {currentPage} / {totalPages}
              </div>

              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage >= totalPages}
                className="h-9 px-3 rounded-none border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer gap-1.5 text-xs font-semibold"
              >
                <span>Sau</span>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </Card>
      )}

      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent className="sm:max-w-3xl rounded-none p-6 sm:p-8 bg-white border border-slate-200 shadow-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader className="text-left space-y-1.5 pb-2 border-b border-slate-100">
            <DialogTitle className="text-xl font-bold text-slate-900">
              {editingTest ? "Chỉnh sửa Đề thi Khảo thí" : "Tạo Đề thi mới"}
            </DialogTitle>
            <DialogDescription className="text-xs sm:text-sm text-slate-500">
              {editingTest
                ? `Cập nhật tiêu đề, thời lượng và danh sách câu hỏi trong đề ${editingTest.code}`
                : "Thiết lập thông tin đề thi lý thuyết và lựa chọn các câu hỏi từ ngân hàng khảo thí."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-5 pt-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="tcode" className="text-xs font-bold text-slate-700">Mã đề thi (Code)</Label>
                <Input
                  id="tcode"
                  required
                  placeholder="Ví dụ: TEST_TIM_MACH_01"
                  value={formCode}
                  onChange={(e) => setFormCode(e.target.value)}
                  className="rounded-none h-10 border-slate-200 text-sm font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ttitle" className="text-xs font-bold text-slate-700">Tên đề thi</Label>
                <Input
                  id="ttitle"
                  required
                  placeholder="Ví dụ: Đề thi khảo thí Tim mạch học nâng cao"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  className="rounded-none h-10 border-slate-200 text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ttopiccode" className="text-xs font-bold text-slate-700">Mã chuyên đề (Topic Code)</Label>
                <Input
                  id="ttopiccode"
                  required
                  placeholder="Ví dụ: RESP-T0016"
                  value={formTopicCode}
                  onChange={(e) => setFormTopicCode(e.target.value)}
                  className="rounded-none h-10 border-slate-200 text-sm font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ttopicname" className="text-xs font-bold text-slate-700">Tên chuyên đề (Tùy chọn)</Label>
                <Input
                  id="ttopicname"
                  placeholder="Ví dụ: Bệnh phổi tắc nghẽn mạn tính"
                  value={formTopicName}
                  onChange={(e) => setFormTopicName(e.target.value)}
                  className="rounded-none h-10 border-slate-200 text-sm"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="tduration" className="text-xs font-bold text-slate-700">Thời lượng làm bài (phút)</Label>
                <Input
                  id="tduration"
                  type="number"
                  min="1"
                  max="120"
                  required
                  value={formDurationMinutes}
                  onChange={(e) => setFormDurationMinutes(Number(e.target.value) || 15)}
                  className="rounded-none h-10 border-slate-200 text-sm max-w-xs"
                />
              </div>
            </div>

            <div className="space-y-3 pt-3 border-t border-slate-100">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <Label className="text-xs font-bold text-slate-700 block">
                    Chọn câu hỏi vào đề thi ({formSelectedQuestionIds.length} câu đã chọn)
                  </Label>
                  <span className="text-[11px] text-slate-500">
                    Tích chọn các câu hỏi MCQ hoặc tự luận ngắn từ ngân hàng để đưa vào đề thi này
                  </span>
                </div>
                <Input
                  placeholder="Tìm câu hỏi..."
                  value={formQuestionSearch}
                  onChange={(e) => setFormQuestionSearch(e.target.value)}
                  className="rounded-none h-8 text-xs border-slate-200 w-full sm:w-56"
                />
              </div>

              <div className="max-h-60 overflow-y-auto border border-slate-200 divide-y divide-slate-100 bg-white">
                {modalFilteredQuestions.length === 0 ? (
                  <div className="p-4 text-center text-xs text-slate-400">
                    Không tìm thấy câu hỏi nào phù hợp.
                  </div>
                ) : (
                  modalFilteredQuestions.map((q) => {
                    const isChecked = formSelectedQuestionIds.includes(q.id);
                    return (
                      <div
                        key={q.id}
                        onClick={() => handleToggleQuestion(q.id)}
                        className={`p-3 flex items-start gap-3 cursor-pointer transition-colors text-xs ${
                          isChecked ? "bg-blue-50/80 font-medium" : "hover:bg-slate-50"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {}}
                          className="mt-0.5 h-4 w-4 rounded-none text-blue-600 cursor-pointer shrink-0"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-blue-700">{q.code}</span>
                            <Badge
                              variant="secondary"
                              className="text-[10px] font-bold py-0 px-1.5 rounded-none border border-slate-200"
                            >
                              {q.content.type}
                            </Badge>
                          </div>
                          <p className="text-slate-800 line-clamp-2 leading-relaxed">
                            {q.content.stem}
                          </p>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <DialogFooter className="pt-4 border-t border-slate-100 flex flex-row items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowModal(false)}
                className="rounded-none text-xs h-9 px-4 cursor-pointer"
              >
                Hủy bỏ
              </Button>
              <Button
                type="submit"
                disabled={saving}
                className="rounded-none bg-[#0A3268] hover:bg-blue-800 text-white text-xs font-bold h-9 px-5 cursor-pointer disabled:opacity-50"
              >
                {saving ? "Đang lưu..." : editingTest ? "Cập nhật đề thi" : "Lưu đề thi"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Shadcn Alert Dialog Confirm Delete */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent className="rounded-none border border-slate-200 bg-white p-6 shadow-xl max-w-md">
          <AlertDialogHeader className="space-y-2">
            <AlertDialogTitle className="text-base font-bold text-slate-900">
              Xác nhận xóa đề thi khảo thí?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-slate-500 leading-relaxed">
              Bạn có chắc chắn muốn xóa đề thi{" "}
              <span className="font-mono font-bold text-slate-800">{deleteTarget?.code}</span> khỏi hệ thống? Thao tác này không thể hoàn tác.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="pt-4 border-t border-slate-100 flex items-center justify-end gap-2">
            <AlertDialogCancel className="rounded-none text-xs h-9 px-4 cursor-pointer">
              Hủy bỏ
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              className="rounded-none bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold h-9 px-4 cursor-pointer"
            >
              Xóa đề thi
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

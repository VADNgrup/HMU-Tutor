"use client";

import { useEffect, useState } from "react";
import { fetchAdminClasses, createAdminClass, toggleClassActive, fetchClassLearningPaths } from "../services/admin.api";
import { AdminClassItem, ClassPathAggregateResponse } from "../types/admin.types";
import { notifyAdminError, notifyAdminSuccess } from "../utils/admin-error";
import { Card, CardContent } from "@/components/ui/card";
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
import { Spinner } from "@/components/common/Spinner";
import { Plus, GraduationCap, Users, Eye, Compass, BookOpen, Lock, Unlock } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
  TooltipProvider,
} from "@/components/ui/tooltip";
import { fetchClassSessions, fetchSessionInteractions, fetchSessionResult } from "@/features/minicex/services/mini-cex.api";
import { CASessionDetailResponse, CAInteractionItem, CAResultResponse } from "@/features/minicex/types/mini-cex.types";
import { TeacherReviewModal } from "@/features/minicex/components/TeacherReviewModal";

export function ClassManagement() {
  const [classes, setClasses] = useState<AdminClassItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState("");
  const [year, setYear] = useState("2025 - 2026");
  const [specialty, setSpecialty] = useState("RESP");
  const [creating, setCreating] = useState(false);

  const [selectedClass, setSelectedClass] = useState<AdminClassItem | null>(null);
  const [classSessions, setClassSessions] = useState<CASessionDetailResponse[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [reviewSession, setReviewSession] = useState<CASessionDetailResponse | null>(null);
  const [reviewResult, setReviewResult] = useState<CAResultResponse | null>(null);
  const [reviewInteractions, setReviewInteractions] = useState<CAInteractionItem[]>([]);

  const [pathModalOpen, setPathModalOpen] = useState(false);
  const [pathClass, setPathClass] = useState<AdminClassItem | null>(null);
  const [classPathsData, setClassPathsData] = useState<ClassPathAggregateResponse | null>(null);
  const [loadingPaths, setLoadingPaths] = useState(false);

  const loadData = async () => {
    try {
      setLoading(true);
      const res = await fetchAdminClasses(50);
      setClasses(res.classes || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    try {
      await createAdminClass({
        name: name.trim(),
        academic_year: year,
        specialty_code: specialty,
      });
      setName("");
      setShowAdd(false);
      notifyAdminSuccess("Tạo lớp học thành công");
      await loadData();
    } catch (err: unknown) {
      notifyAdminError(err, "Không thể tạo lớp học");
    } finally {
      setCreating(false);
    }
  };

  const handleToggle = async (classId: string) => {
    try {
      await toggleClassActive(classId);
      notifyAdminSuccess("Đã cập nhật trạng thái lớp học");
      await loadData();
    } catch (err: unknown) {
      notifyAdminError(err, "Không thể cập nhật trạng thái lớp học");
    }
  };

  const handleOpenClassSessions = async (cls: AdminClassItem) => {
    setSelectedClass(cls);
    setLoadingSessions(true);
    try {
      const sessions = await fetchClassSessions(cls.id);
      setClassSessions(sessions || []);
    } catch (err: unknown) {
      notifyAdminError(err, "Không thể tải danh sách phiên học của lớp");
      setClassSessions([]);
    } finally {
      setLoadingSessions(false);
    }
  };

  const handleOpenClassPaths = async (cls: AdminClassItem) => {
    setPathClass(cls);
    setPathModalOpen(true);
    setLoadingPaths(true);
    try {
      const res = await fetchClassLearningPaths(cls.id);
      setClassPathsData(res);
    } catch (err: unknown) {
      notifyAdminError(err, "Không thể tải tiến trình học tập của lớp");
      setClassPathsData(null);
    } finally {
      setLoadingPaths(false);
    }
  };

  const handleReviewSession = async (sess: CASessionDetailResponse) => {
    setReviewSession(sess);
    try {
      const [res, inter] = await Promise.allSettled([
        fetchSessionResult(sess.id),
        fetchSessionInteractions(sess.id),
      ]);
      setReviewResult(res.status === "fulfilled" ? res.value : null);
      setReviewInteractions(inter.status === "fulfilled" ? inter.value.items || [] : []);
      setReviewModalOpen(true);
    } catch {
      setReviewResult(null);
      setReviewInteractions([]);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Quản lý Lớp học & Đào tạo Nội trú
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Quản lý tổ chức lớp học lâm sàng, niên khóa đào tạo nội trú và phân bổ lộ trình học tập
          </p>
        </div>

        <Button
          onClick={() => setShowAdd(true)}
          className="bg-[#0A3268] hover:bg-blue-800 text-white rounded-none h-11 px-5 font-bold text-sm shadow-none gap-2 shrink-0 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>Tạo lớp học mới</span>
        </Button>
      </div>

      {loading ? (
        <div className="py-20 flex justify-center">
          <Spinner text="Đang tải danh sách lớp học..." />
        </div>
      ) : classes.length === 0 ? (
        <Card className="rounded-none border-dashed border-slate-200 p-12 text-center bg-white">
          <GraduationCap className="h-12 w-12 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-800">Chưa có lớp học nào</h3>
          <p className="text-sm text-slate-500 mt-1">Hãy nhấn nút tạo lớp học mới ở trên.</p>
        </Card>
      ) : (
        <TooltipProvider delay={100}>
          <Card className="rounded-none border-slate-200 bg-white shadow-none overflow-hidden">
            <div className="overflow-x-auto">
              <Table className="w-full">
                <colgroup>
                  <col className="w-14" />
                  <col />
                  <col className="w-44" />
                  <col className="w-36" />
                  <col className="w-32" />
                  <col className="w-36" />
                </colgroup>
                <TableHeader className="bg-slate-50 border-b border-slate-200">
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="w-14 text-center text-xs font-bold text-slate-700 uppercase tracking-wider py-3 px-2">
                      STT
                    </TableHead>
                    <TableHead className="text-xs font-bold text-slate-700 uppercase tracking-wider py-3 px-4">
                      Tên lớp học đào tạo
                    </TableHead>
                    <TableHead className="w-44 text-xs font-bold text-slate-700 uppercase tracking-wider py-3 px-3">
                      Niên khóa
                    </TableHead>
                    <TableHead className="w-36 text-center text-xs font-bold text-slate-700 uppercase tracking-wider py-3 px-2">
                      Học viên
                    </TableHead>
                    <TableHead className="w-32 text-center text-xs font-bold text-slate-700 uppercase tracking-wider py-3 px-2">
                      Trạng thái
                    </TableHead>
                    <TableHead className="w-36 text-center text-xs font-bold text-slate-700 uppercase tracking-wider py-3 px-2">
                      Thao tác
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-slate-100">
                  {classes.map((cls, idx) => (
                    <TableRow key={cls.id} className="hover:bg-slate-50/70 transition-colors">
                      <TableCell className="w-14 text-center align-middle py-3.5 px-2 text-base font-bold text-slate-500 font-mono">
                        {idx + 1}
                      </TableCell>
                      <TableCell className="align-middle py-3.5 px-4 font-bold text-slate-900 text-base">
                        {cls.name}
                      </TableCell>
                      <TableCell className="w-44 align-middle py-3.5 px-3 text-base text-slate-600 font-medium font-mono">
                        {cls.academic_year || "2025 - 2026"}
                      </TableCell>
                      <TableCell className="w-36 text-center align-middle py-3.5 px-2">
                        <span className="font-bold text-base text-slate-800 font-mono">
                          {cls.members?.length || cls.members_count || 0}
                        </span>
                        <span className="text-sm text-slate-500 ml-1">học viên</span>
                      </TableCell>
                      <TableCell className="w-32 text-center align-middle py-3.5 px-2">
                        {cls.is_active ? (
                          <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 text-xs font-bold rounded-none py-0.5 px-2.5">
                            Đang mở
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-slate-500 text-xs font-medium rounded-none py-0.5 px-2.5">
                            Đã đóng
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="w-36 text-center align-middle py-3.5 px-2">
                        <div className="flex items-center justify-center gap-1">
                          <Tooltip>
                            <TooltipTrigger
                              render={
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => handleOpenClassPaths(cls)}
                                  className="h-8 w-8 text-slate-500 hover:text-amber-700 hover:bg-amber-50 rounded-none cursor-pointer"
                                >
                                  <Compass className="h-4 w-4" />
                                </Button>
                              }
                            />
                            <TooltipContent side="top">Lộ trình học tập</TooltipContent>
                          </Tooltip>

                          <Tooltip>
                            <TooltipTrigger
                              render={
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => handleOpenClassSessions(cls)}
                                  className="h-8 w-8 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-none cursor-pointer"
                                >
                                  <Eye className="h-4 w-4" />
                                </Button>
                              }
                            />
                            <TooltipContent side="top">Xem bài thi BSNT</TooltipContent>
                          </Tooltip>

                          <Tooltip>
                            <TooltipTrigger
                              render={
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => handleToggle(cls.id)}
                                  className={`h-8 w-8 rounded-none cursor-pointer ${
                                    cls.is_active
                                      ? "text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                                      : "text-slate-400 hover:text-emerald-700 hover:bg-emerald-50"
                                  }`}
                                >
                                  {cls.is_active ? (
                                    <Lock className="h-4 w-4" />
                                  ) : (
                                    <Unlock className="h-4 w-4" />
                                  )}
                                </Button>
                              }
                            />
                            <TooltipContent side="top">
                              {cls.is_active ? "Đóng lớp học" : "Mở lại lớp học"}
                            </TooltipContent>
                          </Tooltip>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </Card>
        </TooltipProvider>
      )}

      <Dialog open={showAdd} onOpenChange={setShowAdd}>
        <DialogContent className="sm:max-w-md rounded-none p-6 sm:p-8 bg-white border border-slate-200 shadow-xl">
          <DialogHeader className="text-left space-y-1.5 pb-2">
            <DialogTitle className="text-xl font-bold text-slate-900">
              Tạo Lớp học Đào tạo mới
            </DialogTitle>
            <DialogDescription className="text-xs sm:text-sm text-slate-500">
              Thiết lập lớp học mới cho sinh viên hoặc bác sĩ nội trú tham gia khảo thí.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreate} className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <Label htmlFor="cname" className="text-xs font-bold text-slate-700">Tên lớp học</Label>
              <Input
                id="cname"
                required
                placeholder="Ví dụ: BSNT Nhi khoa K52"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="rounded-none h-10 border-slate-200 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cyear" className="text-xs font-bold text-slate-700">Niên khóa đào tạo</Label>
              <Input
                id="cyear"
                value={year}
                onChange={(e) => setYear(e.target.value)}
                className="rounded-none h-10 border-slate-200 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-slate-700">Chuyên ngành</Label>
              <Select value={specialty} onValueChange={(val) => setSpecialty(val || "RESP")}>
                <SelectTrigger className="rounded-none h-10 border-slate-200 text-sm bg-white">
                  <SelectValue placeholder="Chọn chuyên khoa" />
                </SelectTrigger>
                <SelectContent className="rounded-none">
                  <SelectItem value="RESP">Hô hấp</SelectItem>
                  <SelectItem value="CARD">Tim mạch</SelectItem>
                  <SelectItem value="ORTHO">Chấn thương chỉnh hình</SelectItem>
                  <SelectItem value="GENERAL">Nội khoa chung</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <DialogFooter className="pt-4 border-t border-slate-100 flex flex-row items-center justify-end gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowAdd(false)}
                className="rounded-none h-10 px-5 text-sm font-medium border-slate-200 cursor-pointer"
              >
                Hủy bỏ
              </Button>
              <Button
                type="submit"
                disabled={creating}
                className="rounded-none h-10 px-6 text-sm font-semibold bg-[#0A3268] hover:bg-blue-800 text-white shadow-none cursor-pointer"
              >
                {creating ? "Đang tạo..." : "Xác nhận tạo lớp"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={selectedClass !== null} onOpenChange={(open) => !open && setSelectedClass(null)}>
        <DialogContent className="sm:max-w-3xl rounded-none p-6 bg-white border border-slate-200 max-h-[85vh] flex flex-col">
          <DialogHeader className="pb-3 border-b border-slate-100">
            <DialogTitle className="text-lg font-bold text-slate-900">
              Danh sách bài khảo thí lâm sàng — {selectedClass?.name}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Giảng viên có thể chọn phiên để xem nhật ký tương tác và phúc khảo chấm lại rubric level cho học viên.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto py-3 space-y-3">
            {loadingSessions ? (
              <Spinner text="Đang tải danh sách bài thi của lớp..." />
            ) : classSessions.length === 0 ? (
              <div className="text-center py-8 text-xs text-slate-400">
                Chưa có học viên nào thực hiện bài thi trong lớp này.
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-xs font-bold text-slate-700">Mã phiên</TableHead>
                    <TableHead className="text-xs font-bold text-slate-700">Loại bài thi</TableHead>
                    <TableHead className="text-xs font-bold text-slate-700">Học viên ID</TableHead>
                    <TableHead className="text-xs font-bold text-slate-700 text-center">Trạng thái</TableHead>
                    <TableHead className="text-xs font-bold text-slate-700 text-right">Thao tác</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {classSessions.map((s) => (
                    <TableRow key={s.id}>
                      <TableCell className="font-mono text-xs font-semibold text-slate-800">
                        {s.code || s.id.slice(-8)}
                      </TableCell>
                      <TableCell>
                        <Badge className="bg-slate-100 text-slate-700 text-[11px] font-bold rounded-none">
                          {s.assessment_type}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-slate-500">
                        {s.learner_id.slice(-6)}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge
                          variant="outline"
                          className={`text-[11px] font-semibold rounded-none ${
                            s.status === "COMPLETED"
                              ? "text-emerald-700 border-emerald-300 bg-emerald-50"
                              : "text-amber-700 border-amber-300 bg-amber-50"
                          }`}
                        >
                          {s.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          onClick={() => handleReviewSession(s)}
                          className="bg-[#0A3268] hover:bg-blue-800 text-white rounded-none text-xs font-semibold h-8 px-3 cursor-pointer"
                        >
                          Xem &amp; Chấm
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={pathModalOpen} onOpenChange={setPathModalOpen}>
        <DialogContent className="sm:max-w-4xl rounded-none p-6 bg-white border border-slate-200 max-h-[85vh] flex flex-col">
          <DialogHeader className="pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Compass className="h-5 w-5 text-amber-600" />
              <DialogTitle className="text-lg font-bold text-slate-900">
                Lộ trình học tập &amp; Năng lực cần cải thiện — {pathClass?.name}
              </DialogTitle>
            </div>
            <DialogDescription className="text-xs text-slate-500">
              Tổng hợp phân tích năng lực tự động theo thuật toán Topic Graph &amp; Năng lực chuẩn (Level &lt; 3).
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto py-3 space-y-4">
            {loadingPaths ? (
              <Spinner text="Đang phân tích lộ trình học tập của lớp..." />
            ) : !classPathsData || classPathsData.profiles_with_paths.length === 0 ? (
              <div className="text-center py-12 text-xs text-slate-400">
                Chưa có dữ liệu lộ trình học tập cho học viên lớp này.
              </div>
            ) : (
              <div className="space-y-4">
                {classPathsData.profiles_with_paths.map((item) => (
                  <div
                    key={item.profile.id}
                    className="p-4 rounded-none border border-slate-200 bg-white space-y-3"
                  >
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                      <div className="flex items-center gap-2.5">
                        <div className="h-8 w-8 rounded-none bg-blue-50 text-blue-700 flex items-center justify-center font-bold text-xs">
                          {item.profile.user_info.full_name?.charAt(0) || "U"}
                        </div>
                        <div>
                          <h4 className="text-xs sm:text-sm font-bold text-slate-900">
                            {item.profile.user_info.full_name}
                          </h4>
                          <span className="text-[11px] text-slate-400 font-mono">
                            ID: {item.profile.user_id.slice(-6)}
                          </span>
                        </div>
                      </div>
                      <Badge variant="outline" className="text-[11px] text-slate-600 rounded-none">
                        {item.current_path?.length || 0} bước đề xuất
                      </Badge>
                    </div>

                    {item.current_path && item.current_path.length > 0 ? (
                      <div className="space-y-2.5">
                        {item.current_path.map((step) => {
                          const content = step.content;
                          return (
                            <div
                              key={step.id || step.step_order}
                              className="p-3 rounded-none bg-slate-50 border border-slate-100 space-y-2 text-xs"
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-bold text-blue-800">
                                  Bước #{step.step_order}: Năng lực {content?.weak_competency?.competency_code || "Chưa xác định"}
                                </span>
                                {content?.weak_topic && (
                                  <Badge className="bg-amber-100 text-amber-900 text-[10px] rounded-none">
                                    Topic yếu: {content.weak_topic.topic_code}
                                  </Badge>
                                )}
                              </div>

                              {content?.theory_tests && content.theory_tests.length > 0 && (
                                <div className="space-y-1">
                                  <span className="text-[11px] font-semibold text-slate-500 block">
                                    Bài thi lý thuyết chỉ định:
                                  </span>
                                  <div className="flex flex-wrap gap-1.5">
                                    {content.theory_tests.map((t) => (
                                      <span key={t.id} className="p-1 px-2 bg-white rounded-none border border-slate-200 text-[11px] text-slate-700 font-medium">
                                        {t.code} - {t.title}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {content?.assessments && content.assessments.length > 0 && (
                                <div className="space-y-1">
                                  <span className="text-[11px] font-semibold text-slate-500 block">
                                    Trạm lâm sàng Mini-CEX / CBD chỉ định:
                                  </span>
                                  <div className="flex flex-wrap gap-1.5">
                                    {content.assessments.map((a) => (
                                      <span key={a.id} className="p-1 px-2 bg-white rounded-none border border-blue-200 text-[11px] text-blue-900 font-medium">
                                        [{a.type?.toUpperCase()}] {a.code} - {a.title}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400 italic">
                        Đã đạt chuẩn các năng lực hiện tại hoặc chưa có bài tập rèn luyện đề xuất.
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Teacher Re-evaluation Modal */}
      {reviewSession && (
        <TeacherReviewModal
          open={reviewModalOpen}
          onOpenChange={setReviewModalOpen}
          session={reviewSession}
          result={reviewResult}
          interactions={reviewInteractions}
          onResultUpdated={(up) => setReviewResult(up)}
        />
      )}
    </div>
  );
}

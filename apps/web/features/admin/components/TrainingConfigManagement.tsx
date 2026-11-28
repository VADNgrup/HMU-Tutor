"use client";

import { useEffect, useState } from "react";
import { Plus, Eye, Edit2, Trash2, Copy, CheckCircle2, Archive, Search, RefreshCw, ChevronLeft, ChevronRight, MoreHorizontal, ArrowLeft } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Table, TableHeader, TableHead, TableBody, TableRow, TableCell } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from "@/components/ui/alert-dialog";
import { Tooltip, TooltipProvider, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";
import { Spinner } from "@/components/common/Spinner";
import { listTrainingItems, getTrainingItem, deleteTrainingItem, allTrainingItems, saveTrainingItem, trainingContent, type TrainingKind, type TrainingItem } from "../services/training.api";
import { copyTrainingTreeVersion, updateContentStatus, fetchAdminSpecialties } from "../services/admin.api";
import { notifyAdminError, notifyAdminSuccess } from "../utils/admin-error";
import { formatSpecialtyName } from "@/lib/utils";
import { TrainingConfigForm } from "./TrainingConfigForm";

const labels = {
  framework: "Khung năng lực BSNT",
  curriculum: "Khung chương trình BSNT",
  topic: "Chủ đề / Bài học đào tạo",
};

const statuses = { DRAFT: "Bản nháp", PUBLISHED: "Đã ban hành", ARCHIVED: "Đã lưu trữ" };

export function TrainingConfigManagement({
  kind,
  onChanged,
  createTrigger,
  refreshTrigger,
  hideHeader = false,
}: {
  kind: TrainingKind;
  onChanged?: () => void;
  createTrigger?: number;
  refreshTrigger?: number;
  hideHeader?: boolean;
}) {
  const [items, setItems] = useState<TrainingItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [specialty, setSpecialty] = useState("");
  const [specialties, setSpecialties] = useState<{ code: string; name: string }[]>([]);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [modal, setModal] = useState<{ mode: "create" | "view" | "edit"; item?: TrainingItem } | null>(null);
  const [deleting, setDeleting] = useState<TrainingItem | null>(null);
  const pageSize = 10;
  const pages = Math.max(1, Math.ceil(total / pageSize));

  useEffect(() => {
    if (createTrigger && createTrigger > 0) {
      setModal({ mode: "create" });
    }
  }, [createTrigger]);

  useEffect(() => {
    if (refreshTrigger && refreshTrigger > 0) {
      setRevision((v) => v + 1);
    }
  }, [refreshTrigger]);

  useEffect(() => {
    let cancelled = false;
    fetchAdminSpecialties().then(items => { if (!cancelled) setSpecialties(items); })
      .catch(err => { if (!cancelled) notifyAdminError(err, "Không tải được bộ lọc chuyên ngành"); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true); setError("");
      try {
        const query = new URLSearchParams({ q: search, limit: String(pageSize), offset: String((page - 1) * pageSize) });
        if (kind === "topic" && specialty) query.set("specialty_code", specialty);
        const result = await listTrainingItems(kind, query);
        if (!cancelled) { setItems(result.items); setTotal(result.total); const last = Math.max(1, Math.ceil(result.total / pageSize)); if (page > last) setPage(last); }
      } catch (err) { if (!cancelled) { setItems([]); setTotal(0); setError(err instanceof Error ? err.message : "Không tải được danh sách."); } }
      finally { if (!cancelled) setLoading(false); }
    }, 200);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [kind, page, search, specialty, revision]);

  useEffect(() => {
    return () => {
      setModal(null);
    };
  }, []);

  function changed() { setRevision(value => value + 1); onChanged?.(); }

  async function openItem(item: TrainingItem, mode: "view" | "edit") {
    if (mode === "edit" && "status" in item && item.status !== "DRAFT") { await copyItem(item); return; }
    setBusy(true);
    try { setModal({ mode, item: await getTrainingItem(kind, item.id) }); }
    catch (err) { notifyAdminError(err, "Không tải được chi tiết"); }
    finally { setBusy(false); }
  }

  async function copyItem(item: TrainingItem) {
    setBusy(true);
    try {
      let copy: TrainingItem;
      if (kind === "curriculum") {
        const source = await getTrainingItem(kind, item.id);
        const content = trainingContent(source);
        if (!("courses" in content)) throw new Error("Cấu hình chương trình không hợp lệ.");
        const versions = await allTrainingItems(kind, { q: source.code });
        const version = Math.max(content.version, ...versions.filter(row => row.code === source.code && "version" in row).map(row => "version" in row ? row.version : 0)) + 1;
        copy = await saveTrainingItem(kind, { ...content, version });
      } else {
        let payload = {};
        if (kind === "topic") {
          const siblings = await allTrainingItems(kind, { q: item.code });
          let number = 1;
          while (siblings.some(row => row.code === `${item.code}-COPY-${number}`)) number += 1;
          payload = { code: `${item.code}-COPY-${number}` };
        }
        const result = await copyTrainingTreeVersion(kind, item.id, payload);
        copy = await getTrainingItem(kind, (result as { id: string }).id);
      }
      setPage(1); setSearch(""); setItems(previous => [copy, ...previous].slice(0, pageSize)); setTotal(value => value + 1);
      setModal({ mode: "edit", item: copy }); changed(); notifyAdminSuccess("Đã tạo bản sao thành công");
    } catch (err) { notifyAdminError(err, "Không thể tạo bản sao"); }
    finally { setBusy(false); }
  }

  async function setStatus(item: TrainingItem) {
    if (kind === "curriculum" || !("status" in item)) return;
    setBusy(true);
    try { await updateContentStatus(kind, item.id, item.status === "PUBLISHED" ? "ARCHIVED" : "PUBLISHED"); changed(); notifyAdminSuccess("Đã cập nhật trạng thái"); }
    catch (err) { notifyAdminError(err, "Không thể cập nhật trạng thái"); }
    finally { setBusy(false); }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setBusy(true);
    try {
      if (kind === "topic") {
        const curricula = await allTrainingItems("curriculum");
        if (curricula.some(item => "courses" in item && item.courses.some(course => course.topic_codes.includes(deleting.code)))) {
          throw new Error("Bài học đang được sử dụng trong chương trình đào tạo. Hãy gỡ bài học khỏi học phần trước khi xóa.");
        }
      }
      await deleteTrainingItem(kind, deleting.id); setDeleting(null); changed(); notifyAdminSuccess("Đã xóa thành công");
    }
    catch (err) { notifyAdminError(err, "Không thể xóa"); }
    finally { setBusy(false); }
  }

  function action(label: string, Icon: typeof Eye, onClick: () => void, color = "text-slate-500 hover:text-[#0A3268] hover:bg-slate-100") {
    return (
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              variant="ghost"
              size="icon"
              aria-label={label}
              disabled={busy}
              onClick={onClick}
              className={`h-8 w-8 rounded-none cursor-pointer ${color}`}
            >
              <Icon className="h-4 w-4" />
            </Button>
          }
        />
        <TooltipContent>{label}</TooltipContent>
      </Tooltip>
    );
  }

  if (modal) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 pb-4">
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setModal(null)}
              className="h-9 px-3 rounded-none border-slate-300 text-slate-700 hover:bg-slate-100 flex items-center gap-1.5 cursor-pointer font-medium"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Quay lại danh sách</span>
            </Button>
            <div>
              <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
                {modal.mode === "view" ? "Chi tiết" : modal.mode === "edit" ? "Chỉnh sửa" : "Thêm mới"} — {labels[kind]}
              </h2>
              <p className="text-xs text-slate-500">
                {kind === "framework"
                  ? "Cấu hình chuẩn đầu ra y khoa theo các miền năng lực và mốc đánh giá."
                  : kind === "curriculum"
                  ? "Cấu hình các học phần và chọn bài học từ danh mục bài học đào tạo."
                  : "Thông tin bài học/chuyên đề và liên kết chuẩn đầu ra năng lực tương ứng."}
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setModal(null)}
            className="text-xs text-slate-500 hover:text-slate-800 self-start sm:self-auto cursor-pointer"
          >
            Đóng biểu mẫu
          </Button>
        </div>

        <Card className="rounded-none border-slate-200 bg-white p-6 sm:p-8 shadow-xs">
          <TrainingConfigForm
            key={`${modal.mode}-${modal.item?.id || "new"}`}
            kind={kind}
            item={modal.item}
            readOnly={modal.mode === "view"}
            topicRevision={0}
            onSaved={() => {
              setModal(null);
              changed();
            }}
            onClose={() => setModal(null)}
          />
        </Card>
      </div>
    );
  }

  return (
    <TooltipProvider delay={100}>
      <div className="space-y-6">
        {!hideHeader && (
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-xl font-extrabold tracking-tight text-slate-900">
                {labels[kind]}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {kind === "framework"
                  ? "Quản lý khung chuẩn đầu ra, miền năng lực, năng lực và các mốc đánh giá."
                  : kind === "curriculum"
                  ? "Quản lý chương trình đào tạo theo năm học và ghép các chuyên đề vào học phần."
                  : "Quản lý danh mục bài học, chuyên đề đào tạo và liên kết tới chuẩn đầu ra."}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                variant="outline"
                className="h-11 rounded-none border-slate-200 px-5 text-sm font-semibold gap-2 hover:bg-slate-50 cursor-pointer"
                disabled={loading || busy}
                onClick={() => setRevision((value) => value + 1)}
              >
                <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                Làm mới danh sách
              </Button>
              <Button
                className="h-11 rounded-none bg-[#0A3268] px-5 font-bold hover:bg-blue-800 text-white text-sm shadow-sm gap-2 shrink-0 cursor-pointer"
                disabled={busy}
                onClick={() => setModal({ mode: "create" })}
              >
                <Plus className="h-4 w-4" />
                Thêm mới
              </Button>
            </div>
          </div>
        )}

        <Card className="rounded-none border-slate-200/80 bg-white p-4 shadow-xs">
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                className="h-10 rounded-none border-slate-200 pl-10 text-sm focus-visible:ring-[#0A3268]"
                aria-label="Tìm kiếm đào tạo"
                placeholder={
                  kind === "topic"
                    ? "Tìm bài học / chuyên đề theo tên..."
                    : "Tìm kiếm theo tên cấu hình đào tạo..."
                }
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                  setLoading(true);
                }}
              />
            </div>
            {kind === "topic" && (
              <select
                aria-label="Lọc chủ đề theo chuyên ngành"
                className="h-10 rounded-none border border-slate-200 bg-white px-3 text-sm sm:w-64 focus:outline-none focus:ring-1 focus:ring-[#0A3268]"
                value={specialty}
                onChange={(e) => {
                  setSpecialty(e.target.value);
                  setPage(1);
                  setLoading(true);
                }}
              >
                <option value="">Tất cả chuyên ngành</option>
                {specialties.map((item) => (
                  <option key={item.code} value={item.code}>
                    {item.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        </Card>

        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

        {loading ? (
          <div className="flex justify-center py-20">
            <Spinner text="Đang tải dữ liệu đào tạo..." />
          </div>
        ) : (
          <Card className="overflow-hidden rounded-none border-slate-200 bg-white shadow-none">
            <div className="overflow-x-auto">
              <Table className="w-full">
                <TableHeader className="border-b border-slate-200 bg-slate-50">
                  <TableRow>
                    {[
                      { title: "STT", cls: "w-16 text-center px-3 py-3.5 text-sm font-bold uppercase tracking-wider text-slate-800" },
                      { title: kind === "topic" ? "Tên bài học / Chuyên đề" : "Tên cấu hình đào tạo", cls: "px-4 py-3.5 text-sm font-bold uppercase tracking-wider text-slate-800" },
                      { title: "Chuyên ngành", cls: "w-48 px-3 py-3.5 text-sm font-bold uppercase tracking-wider text-slate-800" },
                      { title: "Phiên bản", cls: "w-28 text-center px-3 py-3.5 text-sm font-bold uppercase tracking-wider text-slate-800" },
                      { title: "Trạng thái", cls: "w-36 text-center px-3 py-3.5 text-sm font-bold uppercase tracking-wider text-slate-800" },
                      { title: "Thao tác", cls: "w-20 text-center px-3 py-3.5 text-sm font-bold uppercase tracking-wider text-slate-800" },
                    ].map((col) => (
                      <TableHead
                        key={col.title}
                        className={col.cls}
                      >
                        {col.title}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-slate-100">
                  {!items.length && (
                    <TableRow>
                      <TableCell colSpan={6} className="py-12 text-center text-slate-500">
                        Không tìm thấy bản ghi nào.
                      </TableCell>
                    </TableRow>
                  )}
                  {items.map((item, index) => (
                    <TableRow key={item.id} onClick={() => openItem(item, "view")} className="hover:bg-slate-50/70 transition-colors cursor-pointer group">
                      <TableCell className="w-16 px-3 py-4 text-center font-mono text-sm text-slate-500 align-middle">
                        {(page - 1) * pageSize + index + 1}
                      </TableCell>
                      <TableCell className="min-w-64 whitespace-normal px-4 py-4 text-sm text-slate-800 group-hover:text-sky-700 transition-colors leading-snug align-middle">
                        {item.name}
                      </TableCell>
                      <TableCell className="w-48 px-3 py-4 text-sm text-slate-600 align-middle">
                        {"major_specialty" in item
                          ? formatSpecialtyName(item.major_specialty)
                          : specialties.find((s) => s.code === item.specialty_code)?.name || formatSpecialtyName(item.specialty_code)}
                      </TableCell>
                      <TableCell className="w-28 px-3 py-4 text-center font-mono text-sm text-slate-600 align-middle">
                        v{"version" in item ? item.version : item.graph_version}
                      </TableCell>
                      <TableCell className="w-36 px-3 py-4 text-center align-middle">
                        <Badge
                          variant="outline"
                          className={`rounded-none text-sm font-bold py-1 px-3 ${
                            "status" in item
                              ? item.status === "PUBLISHED"
                                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                : item.status === "DRAFT"
                                ? "border-amber-200 bg-amber-50 text-amber-700"
                                : "text-slate-500"
                              : item.is_active
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                              : "text-rose-600"
                          }`}
                        >
                          {"status" in item
                            ? statuses[item.status]
                            : item.is_active
                            ? "Hoạt động"
                            : "Tạm dừng"}
                        </Badge>
                      </TableCell>
                      <TableCell className="w-20 px-3 py-4 text-center align-middle" onClick={(e) => e.stopPropagation()}>
                        <DropdownMenu>
                          <DropdownMenuTrigger
                            render={
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-none cursor-pointer"
                              >
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            }
                          />
                          <DropdownMenuContent align="end" className="w-44 rounded-none border-slate-200 shadow-md">
                            <DropdownMenuItem
                              onClick={() => openItem(item, "view")}
                              className="cursor-pointer text-slate-700 hover:text-slate-900 rounded-none"
                            >
                              <Eye className="h-4 w-4 mr-2 text-slate-500" />
                              Xem chi tiết
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => openItem(item, "edit")}
                              className="cursor-pointer text-slate-700 hover:text-slate-900 rounded-none"
                            >
                              <Edit2 className="h-4 w-4 mr-2 text-sky-600" />
                              Chỉnh sửa
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => copyItem(item)}
                              className="cursor-pointer text-slate-700 hover:text-slate-900 rounded-none"
                            >
                              <Copy className="h-4 w-4 mr-2 text-slate-500" />
                              Tạo bản sao
                            </DropdownMenuItem>
                            {"status" in item && (
                              <DropdownMenuItem
                                onClick={() => setStatus(item)}
                                className={item.status === "PUBLISHED" ? "cursor-pointer text-amber-700 hover:text-amber-800 rounded-none" : "cursor-pointer text-emerald-700 hover:text-emerald-800 rounded-none"}
                              >
                                {item.status === "PUBLISHED" ? (
                                  <>
                                    <Archive className="h-4 w-4 mr-2 text-amber-600" />
                                    Lưu trữ
                                  </>
                                ) : (
                                  <>
                                    <CheckCircle2 className="h-4 w-4 mr-2 text-emerald-600" />
                                    Ban hành
                                  </>
                                )}
                              </DropdownMenuItem>
                            )}
                            {(!("status" in item) || item.status === "DRAFT") && (
                              <DropdownMenuItem
                                onClick={() => setDeleting(item)}
                                className="cursor-pointer text-rose-600 hover:text-rose-700 rounded-none"
                              >
                                <Trash2 className="h-4 w-4 mr-2" />
                                Xóa bản ghi
                              </DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/70 px-5 py-4 text-sm">
              <span>
                Hiển thị {items.length ? (page - 1) * pageSize + 1 : 0} – {Math.min(page * pageSize, total)} trên tổng số {total} bản ghi
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  className="h-9 rounded-none text-xs cursor-pointer hover:bg-slate-100 disabled:opacity-40"
                  disabled={page <= 1}
                  onClick={() => {
                    setPage((value) => value - 1);
                    setLoading(true);
                  }}
                >
                  <ChevronLeft className="h-4 w-4" />
                  Trước
                </Button>
                <span className="font-mono font-bold">
                  {page} / {pages}
                </span>
                <Button
                  variant="outline"
                  className="h-9 rounded-none text-xs cursor-pointer hover:bg-slate-100 disabled:opacity-40"
                  disabled={page >= pages}
                  onClick={() => {
                    setPage((value) => value + 1);
                    setLoading(true);
                  }}
                >
                  Sau
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </Card>
        )}

        <AlertDialog open={!!deleting} onOpenChange={(open) => { if (!open && !busy) setDeleting(null); }}>
          <AlertDialogContent className="rounded-none">
            <AlertDialogHeader>
              <DialogTitle>Xóa bản ghi?</DialogTitle>
              <AlertDialogDescription>
                Xóa {deleting?.name}. Các bản ghi đang được tham chiếu trong chương trình đào tạo sẽ không được phép xóa.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={busy}>Hủy bỏ</AlertDialogCancel>
              <AlertDialogAction
                disabled={busy}
                onClick={(event) => {
                  event.preventDefault();
                  void confirmDelete();
                }}
              >
                {busy ? "Đang xóa..." : "Xóa"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </TooltipProvider>
  );
}

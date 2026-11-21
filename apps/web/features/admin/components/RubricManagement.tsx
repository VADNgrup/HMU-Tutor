"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableHeader, TableHead, TableBody, TableRow, TableCell } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from "@/components/ui/alert-dialog";
import { Spinner } from "@/components/common/Spinner";
import { Plus, Eye, Edit2, Trash2, Search, RefreshCw, ChevronLeft, ChevronRight, Copy, CheckCircle2, Archive, MoreHorizontal } from "lucide-react";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from "@/components/ui/tooltip";
import { getRubric, listRubrics, removeRubric, setRubricStatus, copyRubricVersion, type RubricDetail, type RubricSummary } from "../services/rubric.api";
import { notifyAdminError, notifyAdminSuccess } from "../utils/admin-error";
import { RubricForm } from "./RubricForm";

export function RubricManagement() {
  const { user, loading: authLoading } = useAuth();
  const allowed = user?.role === "SYSTEM_ADMIN" || user?.role === "TEACHER";
  const [items, setItems] = useState<RubricSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [modal, setModal] = useState<{ mode: "create" | "edit" | "view"; item?: RubricDetail } | null>(null);
  const [deleting, setDeleting] = useState<RubricSummary | null>(null);
  const pageSize = 10;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  useEffect(() => {
    if (!allowed) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true); setError("");
      try {
        const query = new URLSearchParams({ limit: String(pageSize), offset: String((page - 1) * pageSize) });
        if (search.trim()) query.set("q", search.trim());
        if (type) query.set("assessment_type", type);
        if (status) query.set("status", status);
        const response = await listRubrics(query);
        if (!cancelled) { setItems(response.items); setTotal(response.total); if (page > Math.max(1, Math.ceil(response.total / pageSize))) setPage(Math.max(1, Math.ceil(response.total / pageSize))); }
      } catch (err) { if (!cancelled) { setItems([]); setTotal(0); setError(err instanceof Error ? err.message : "Không tải được rubric."); } }
      finally { if (!cancelled) setLoading(false); }
    }, 250);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [allowed, page, search, type, status, revision]);
  async function openItem(id: string, mode: "view" | "edit") {
    setBusy(true);
    try { setModal({ mode, item: await getRubric(id) }); }
    catch (err) { notifyAdminError(err, "Không tải được chi tiết rubric"); }
    finally { setBusy(false); }
  }
  async function confirmDelete() {
    if (!deleting) return;
    setBusy(true);
    try { await removeRubric(deleting.id); setDeleting(null); setRevision(v => v + 1); notifyAdminSuccess("Đã xóa rubric"); }
    catch (err) { notifyAdminError(err, "Không thể xóa rubric"); }
    finally { setBusy(false); }
  }
  async function changeStatus(item: RubricSummary, status: RubricSummary["status"]) {
    setBusy(true);
    try {
      await setRubricStatus(item.id, status);
      setRevision(v => v + 1);
      notifyAdminSuccess(status === "PUBLISHED" ? "Đã ban hành rubric" : "Đã lưu trữ rubric");
    } catch (err) { notifyAdminError(err, "Không thể cập nhật trạng thái rubric"); }
    finally { setBusy(false); }
  }
  async function openCopy(source: RubricSummary) {
    setBusy(true);
    try {
      const item = await copyRubricVersion(source.id);
      setItems(previous => [item, ...previous.filter(row => row.id !== item.id)].slice(0, pageSize));
      setTotal(previous => previous + 1);
      setPage(1);
      setStatus("");
      setRevision(value => value + 1);
      setModal({ mode: "edit", item });
      notifyAdminSuccess("Nhân bản rubric thành công", `Đã tạo phiên bản v${item.version}`);
    } catch (err) { notifyAdminError(err, "Không thể nhân bản rubric"); }
    finally { setBusy(false); }
  }
  function action(label: string, Icon: typeof Eye, onClick: () => void, color = "text-slate-500 hover:text-[#0A3268] hover:bg-slate-100") {
    return <Tooltip><TooltipTrigger render={<Button variant="ghost" size="icon" disabled={busy} aria-label={label} onClick={onClick} className={`h-8 w-8 ${color} rounded-none cursor-pointer disabled:opacity-40`}><Icon className="h-4 w-4" /></Button>} /><TooltipContent side="top">{label}</TooltipContent></Tooltip>;
  }
  if (authLoading) return <Spinner text="Đang xác thực..." />;
  if (!allowed) return <p role="alert" className="p-6 text-sm text-slate-600">Quản lý rubric chỉ dành cho quản trị viên hệ thống.</p>;
  return <TooltipProvider delay={100}><div className="space-y-6">
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div><h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Quản lý Rubric</h1><p className="mt-1 text-sm text-slate-500">Bộ tiêu chí lượng giá năng lực lâm sàng Mini-CEX, CBD và DOPS.</p></div><div className="flex gap-2"><Button variant="outline" className="rounded-none h-11 px-5 text-sm font-semibold gap-2 border-slate-200 cursor-pointer hover:bg-slate-50" disabled={busy || loading} onClick={() => setRevision(v => v + 1)}><RefreshCw className="h-4 w-4" />Làm mới</Button><Button className="bg-[#0A3268] hover:bg-blue-800 text-white rounded-none h-11 px-5 font-bold text-sm shadow-sm gap-2 shrink-0 cursor-pointer" disabled={busy} onClick={() => setModal({ mode: "create" })}><Plus className="h-4 w-4" />Thêm rubric</Button></div></div>
    <Card className="rounded-none border-slate-200 shadow-none overflow-hidden">
      <div className="p-4 border-b border-slate-200 bg-white">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <Input
              aria-label="Tìm rubric"
              placeholder="Tìm theo mã hoặc tên rubric..."
              className="pl-10 h-10 rounded-none text-xs border-slate-200 focus-visible:ring-[#0A3268]"
              value={search}
              onChange={e => { setSearch(e.target.value); setPage(1); setLoading(true); }}
            />
          </div>
          <select
            aria-label="Loại đánh giá"
            className="border border-slate-200 px-3 py-2 text-sm rounded-none bg-white text-slate-700"
            value={type}
            onChange={e => { setType(e.target.value); setPage(1); setLoading(true); }}
          >
            <option value="">Tất cả loại đánh giá</option>
            {["MINI_CEX", "CBD", "DOPS"].map(t => <option key={t} value={t}>{t}</option>)}
          </select>
          <select
            aria-label="Trạng thái phát hành"
            className="border border-slate-200 px-3 py-2 text-sm rounded-none bg-white text-slate-700"
            value={status}
            onChange={e => { setStatus(e.target.value); setPage(1); setLoading(true); }}
          >
            <option value="">Tất cả trạng thái</option>
            <option value="DRAFT">Bản nháp</option>
            <option value="PUBLISHED">Đã ban hành</option>
            <option value="ARCHIVED">Đã lưu trữ</option>
          </select>
        </div>
      </div>

      {error && <p role="alert" className="p-4 text-sm text-red-600">{error}</p>}

      {loading ? (
        <div className="flex justify-center py-20"><Spinner text="Đang tải rubric..." /></div>
      ) : (
        <div>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-slate-50 border-b border-slate-200">
                <TableRow>
                  <TableHead className="w-14 px-3 py-3 text-center text-xs font-semibold uppercase tracking-wider text-slate-500">STT</TableHead>
                  <TableHead className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500">Tên rubric</TableHead>
                  <TableHead className="w-36 px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500">Loại đánh giá</TableHead>
                  <TableHead className="w-24 px-3 py-3 text-center text-xs font-semibold uppercase tracking-wider text-slate-500">Phiên bản</TableHead>
                  <TableHead className="w-32 px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500">Trạng thái</TableHead>
                  <TableHead className="w-24 px-4 py-3 text-center text-xs font-semibold uppercase tracking-wider text-slate-500">Thao tác</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {!items.length && (
                  <TableRow>
                    <TableCell colSpan={6} className="py-12 text-center text-slate-500">
                      Không tìm thấy rubric.
                    </TableCell>
                  </TableRow>
                )}
                {items.map((item, i) => (
                  <TableRow
                    key={item.id}
                    className="hover:bg-slate-50/70 transition-colors group cursor-pointer"
                    onClick={() => openItem(item.id, "view")}
                  >
                    <TableCell className="text-center align-middle py-3.5 px-3 text-sm text-slate-400 font-mono">
                      {(page - 1) * pageSize + i + 1}
                    </TableCell>

                    <TableCell className="align-middle py-3.5 px-4">
                      <span className="text-sm text-slate-800 hover:text-[#0A3268] transition-colors leading-snug">
                        {item.name}
                      </span>
                    </TableCell>

                    <TableCell className="align-middle py-3.5 px-4">
                      <span className="inline-flex items-center px-2 py-0.5 text-xs text-slate-600 bg-slate-100 border border-slate-200 rounded-none font-mono">
                        {item.assessment_type}
                      </span>
                    </TableCell>

                    <TableCell className="text-center align-middle py-3.5 px-3 text-xs font-mono text-slate-500">
                      v{item.version}
                    </TableCell>

                    <TableCell className="align-middle py-3.5 px-4">
                      <Badge
                        variant="outline"
                        className={
                          item.status === "PUBLISHED"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200 text-xs rounded-none py-0.5 px-2 font-bold"
                            : item.status === "DRAFT"
                            ? "bg-amber-50 text-amber-700 border-amber-200 text-xs rounded-none py-0.5 px-2 font-bold"
                            : "text-slate-500 border-slate-200 text-xs rounded-none py-0.5 px-2 font-bold"
                        }
                      >
                        {item.status === "DRAFT" ? "Bản nháp" : item.status === "PUBLISHED" ? "Đã ban hành" : "Đã lưu trữ"}
                      </Badge>
                    </TableCell>

                    <TableCell
                      className="text-center align-middle py-3.5 px-3"
                      onClick={e => e.stopPropagation()}
                    >
                      <DropdownMenu>
                        <DropdownMenuTrigger
                          render={
                            <Button
                              variant="ghost"
                              size="icon"
                              disabled={busy}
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
                            onClick={() => openItem(item.id, "view")}
                          >
                            <Eye className="h-3.5 w-3.5 text-slate-500" />
                            <span>Xem chi tiết</span>
                          </DropdownMenuItem>

                          <DropdownMenuItem
                            className="cursor-pointer text-xs flex items-center gap-2 py-2"
                            onClick={() => item.status === "DRAFT" ? openItem(item.id, "edit") : openCopy(item)}
                          >
                            <Edit2 className="h-3.5 w-3.5 text-slate-500" />
                            <span>Chỉnh sửa</span>
                          </DropdownMenuItem>

                          <DropdownMenuItem
                            className="cursor-pointer text-xs flex items-center gap-2 py-2"
                            onClick={() => openCopy(item)}
                          >
                            <Copy className="h-3.5 w-3.5 text-slate-500" />
                            <span>Tạo bản sao</span>
                          </DropdownMenuItem>

                          {item.status === "DRAFT" && (
                            <>
                              <DropdownMenuItem
                                className="cursor-pointer text-xs flex items-center gap-2 py-2 text-emerald-600 focus:text-emerald-700"
                                onClick={() => changeStatus(item, "PUBLISHED")}
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>Ban hành</span>
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                className="cursor-pointer text-xs flex items-center gap-2 py-2 text-rose-600 focus:text-rose-700"
                                onClick={() => setDeleting(item)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>Xóa bản nháp</span>
                              </DropdownMenuItem>
                            </>
                          )}

                          {item.status === "PUBLISHED" && (
                            <DropdownMenuItem
                              className="cursor-pointer text-xs flex items-center gap-2 py-2 text-amber-700 focus:text-amber-800"
                              onClick={() => changeStatus(item, "ARCHIVED")}
                            >
                              <Archive className="h-3.5 w-3.5" />
                              <span>Lưu trữ</span>
                            </DropdownMenuItem>
                          )}

                          {item.status === "ARCHIVED" && (
                            <DropdownMenuItem
                              className="cursor-pointer text-xs flex items-center gap-2 py-2 text-emerald-600 focus:text-emerald-700"
                              onClick={() => changeStatus(item, "PUBLISHED")}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>Ban hành lại</span>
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

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/70 px-5 py-3 text-xs text-slate-500">
            <span>
              Hiển thị {items.length ? (page - 1) * pageSize + 1 : 0} – {Math.min(page * pageSize, total)} trên tổng số {total} rubric
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="h-8 px-2.5 rounded-none text-xs border-slate-200 bg-white"
                disabled={page <= 1}
                onClick={() => { setPage(p => p - 1); setLoading(true); }}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Trước
              </Button>
              <span className="font-mono">{page} / {pages}</span>
              <Button
                variant="outline"
                size="sm"
                className="h-8 px-2.5 rounded-none text-xs border-slate-200 bg-white"
                disabled={page >= pages}
                onClick={() => { setPage(p => p + 1); setLoading(true); }}
              >
                Sau
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>
      )}
    </Card>
    <Dialog open={!!modal} onOpenChange={open => { if (!open) setModal(null); }}><DialogContent style={{ width: "95vw", maxWidth: 1152 }} className="w-[95vw] max-w-[95vw] sm:max-w-4xl lg:max-w-5xl xl:max-w-6xl max-h-[90vh] overflow-y-auto rounded-none bg-white p-6 sm:p-8"><DialogHeader><DialogTitle>{modal?.mode === "view" ? "Chi tiết rubric" : modal?.mode === "edit" ? "Chỉnh sửa rubric" : "Thêm rubric mới"}</DialogTitle><DialogDescription>Thiết lập tiêu chí, trọng số, mức đánh giá và bằng chứng. Chỉ bản nháp chưa sử dụng được phép sửa hoặc xóa.</DialogDescription></DialogHeader>{modal && <RubricForm key={`${modal.mode}-${modal.item?.id ?? 'new'}`} item={modal.item} readOnly={modal.mode === "view"} onClose={() => setModal(null)} onSaved={() => { setModal(null); setRevision(v => v + 1); }} />}</DialogContent></Dialog>
    <AlertDialog open={!!deleting} onOpenChange={open => { if (!open && !busy) setDeleting(null); }}><AlertDialogContent className="rounded-none"><AlertDialogHeader><AlertDialogTitle>Xóa rubric?</AlertDialogTitle><AlertDialogDescription>Xóa rubric {deleting?.code}, phiên bản {deleting?.version}. Rubric đã được sử dụng trong phiên đánh giá không thể xóa.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={busy}>Hủy bỏ</AlertDialogCancel><AlertDialogAction disabled={busy} onClick={e => { e.preventDefault(); confirmDelete(); }}>{busy ? "Đang xóa..." : "Xóa rubric"}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </div></TooltipProvider>;
}

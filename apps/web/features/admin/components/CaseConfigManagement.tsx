"use client";

import { useEffect, useState } from "react";
import {
  fetchCaseMiniCexConfigs,
  setCaseMiniCexConfigStatus,
  copyCaseMiniCexConfigVersion,
  updateCaseMiniCexConfig,
  deleteCaseMiniCexConfig,
  fetchCaseCbdConfigs,
  setCaseCbdConfigStatus,
  copyCaseCbdConfigVersion,
  updateCaseCbdConfig,
  deleteCaseCbdConfig,
} from "../services/admin.api";
import {
  CaseMiniCEXConfigItem,
  CaseCBDConfigItem,
  ClinicalCaseConfigStatus,
} from "../types/admin.types";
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
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
  Tooltip,
  TooltipTrigger,
  TooltipContent,
  TooltipProvider,
} from "@/components/ui/tooltip";
import {
  Stethoscope,
  HelpCircle,
  Copy,
  Eye,
  CheckCircle2,
  Archive,
  RefreshCw,
  Search,
  ChevronLeft,
  ChevronRight,
  Edit2,
  Trash2,
} from "lucide-react";

export function CaseConfigManagement() {
  const [activeTab, setActiveTab] = useState<"minicex" | "cbd">("minicex");
  const [miniCexList, setMiniCexList] = useState<CaseMiniCEXConfigItem[]>([]);
  const [cbdList, setCbdList] = useState<CaseCBDConfigItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  const [selectedMiniCex, setSelectedMiniCex] = useState<CaseMiniCEXConfigItem | null>(null);
  const [selectedCbd, setSelectedCbd] = useState<CaseCBDConfigItem | null>(null);

  const [editingMiniCex, setEditingMiniCex] = useState<CaseMiniCEXConfigItem | null>(null);
  const [editingCbd, setEditingCbd] = useState<CaseCBDConfigItem | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDifficulty, setEditDifficulty] = useState("Medium");
  const [savingEdit, setSavingEdit] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; code: string; type: "minicex" | "cbd" } | null>(null);

  const loadData = async () => {
    try {
      setLoading(true);
      const [miniRes, cbdRes] = await Promise.allSettled([
        fetchCaseMiniCexConfigs(100),
        fetchCaseCbdConfigs(100),
      ]);
      if (miniRes.status === "fulfilled") setMiniCexList(miniRes.value.items || []);
      if (cbdRes.status === "fulfilled") setCbdList(cbdRes.value.items || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleMiniCexStatusChange = async (id: string, newStatus: ClinicalCaseConfigStatus) => {
    setActionLoading(id);
    try {
      const updated = await setCaseMiniCexConfigStatus(id, newStatus);
      setMiniCexList((prev) => prev.map((item) => (item.id === id ? { ...item, status: newStatus } : item)));
    } catch (err: any) {
      alert(err.message || "Lỗi cập nhật trạng thái");
    } finally {
      setActionLoading(null);
    }
  };

  const handleCopyMiniCex = async (id: string) => {
    setActionLoading(id);
    try {
      const newVersion = await copyCaseMiniCexConfigVersion(id);
      setMiniCexList((prev) => [newVersion, ...prev]);
    } catch (err: any) {
      alert(err.message || "Lỗi nhân bản phiên bản mới");
    } finally {
      setActionLoading(null);
    }
  };

  const handleCbdStatusChange = async (id: string, newStatus: ClinicalCaseConfigStatus) => {
    setActionLoading(id);
    try {
      await setCaseCbdConfigStatus(id, newStatus);
      setCbdList((prev) => prev.map((item) => (item.id === id ? { ...item, status: newStatus } : item)));
    } catch (err: any) {
      alert(err.message || "Lỗi cập nhật trạng thái");
    } finally {
      setActionLoading(null);
    }
  };

  const handleCopyCbd = async (id: string) => {
    setActionLoading(id);
    try {
      const newVersion = await copyCaseCbdConfigVersion(id);
      setCbdList((prev) => [newVersion, ...prev]);
    } catch (err: any) {
      alert(err.message || "Lỗi nhân bản phiên bản mới");
    } finally {
      setActionLoading(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const { id, type } = deleteTarget;
    setActionLoading(id);
    try {
      if (type === "minicex") {
        await deleteCaseMiniCexConfig(id);
        setMiniCexList((prev) => prev.filter((item) => item.id !== id));
      } else {
        await deleteCaseCbdConfig(id);
        setCbdList((prev) => prev.filter((item) => item.id !== id));
      }
      setDeleteTarget(null);
    } catch (err: any) {
      alert(err.message || "Chỉ có thể xóa ca bệnh ở trạng thái DRAFT chưa từng qua sử dụng");
    } finally {
      setActionLoading(null);
    }
  };

  const handleOpenEditMiniCex = (item: CaseMiniCEXConfigItem) => {
    setEditingMiniCex(item);
    setEditTitle(item.title);
    setEditDifficulty(item.difficulty_level || "Medium");
  };

  const handleOpenEditCbd = (item: CaseCBDConfigItem) => {
    setEditingCbd(item);
    setEditTitle(item.title);
    setEditDifficulty("Medium");
  };

  const handleSaveMiniCexEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMiniCex) return;
    setSavingEdit(true);
    try {
      const payload = {
        ...editingMiniCex,
        title: editTitle.trim(),
        difficulty_level: editDifficulty,
      };
      const updated = await updateCaseMiniCexConfig(editingMiniCex.id, payload);
      setMiniCexList((prev) =>
        prev.map((c) => (c.id === editingMiniCex.id ? { ...c, title: editTitle.trim(), difficulty_level: editDifficulty } : c))
      );
      setEditingMiniCex(null);
    } catch (err: any) {
      alert(err.message || "Lỗi cập nhật ca bệnh");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleSaveCbdEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCbd) return;
    setSavingEdit(true);
    try {
      const payload = {
        ...editingCbd,
        title: editTitle.trim(),
      };
      await updateCaseCbdConfig(editingCbd.id, payload);
      setCbdList((prev) =>
        prev.map((c) => (c.id === editingCbd.id ? { ...c, title: editTitle.trim() } : c))
      );
      setEditingCbd(null);
    } catch (err: any) {
      alert(err.message || "Lỗi cập nhật ca bệnh");
    } finally {
      setSavingEdit(false);
    }
  };

  const currentList = activeTab === "minicex" ? miniCexList : cbdList;
  const filteredList = currentList.filter((c) => {
    const q = searchQuery.toLowerCase();
    return c.code.toLowerCase().includes(q) || c.title.toLowerCase().includes(q);
  });

  const totalPages = Math.ceil(filteredList.length / pageSize) || 1;
  const paginatedList = filteredList.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const formatDifficulty = (diff?: string) => {
    switch ((diff || "").toLowerCase()) {
      case "easy":
        return "Dễ";
      case "hard":
        return "Khó";
      case "medium":
      default:
        return "Trung bình";
    }
  };

  const formatMode = (mode?: string) => {
    switch ((mode || "").toLowerCase()) {
      case "advance":
      case "advanced":
        return "Nâng cao";
      case "basic":
      default:
        return "Cơ bản";
    }
  };

  const formatStatus = (status: ClinicalCaseConfigStatus) => {
    switch (status) {
      case "PUBLISHED":
        return "Đã ban hành";
      case "DRAFT":
        return "Bản nháp";
      case "ARCHIVED":
      default:
        return "Đã lưu trữ";
    }
  };

  const renderStatusBadge = (status: ClinicalCaseConfigStatus) => {
    switch (status) {
      case "PUBLISHED":
        return (
          <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 text-xs font-bold rounded-none py-0.5 px-2.5">
            Đã ban hành
          </Badge>
        );
      case "DRAFT":
        return (
          <Badge className="bg-amber-50 text-amber-700 border-amber-200 text-xs font-bold rounded-none py-0.5 px-2.5">
            Bản nháp
          </Badge>
        );
      case "ARCHIVED":
      default:
        return (
          <Badge variant="outline" className="text-slate-500 text-xs font-medium rounded-none py-0.5 px-2.5">
            Đã lưu trữ
          </Badge>
        );
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Quản trị Ca bệnh Lâm sàng
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Quản lý vòng đời và phiên bản các ca bệnh khám lâm sàng Mini-CEX và thảo luận tình huống CBD
          </p>
        </div>

        <Button
          variant="outline"
          onClick={loadData}
          disabled={loading}
          className="rounded-none h-11 px-5 text-sm font-semibold gap-2 border-slate-200 cursor-pointer hover:bg-slate-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          <span>Làm mới danh sách</span>
        </Button>
      </div>

      <div className="flex items-center gap-2 border-b border-slate-200 bg-white p-2 rounded-none shadow-xs">
        <button
          onClick={() => {
            setActiveTab("minicex");
            setCurrentPage(1);
          }}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-none text-xs font-bold transition-colors cursor-pointer ${
            activeTab === "minicex"
              ? "bg-[#0A3268] text-white"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Stethoscope className="h-4 w-4" />
          <span>Ca bệnh Mini-CEX ({miniCexList.length})</span>
        </button>

        <button
          onClick={() => {
            setActiveTab("cbd");
            setCurrentPage(1);
          }}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-none text-xs font-bold transition-colors cursor-pointer ${
            activeTab === "cbd"
              ? "bg-[#0A3268] text-white"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <HelpCircle className="h-4 w-4" />
          <span>Ca bệnh CBD ({cbdList.length})</span>
        </button>
      </div>

      <Card className="rounded-none border-slate-200/80 bg-white shadow-xs p-4">
        <div className="relative w-full">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input
            placeholder={`Tìm kiếm ca bệnh ${activeTab.toUpperCase()} theo mã ca bệnh hoặc tiêu đề...`}
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            className="pl-10 h-10 rounded-none text-xs border-slate-200 focus-visible:ring-[#0A3268]"
          />
        </div>
      </Card>

      {loading ? (
        <div className="py-20 flex justify-center">
          <Spinner text="Đang tải danh mục cấu hình ca bệnh..." />
        </div>
      ) : filteredList.length === 0 ? (
        <Card className="rounded-none border-dashed border-slate-200 p-12 text-center bg-white">
          <Stethoscope className="h-12 w-12 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-800">Không tìm thấy ca bệnh nào</h3>
          <p className="text-sm text-slate-500 mt-1">Chưa có ca bệnh khớp với từ khóa tìm kiếm.</p>
        </Card>
      ) : (
        <TooltipProvider delay={100}>
          <Card className="rounded-none border-slate-200 bg-white shadow-none overflow-hidden">
          <div className="overflow-x-auto">
            <Table className="w-full">
              <colgroup>
                <col className="w-14" />
                <col className="w-60" />
                <col />
                <col className="w-20" />
                <col className="w-28" />
                <col className="w-32" />
                <col className="w-36" />
              </colgroup>
              <TableHeader className="bg-slate-50 border-b border-slate-200">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-14 text-center text-xs font-bold text-slate-700 uppercase tracking-wider py-3 px-2">
                    STT
                  </TableHead>
                  <TableHead className="w-60 text-xs font-bold text-slate-700 uppercase tracking-wider py-3 px-3">
                    Mã ca bệnh
                  </TableHead>
                  <TableHead className="text-xs font-bold text-slate-700 uppercase tracking-wider py-3 px-3">
                    Tiêu đề ca lâm sàng
                  </TableHead>
                  <TableHead className="w-20 text-center text-xs font-bold text-slate-700 uppercase tracking-wider py-3 px-2">
                    Version
                  </TableHead>
                  <TableHead className="w-28 text-center text-xs font-bold text-slate-700 uppercase tracking-wider py-3 px-2">
                    {activeTab === "minicex" ? "Độ khó" : "Chế độ"}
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
                {paginatedList.map((c: any, idx: number) => {
                  const itemIndex = (currentPage - 1) * pageSize + idx + 1;
                  return (
                    <TableRow key={c.id} className="hover:bg-slate-50/70 transition-colors">
                      <TableCell className="w-14 text-center align-middle py-3 px-2 text-xs font-semibold text-slate-600 font-mono">
                        {itemIndex}
                      </TableCell>
                      <TableCell className="w-60 font-mono text-xs font-bold text-[#0A3268] align-middle py-3 px-3 break-all">
                        {c.code}
                      </TableCell>
                      <TableCell className="align-middle py-3 px-3">
                        <p className="text-sm font-medium text-slate-900 leading-snug break-words">
                          {c.title}
                        </p>
                        {c.topic_codes && c.topic_codes.length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-1">
                            {c.topic_codes.map((tc: string) => (
                              <span
                                key={tc}
                                className="text-[11px] font-mono text-slate-600 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded-none"
                              >
                                {tc}
                              </span>
                            ))}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="w-20 text-xs font-mono text-center align-middle py-3 px-2 font-bold text-slate-700">
                        v{c.version}
                      </TableCell>
                      <TableCell className="w-28 text-center align-middle py-3 px-2">
                        <Badge variant="outline" className="text-slate-700 text-xs font-semibold rounded-none py-0.5 px-2">
                          {activeTab === "minicex" ? formatDifficulty(c.difficulty_level) : formatMode(c.mode)}
                        </Badge>
                      </TableCell>
                      <TableCell className="w-32 text-center align-middle py-3 px-2">
                        {renderStatusBadge(c.status)}
                      </TableCell>
                      <TableCell className="w-36 text-center align-middle py-3 px-2">
                        <div className="flex items-center justify-center gap-1">
                          <Tooltip>
                            <TooltipTrigger
                              render={
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => (activeTab === "minicex" ? handleOpenEditMiniCex(c) : handleOpenEditCbd(c))}
                                  className="h-8 w-8 text-slate-500 hover:text-[#0A3268] hover:bg-slate-100 rounded-none cursor-pointer"
                                >
                                  <Edit2 className="h-4 w-4" />
                                </Button>
                              }
                            />
                            <TooltipContent side="top">Chỉnh sửa ca bệnh</TooltipContent>
                          </Tooltip>

                          <Tooltip>
                            <TooltipTrigger
                              render={
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => (activeTab === "minicex" ? setSelectedMiniCex(c) : setSelectedCbd(c))}
                                  className="h-8 w-8 text-slate-500 hover:text-[#0A3268] hover:bg-slate-100 rounded-none cursor-pointer"
                                >
                                  <Eye className="h-4 w-4" />
                                </Button>
                              }
                            />
                            <TooltipContent side="top">Xem chi tiết ca bệnh</TooltipContent>
                          </Tooltip>

                          <Tooltip>
                            <TooltipTrigger
                              render={
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  disabled={actionLoading === c.id}
                                  onClick={() => (activeTab === "minicex" ? handleCopyMiniCex(c.id) : handleCopyCbd(c.id))}
                                  className="h-8 w-8 text-slate-500 hover:text-[#0A3268] hover:bg-slate-100 rounded-none cursor-pointer disabled:opacity-40"
                                >
                                  <Copy className="h-4 w-4" />
                                </Button>
                              }
                            />
                            <TooltipContent side="top">Tạo bản sao</TooltipContent>
                          </Tooltip>

                          {c.status === "DRAFT" ? (
                            <>
                              <Tooltip>
                                <TooltipTrigger
                                  render={
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      disabled={actionLoading === c.id}
                                      onClick={() =>
                                        activeTab === "minicex"
                                          ? handleMiniCexStatusChange(c.id, "PUBLISHED")
                                          : handleCbdStatusChange(c.id, "PUBLISHED")
                                      }
                                      className="h-8 w-8 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 rounded-none cursor-pointer disabled:opacity-40"
                                    >
                                      <CheckCircle2 className="h-4 w-4" />
                                    </Button>
                                  }
                                />
                                <TooltipContent side="top">Ban hành ca bệnh</TooltipContent>
                              </Tooltip>

                              <Tooltip>
                                <TooltipTrigger
                                  render={
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      disabled={actionLoading === c.id}
                                      onClick={() =>
                                        setDeleteTarget({
                                          id: c.id,
                                          code: c.code,
                                          type: activeTab,
                                        })
                                      }
                                      className="h-8 w-8 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-none cursor-pointer disabled:opacity-40"
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </Button>
                                  }
                                />
                                <TooltipContent side="top">Xóa ca bệnh nháp</TooltipContent>
                              </Tooltip>
                            </>
                          ) : c.status === "PUBLISHED" ? (
                            <Tooltip>
                              <TooltipTrigger
                                render={
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    disabled={actionLoading === c.id}
                                    onClick={() =>
                                      activeTab === "minicex"
                                        ? handleMiniCexStatusChange(c.id, "ARCHIVED")
                                        : handleCbdStatusChange(c.id, "ARCHIVED")
                                    }
                                    className="h-8 w-8 text-slate-500 hover:text-amber-700 hover:bg-amber-50 rounded-none cursor-pointer disabled:opacity-40"
                                  >
                                    <Archive className="h-4 w-4" />
                                  </Button>
                                }
                              />
                              <TooltipContent side="top">Lưu trữ ca bệnh</TooltipContent>
                            </Tooltip>
                          ) : (
                            <Tooltip>
                              <TooltipTrigger
                                render={
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    disabled={actionLoading === c.id}
                                    onClick={() =>
                                      activeTab === "minicex"
                                        ? handleMiniCexStatusChange(c.id, "PUBLISHED")
                                        : handleCbdStatusChange(c.id, "PUBLISHED")
                                    }
                                    className="h-8 w-8 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-none cursor-pointer disabled:opacity-40"
                                  >
                                    <CheckCircle2 className="h-4 w-4" />
                                  </Button>
                                }
                              />
                              <TooltipContent side="top">Ban hành ca bệnh</TooltipContent>
                            </Tooltip>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          <div className="px-5 py-4 bg-slate-50/70 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-sm">
            <span className="text-slate-600 font-medium">
              Hiển thị{" "}
              <span className="font-bold text-slate-900">
                {filteredList.length === 0 ? 0 : (currentPage - 1) * pageSize + 1}
              </span>{" "}
              –{" "}
              <span className="font-bold text-slate-900">
                {Math.min(currentPage * pageSize, filteredList.length)}
              </span>{" "}
              trên tổng số <span className="font-bold text-slate-900">{filteredList.length}</span> ca bệnh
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
      </TooltipProvider>
      )}

      <Dialog open={!!selectedMiniCex} onOpenChange={(open) => !open && setSelectedMiniCex(null)}>
        <DialogContent className="sm:max-w-3xl lg:max-w-4xl w-[95vw] max-h-[85vh] overflow-y-auto rounded-none border border-slate-200 p-6 sm:p-8 bg-white shadow-xl">
          <DialogHeader className="border-b border-slate-100 pb-3">
            <DialogTitle className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Stethoscope className="h-5 w-5 text-blue-700" />
              <span>{selectedMiniCex?.code} — {selectedMiniCex?.title}</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Phiên bản v{selectedMiniCex?.version} | Trạng thái: {selectedMiniCex ? formatStatus(selectedMiniCex.status) : ""}
            </DialogDescription>
          </DialogHeader>

          {selectedMiniCex && (
            <div className="space-y-4 py-2 text-sm text-slate-700">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-4 border border-slate-200">
                <div>
                  <span className="text-xs text-slate-500 block">Độ khó</span>
                  <span className="font-bold text-slate-900">{formatDifficulty(selectedMiniCex.difficulty_level)}</span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Đã dùng trong thi</span>
                  <span className="font-bold text-slate-900">{selectedMiniCex.is_used ? "Có" : "Chưa"}</span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">ID Bệnh án</span>
                  <span className="font-mono text-xs">{selectedMiniCex.medical_record_id} (v{selectedMiniCex.medical_record_version})</span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">ID Rubric</span>
                  <span className="font-mono text-xs">{selectedMiniCex.rubric_id} (v{selectedMiniCex.rubric_version})</span>
                </div>
              </div>

              {selectedMiniCex.topic_codes && selectedMiniCex.topic_codes.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Chuyên đề liên quan</h4>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedMiniCex.topic_codes.map((tc) => (
                      <Badge key={tc} variant="outline" className="font-mono text-xs rounded-none bg-slate-50">
                        {tc}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {selectedMiniCex.observations && selectedMiniCex.observations.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                    Các hạng mục quan sát lâm sàng ({selectedMiniCex.observations.length})
                  </h4>
                  <div className="space-y-2">
                    {selectedMiniCex.observations.map((obs, oIdx) => (
                      <div key={obs.code || oIdx} className="p-3 border border-slate-200 bg-white space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono font-bold text-[#0A3268]">{obs.code}</span>
                          {obs.topic_codes && obs.topic_codes.length > 0 && (
                            <div className="flex gap-1">
                              {obs.topic_codes.map((t) => (
                                <span key={t} className="text-[10px] font-mono bg-slate-100 px-1 py-0.5 border border-slate-200">
                                  {t}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                        <p className="text-xs text-slate-800 leading-relaxed">{obs.description}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!selectedCbd} onOpenChange={(open) => !open && setSelectedCbd(null)}>
        <DialogContent className="sm:max-w-3xl lg:max-w-4xl w-[95vw] max-h-[85vh] overflow-y-auto rounded-none border border-slate-200 p-6 sm:p-8 bg-white shadow-xl">
          <DialogHeader className="border-b border-slate-100 pb-3">
            <DialogTitle className="flex items-center gap-2 text-base font-bold text-slate-900">
              <HelpCircle className="h-5 w-5 text-blue-700" />
              <span>{selectedCbd?.code} — {selectedCbd?.title}</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Phiên bản v{selectedCbd?.version} | Trạng thái: {selectedCbd ? formatStatus(selectedCbd.status) : ""}
            </DialogDescription>
          </DialogHeader>

          {selectedCbd && (
            <div className="space-y-4 py-2 text-sm text-slate-700">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-4 border border-slate-200">
                <div>
                  <span className="text-xs text-slate-500 block">Chế độ</span>
                  <span className="font-bold text-slate-900">{formatMode(selectedCbd.mode)}</span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Đã dùng trong thi</span>
                  <span className="font-bold text-slate-900">{selectedCbd.is_used ? "Có" : "Chưa"}</span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">ID Bệnh án</span>
                  <span className="font-mono text-xs">{selectedCbd.medical_record_id} (v{selectedCbd.medical_record_version})</span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">ID Rubric</span>
                  <span className="font-mono text-xs">{selectedCbd.rubric_id} (v{selectedCbd.rubric_version})</span>
                </div>
              </div>

              {selectedCbd.topic_codes && selectedCbd.topic_codes.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Chuyên đề liên quan</h4>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedCbd.topic_codes.map((tc) => (
                      <Badge key={tc} variant="outline" className="font-mono text-xs rounded-none bg-slate-50">
                        {tc}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {selectedCbd.questions && selectedCbd.questions.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                    Các câu hỏi thảo luận CBD ({selectedCbd.questions.length})
                  </h4>
                  <div className="space-y-2">
                    {selectedCbd.questions.map((q, qIdx) => (
                      <div key={q.code || qIdx} className="p-3 border border-slate-200 bg-white space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono font-bold text-[#0A3268]">
                            #{qIdx + 1} {q.code}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <Badge variant="outline" className="text-[10px] rounded-none">
                              {formatDifficulty(q.difficulty_level)}
                            </Badge>
                            {q.criterion_code && (
                              <span className="text-[10px] font-mono bg-slate-100 px-1 py-0.5 border border-slate-200">
                                {q.criterion_code}
                              </span>
                            )}
                          </div>
                        </div>
                        <p className="text-xs font-medium text-slate-900 leading-relaxed">{q.prompt}</p>
                        {q.reference_answer && (
                          <div className="bg-slate-50 p-2 border-l-2 border-[#0A3268] text-xs text-slate-700 mt-1">
                            <span className="font-bold block text-slate-800 text-[11px] mb-0.5">Đáp án gợi ý:</span>
                            <p className="text-[11px] leading-relaxed whitespace-pre-wrap">{q.reference_answer}</p>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!editingMiniCex} onOpenChange={(open) => !open && setEditingMiniCex(null)}>
        <DialogContent className="max-w-lg rounded-none border border-slate-200 p-6 sm:p-8 bg-white shadow-xl">
          <DialogHeader className="border-b border-slate-100 pb-3">
            <DialogTitle className="text-lg font-bold text-slate-900">
              Chỉnh sửa Ca bệnh Mini-CEX
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Cập nhật thông tin tiêu đề và độ khó cho ca {editingMiniCex?.code} (v{editingMiniCex?.version})
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveMiniCexEdit} className="space-y-4 pt-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-slate-700">Mã ca bệnh</Label>
              <Input
                disabled
                value={editingMiniCex?.code || ""}
                className="rounded-none h-10 border-slate-200 text-sm font-mono bg-slate-100"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-slate-700">Tiêu đề ca lâm sàng</Label>
              <Input
                required
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="rounded-none h-10 border-slate-200 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-slate-700">Độ khó</Label>
              <Select value={editDifficulty} onValueChange={(val) => setEditDifficulty(val || "Medium")}>
                <SelectTrigger className="w-full rounded-none h-10 border-slate-200 text-sm bg-white">
                  <SelectValue placeholder="Chọn mức độ khó" />
                </SelectTrigger>
                <SelectContent className="rounded-none bg-white border border-slate-200 shadow-md">
                  <SelectItem value="Easy">Dễ</SelectItem>
                  <SelectItem value="Medium">Trung bình</SelectItem>
                  <SelectItem value="Hard">Khó</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <DialogFooter className="pt-4 border-t border-slate-100 flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingMiniCex(null)}
                className="rounded-none text-xs h-9 px-4 cursor-pointer"
              >
                Hủy bỏ
              </Button>
              <Button
                type="submit"
                disabled={savingEdit}
                className="rounded-none bg-[#0A3268] hover:bg-blue-800 text-white text-xs font-bold h-9 px-5 cursor-pointer disabled:opacity-50"
              >
                {savingEdit ? "Đang lưu..." : "Cập nhật ca bệnh"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!editingCbd} onOpenChange={(open) => !open && setEditingCbd(null)}>
        <DialogContent className="max-w-lg rounded-none border border-slate-200 p-6 sm:p-8 bg-white shadow-xl">
          <DialogHeader className="border-b border-slate-100 pb-3">
            <DialogTitle className="text-lg font-bold text-slate-900">
              Chỉnh sửa Ca bệnh CBD
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Cập nhật tiêu đề cho ca thảo luận ca bệnh {editingCbd?.code} (v{editingCbd?.version})
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveCbdEdit} className="space-y-4 pt-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-slate-700">Mã ca bệnh</Label>
              <Input
                disabled
                value={editingCbd?.code || ""}
                className="rounded-none h-10 border-slate-200 text-sm font-mono bg-slate-100"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-slate-700">Tiêu đề ca lâm sàng</Label>
              <Input
                required
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="rounded-none h-10 border-slate-200 text-sm"
              />
            </div>

            <DialogFooter className="pt-4 border-t border-slate-100 flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingCbd(null)}
                className="rounded-none text-xs h-9 px-4 cursor-pointer"
              >
                Hủy bỏ
              </Button>
              <Button
                type="submit"
                disabled={savingEdit}
                className="rounded-none bg-[#0A3268] hover:bg-blue-800 text-white text-xs font-bold h-9 px-5 cursor-pointer disabled:opacity-50"
              >
                {savingEdit ? "Đang lưu..." : "Cập nhật ca bệnh"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent className="rounded-none border border-slate-200 bg-white p-6 shadow-xl max-w-md">
          <AlertDialogHeader className="space-y-2">
            <AlertDialogTitle className="text-base font-bold text-slate-900">
              Xác nhận xóa cấu hình ca bệnh?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-slate-500 leading-relaxed">
              Bạn có chắc chắn muốn xóa vĩnh viễn ca bệnh{" "}
              <span className="font-mono font-bold text-slate-800">{deleteTarget?.code}</span> dạng DRAFT này khỏi hệ thống? Thao tác này không thể hoàn tác.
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
              Xóa ca bệnh
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

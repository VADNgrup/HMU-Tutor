"use client";

import { useEffect, useState } from "react";
import {
  fetchCaseMiniCexConfigs,
  setCaseMiniCexConfigStatus,
  copyCaseMiniCexConfigVersion,
  deleteCaseMiniCexConfig,
  fetchCaseCbdConfigs,
  setCaseCbdConfigStatus,
  copyCaseCbdConfigVersion,
  deleteCaseCbdConfig,
} from "../services/admin.api";
import {
  CaseMiniCEXConfigItem,
  CaseCBDConfigItem,
  ClinicalCaseConfigStatus,
} from "../types/admin.types";
import { notifyAdminError, notifyAdminSuccess } from "../utils/admin-error";
import { MedicalRecordManagement } from "./MedicalRecordManagement";
import { CaseConfigForm } from "./CaseConfigForm";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
  DialogHeader,
  DialogTitle,
  DialogDescription,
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
  Tooltip,
  TooltipTrigger,
  TooltipContent,
  TooltipProvider,
} from "@/components/ui/tooltip";
import {
  Plus,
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
  const [activeTab, setActiveTab] = useState<"medical" | "minicex" | "cbd">("medical");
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
  const [creatingType, setCreatingType] = useState<"minicex" | "cbd" | null>(null);
  const [loadError, setLoadError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; code: string; type: "minicex" | "cbd" } | null>(null);
  const [medicalRevision, setMedicalRevision] = useState(0);
  const [createMedicalTrigger, setCreateMedicalTrigger] = useState(0);

  const handleRefresh = () => {
    if (activeTab === "medical") {
      setMedicalRevision((v) => v + 1);
    } else {
      loadData();
    }
  };

  const handleCreate = () => {
    if (activeTab === "medical") {
      setCreateMedicalTrigger((v) => v + 1);
    } else {
      setCreatingType(activeTab);
    }
  };

  const loadData = async () => {
    try {
      setLoading(true);
      setLoadError("");
      const loadAllMini = async () => {
        const items: CaseMiniCEXConfigItem[] = [];
        let offset = 0;
        while (true) { const res = await fetchCaseMiniCexConfigs(100, offset); items.push(...res.items); offset += res.items.length; if (!res.items.length || offset >= res.total) break; }
        return { items };
      };
      const loadAllCbd = async () => {
        const items: CaseCBDConfigItem[] = [];
        let offset = 0;
        while (true) { const res = await fetchCaseCbdConfigs(100, offset); items.push(...res.items); offset += res.items.length; if (!res.items.length || offset >= res.total) break; }
        return { items };
      };
      const [miniRes, cbdRes] = await Promise.allSettled([loadAllMini(), loadAllCbd()]);
      if (miniRes.status === "rejected" || cbdRes.status === "rejected") setLoadError("Không tải được đầy đủ cấu hình ca bệnh. Vui lòng làm mới danh sách.");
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
      await setCaseMiniCexConfigStatus(id, newStatus);
      setMiniCexList((prev) => prev.map((item) => (item.id === id ? { ...item, status: newStatus } : item)));
      notifyAdminSuccess(`Đã cập nhật trạng thái sang ${newStatus}`);
    } catch (err) {
      notifyAdminError(err, "Lỗi cập nhật trạng thái Mini-CEX");
    } finally {
      setActionLoading(null);
    }
  };

  const handleCopyMiniCex = async (id: string) => {
    setActionLoading(id);
    try {
      const newVersion = await copyCaseMiniCexConfigVersion(id);
      setMiniCexList((prev) => [newVersion, ...prev]);
      setEditingMiniCex(newVersion);
      notifyAdminSuccess("Nhân bản Mini-CEX thành công", `Đã tạo phiên bản v${newVersion.version}`);
    } catch (err) {
      notifyAdminError(err, "Lỗi nhân bản Mini-CEX");
    } finally {
      setActionLoading(null);
    }
  };

  const handleCbdStatusChange = async (id: string, newStatus: ClinicalCaseConfigStatus) => {
    setActionLoading(id);
    try {
      await setCaseCbdConfigStatus(id, newStatus);
      setCbdList((prev) => prev.map((item) => (item.id === id ? { ...item, status: newStatus } : item)));
      notifyAdminSuccess(`Đã cập nhật trạng thái sang ${newStatus}`);
    } catch (err) {
      notifyAdminError(err, "Lỗi cập nhật trạng thái CBD");
    } finally {
      setActionLoading(null);
    }
  };

  const handleCopyCbd = async (id: string) => {
    setActionLoading(id);
    try {
      const newVersion = await copyCaseCbdConfigVersion(id);
      setCbdList((prev) => [newVersion, ...prev]);
      setEditingCbd(newVersion);
      notifyAdminSuccess("Nhân bản CBD thành công", `Đã tạo phiên bản v${newVersion.version}`);
    } catch (err) {
      notifyAdminError(err, "Lỗi nhân bản CBD");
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
      notifyAdminSuccess("Đã xóa cấu hình ca bệnh thành công");
      setDeleteTarget(null);
      setCurrentPage(1);
    } catch (err) {
      notifyAdminError(err, "Không thể xóa ca bệnh (chỉ được xóa bản DRAFT chưa từng qua sử dụng)");
    } finally {
      setActionLoading(null);
    }
  };

  const handleOpenEditMiniCex = (item: CaseMiniCEXConfigItem) => {
    if (item.status === "DRAFT" && !item.is_used) {
      setEditingMiniCex(item);
    } else {
      void handleCopyMiniCex(item.id);
    }
  };
  const handleOpenEditCbd = (item: CaseCBDConfigItem) => {
    if (item.status === "DRAFT" && !item.is_used) {
      setEditingCbd(item);
    } else {
      void handleCopyCbd(item.id);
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
            Quản trị Ca bệnh & Đánh giá Lâm sàng (Mini-CEX / CBD)
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Quản lý vòng đời ca bệnh, kịch bản khám lâm sàng có quan sát Mini-CEX và thảo luận ca bệnh CBD
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <Button
            variant="outline"
            onClick={handleRefresh}
            disabled={loading}
            className="rounded-none h-11 px-5 text-sm font-semibold gap-2 border-slate-200 cursor-pointer hover:bg-slate-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            <span>Làm mới danh sách</span>
          </Button>

          <Button
            onClick={handleCreate}
            className="bg-[#0A3268] hover:bg-blue-800 text-white rounded-none h-11 px-5 font-bold text-sm shadow-sm gap-2 shrink-0 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>
              {activeTab === "medical"
                ? "Thêm ca bệnh mới"
                : activeTab === "minicex"
                ? "Thêm cấu hình Mini-CEX"
                : "Thêm cấu hình CBD"}
            </span>
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-white p-2 rounded-none shadow-xs">
        <button onClick={() => { setActiveTab("medical"); setCurrentPage(1); }} className={`flex items-center gap-2 px-5 py-2.5 rounded-none text-xs font-bold cursor-pointer ${activeTab === "medical" ? "bg-[#0A3268] text-white" : "text-slate-600 hover:bg-slate-100"}`}>
          <Stethoscope className="h-4 w-4" /><span>Cấu hình ca bệnh</span>
        </button>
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
          <span>Cấu hình Mini-CEX ({miniCexList.length})</span>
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
          <span>Cấu hình CBD ({cbdList.length})</span>
        </button>
      </div>

      {activeTab === "medical" ? (
        <MedicalRecordManagement
          createTrigger={createMedicalTrigger}
          refreshTrigger={medicalRevision}
        />
      ) : (
        <>
          {loadError && <p role="alert" className="text-sm text-red-600">{loadError}</p>}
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
                {paginatedList.map((c, idx) => {
                  const itemIndex = (currentPage - 1) * pageSize + idx + 1;
                  const topicCodes = [...new Set("questions" in c ? c.questions.flatMap(q => q.topic_competency.map(p => p.topic_code)) : c.observations.flatMap(o => o.topic_competencies.map(p => p.topic_code)))];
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
                        {topicCodes && topicCodes.length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-1">
                            {topicCodes.map((tc: string) => (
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
                          {"difficulty_level" in c ? formatDifficulty(c.difficulty_level) : formatMode(c.mode)}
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
                                  onClick={() => ("difficulty_level" in c ? handleOpenEditMiniCex(c) : handleOpenEditCbd(c))}
                                  disabled={actionLoading !== null}
                                  className="h-8 w-8 text-slate-500 hover:text-[#0A3268] hover:bg-slate-100 rounded-none cursor-pointer"
                                >
                                  <Edit2 className="h-4 w-4" />
                                </Button>
                              }
                            />
                            <TooltipContent side="top">{c.status === "DRAFT" && !c.is_used ? "Chỉnh sửa ca bệnh" : "Tạo bản nháp mới để chỉnh sửa"}</TooltipContent>
                          </Tooltip>

                          <Tooltip>
                            <TooltipTrigger
                              render={
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => ("difficulty_level" in c ? setSelectedMiniCex(c) : setSelectedCbd(c))}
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

        </>
      )}

      <Dialog open={!!selectedMiniCex || !!selectedCbd || !!editingMiniCex || !!editingCbd || !!creatingType} onOpenChange={(open) => {
        if (!open) { setSelectedMiniCex(null); setSelectedCbd(null); setEditingMiniCex(null); setEditingCbd(null); setCreatingType(null); }
      }}>
        <DialogContent className="sm:max-w-4xl lg:max-w-5xl w-[95vw] max-h-[90vh] overflow-y-auto rounded-none p-6 sm:p-8 bg-white">
          <DialogHeader>
            <DialogTitle>{selectedMiniCex || selectedCbd ? "Chi tiết cấu hình" : creatingType ? "Thêm cấu hình" : "Chỉnh sửa cấu hình"} {selectedMiniCex || editingMiniCex || creatingType === "minicex" ? "Mini-CEX" : "CBD"}</DialogTitle>
            <DialogDescription>Bệnh án, năng lực và nội dung đánh giá.</DialogDescription>
          </DialogHeader>
          {(selectedMiniCex || selectedCbd || editingMiniCex || editingCbd || creatingType) && <CaseConfigForm
            key={`${creatingType || "existing"}-${(selectedMiniCex || selectedCbd || editingMiniCex || editingCbd)?.id || "new"}-${!!selectedMiniCex || !!selectedCbd}`}
            kind={selectedMiniCex || editingMiniCex || creatingType === "minicex" ? "minicex" : "cbd"}
            item={selectedMiniCex || selectedCbd || editingMiniCex || editingCbd || undefined}
            readOnly={!!selectedMiniCex || !!selectedCbd}
            onClose={() => { setSelectedMiniCex(null); setSelectedCbd(null); setEditingMiniCex(null); setEditingCbd(null); setCreatingType(null); }}
            onSaved={() => { setEditingMiniCex(null); setEditingCbd(null); setCreatingType(null); setCurrentPage(1); loadData(); }}
          />}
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

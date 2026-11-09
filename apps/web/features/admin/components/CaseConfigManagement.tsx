"use client";

import { useEffect, useState } from "react";
import {
  fetchCaseMiniCexConfigs,
  setCaseMiniCexConfigStatus,
  copyCaseMiniCexConfigVersion,
  fetchCaseCbdConfigs,
  setCaseCbdConfigStatus,
  copyCaseCbdConfigVersion,
} from "../services/admin.api";
import {
  CaseMiniCEXConfigItem,
  CaseCBDConfigItem,
  ClinicalCaseConfigStatus,
} from "../types/admin.types";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
import { Spinner } from "@/components/common/Spinner";
import {
  Stethoscope,
  HelpCircle,
  Copy,
  Eye,
  CheckCircle2,
  Archive,
  RefreshCw,
} from "lucide-react";

export function CaseConfigManagement() {
  const [activeTab, setActiveTab] = useState<"minicex" | "cbd">("minicex");
  const [miniCexList, setMiniCexList] = useState<CaseMiniCEXConfigItem[]>([]);
  const [cbdList, setCbdList] = useState<CaseCBDConfigItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const [selectedMiniCex, setSelectedMiniCex] = useState<CaseMiniCEXConfigItem | null>(null);
  const [selectedCbd, setSelectedCbd] = useState<CaseCBDConfigItem | null>(null);

  const loadData = async () => {
    try {
      setLoading(true);
      const [miniRes, cbdRes] = await Promise.allSettled([
        fetchCaseMiniCexConfigs(),
        fetchCaseCbdConfigs(),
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
      await setCaseMiniCexConfigStatus(id, newStatus);
      await loadData();
    } finally {
      setActionLoading(null);
    }
  };

  const handleCopyMiniCex = async (id: string) => {
    setActionLoading(id);
    try {
      await copyCaseMiniCexConfigVersion(id);
      await loadData();
    } finally {
      setActionLoading(null);
    }
  };

  const handleCbdStatusChange = async (id: string, newStatus: ClinicalCaseConfigStatus) => {
    setActionLoading(id);
    try {
      await setCaseCbdConfigStatus(id, newStatus);
      await loadData();
    } finally {
      setActionLoading(null);
    }
  };

  const handleCopyCbd = async (id: string) => {
    setActionLoading(id);
    try {
      await copyCaseCbdConfigVersion(id);
      await loadData();
    } finally {
      setActionLoading(null);
    }
  };

  const renderStatusBadge = (status: ClinicalCaseConfigStatus) => {
    if (status === "PUBLISHED") {
      return (
        <Badge className="bg-emerald-50 text-emerald-700 border-emerald-300 text-xs font-bold">
          PUBLISHED
        </Badge>
      );
    }
    if (status === "DRAFT") {
      return (
        <Badge variant="outline" className="text-amber-700 border-amber-300 bg-amber-50 text-xs font-bold">
          DRAFT
        </Badge>
      );
    }
    return (
      <Badge variant="outline" className="text-slate-400 border-slate-200 text-xs">
        ARCHIVED
      </Badge>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Cấu hình Ca bệnh Lâm sàng
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Quản lý bộ tiêu chí quan sát Mini-CEX và ngân hàng câu hỏi thảo luận ca bệnh CBD chuẩn HMU
          </p>
        </div>

        <Button
          variant="outline"
          onClick={loadData}
          disabled={loading}
          className="rounded-xl h-10 px-4 text-xs font-semibold gap-2 border-slate-200 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Làm mới</span>
        </Button>
      </div>

      <div className="flex items-center gap-2 border-b border-slate-200 bg-white p-2 rounded-2xl shadow-xs">
        <button
          onClick={() => setActiveTab("minicex")}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
            activeTab === "minicex"
              ? "bg-[#0A3268] text-white"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Stethoscope className="h-4 w-4" />
          <span>Ca bệnh Mini-CEX ({miniCexList.length})</span>
        </button>

        <button
          onClick={() => setActiveTab("cbd")}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
            activeTab === "cbd"
              ? "bg-[#0A3268] text-white"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <HelpCircle className="h-4 w-4" />
          <span>Ca bệnh CBD ({cbdList.length})</span>
        </button>
      </div>

      {loading ? (
        <div className="py-20 flex justify-center">
          <Spinner text="Đang tải danh mục cấu hình ca bệnh..." />
        </div>
      ) : activeTab === "minicex" ? (
        miniCexList.length === 0 ? (
          <Card className="rounded-2xl border-dashed border-slate-200 p-12 text-center bg-white">
            <Stethoscope className="h-12 w-12 text-slate-300 mx-auto mb-3" />
            <h3 className="text-base font-bold text-slate-800">Chưa có ca bệnh Mini-CEX nào</h3>
            <p className="text-sm text-slate-500 mt-1">Hệ thống chưa ghi nhận cấu hình ca khám Mini-CEX.</p>
          </Card>
        ) : (
          <Card className="rounded-2xl border-slate-200/80 bg-white shadow-xs overflow-hidden">
            <Table>
              <TableHeader className="bg-slate-50/70">
                <TableRow>
                  <TableHead className="text-xs font-bold text-slate-700">Mã ca bệnh</TableHead>
                  <TableHead className="text-xs font-bold text-slate-700">Tiêu đề ca lâm sàng</TableHead>
                  <TableHead className="text-xs font-bold text-slate-700 text-center">Version</TableHead>
                  <TableHead className="text-xs font-bold text-slate-700 text-center">Độ khó</TableHead>
                  <TableHead className="text-xs font-bold text-slate-700 text-center">Tiêu chí</TableHead>
                  <TableHead className="text-xs font-bold text-slate-700 text-center">Trạng thái</TableHead>
                  <TableHead className="text-xs font-bold text-slate-700 text-right">Thao tác</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {miniCexList.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-mono text-xs font-bold text-blue-700">
                      {c.code}
                    </TableCell>
                    <TableCell className="text-xs font-semibold text-slate-900 max-w-sm truncate">
                      {c.title}
                    </TableCell>
                    <TableCell className="text-xs font-mono text-center">
                      v{c.version}
                    </TableCell>
                    <TableCell className="text-center">
                      <Badge variant="outline" className="text-slate-600 text-[11px]">
                        {c.difficulty_level || "Medium"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-center font-bold text-slate-700">
                      {c.observations?.length || 0}
                    </TableCell>
                    <TableCell className="text-center">
                      {renderStatusBadge(c.status)}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setSelectedMiniCex(c)}
                          className="h-8 px-2.5 text-xs font-semibold rounded-xl text-blue-700 border-blue-200 hover:bg-blue-50"
                        >
                          <Eye className="h-3.5 w-3.5 mr-1" />
                          Chi tiết
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={actionLoading === c.id}
                          onClick={() => handleCopyMiniCex(c.id)}
                          className="h-8 px-2 text-xs rounded-xl"
                          title="Tạo bản sao version mới"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </Button>
                        {c.status !== "PUBLISHED" ? (
                          <Button
                            size="sm"
                            disabled={actionLoading === c.id}
                            onClick={() => handleMiniCexStatusChange(c.id, "PUBLISHED")}
                            className="h-8 px-2.5 text-xs font-semibold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                            Phát hành
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={actionLoading === c.id}
                            onClick={() => handleMiniCexStatusChange(c.id, "ARCHIVED")}
                            className="h-8 px-2 text-xs rounded-xl text-slate-500"
                            title="Lưu trữ"
                          >
                            <Archive className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        )
      ) : (
        cbdList.length === 0 ? (
          <Card className="rounded-2xl border-dashed border-slate-200 p-12 text-center bg-white">
            <HelpCircle className="h-12 w-12 text-slate-300 mx-auto mb-3" />
            <h3 className="text-base font-bold text-slate-800">Chưa có ca bệnh CBD nào</h3>
            <p className="text-sm text-slate-500 mt-1">Hệ thống chưa ghi nhận cấu hình ca biện luận CBD.</p>
          </Card>
        ) : (
          <Card className="rounded-2xl border-slate-200/80 bg-white shadow-xs overflow-hidden">
            <Table>
              <TableHeader className="bg-slate-50/70">
                <TableRow>
                  <TableHead className="text-xs font-bold text-slate-700">Mã ca bệnh</TableHead>
                  <TableHead className="text-xs font-bold text-slate-700">Tiêu đề ca biện luận</TableHead>
                  <TableHead className="text-xs font-bold text-slate-700 text-center">Version</TableHead>
                  <TableHead className="text-xs font-bold text-slate-700 text-center">Chế độ</TableHead>
                  <TableHead className="text-xs font-bold text-slate-700 text-center">Số câu hỏi</TableHead>
                  <TableHead className="text-xs font-bold text-slate-700 text-center">Trạng thái</TableHead>
                  <TableHead className="text-xs font-bold text-slate-700 text-right">Thao tác</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {cbdList.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-mono text-xs font-bold text-blue-700">
                      {c.code}
                    </TableCell>
                    <TableCell className="text-xs font-semibold text-slate-900 max-w-sm truncate">
                      {c.title}
                    </TableCell>
                    <TableCell className="text-xs font-mono text-center">
                      v{c.version}
                    </TableCell>
                    <TableCell className="text-center">
                      <Badge className="bg-blue-50 text-blue-700 border-blue-200 text-[11px] font-bold">
                        {c.mode || "basic"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-center font-bold text-slate-700">
                      {c.questions?.length || 0}
                    </TableCell>
                    <TableCell className="text-center">
                      {renderStatusBadge(c.status)}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setSelectedCbd(c)}
                          className="h-8 px-2.5 text-xs font-semibold rounded-xl text-blue-700 border-blue-200 hover:bg-blue-50"
                        >
                          <Eye className="h-3.5 w-3.5 mr-1" />
                          Chi tiết
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={actionLoading === c.id}
                          onClick={() => handleCopyCbd(c.id)}
                          className="h-8 px-2 text-xs rounded-xl"
                          title="Tạo bản sao version mới"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </Button>
                        {c.status !== "PUBLISHED" ? (
                          <Button
                            size="sm"
                            disabled={actionLoading === c.id}
                            onClick={() => handleCbdStatusChange(c.id, "PUBLISHED")}
                            className="h-8 px-2.5 text-xs font-semibold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                            Phát hành
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={actionLoading === c.id}
                            onClick={() => handleCbdStatusChange(c.id, "ARCHIVED")}
                            className="h-8 px-2 text-xs rounded-xl text-slate-500"
                            title="Lưu trữ"
                          >
                            <Archive className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        )
      )}

      {/* Mini-CEX Detail Dialog */}
      <Dialog open={selectedMiniCex !== null} onOpenChange={(open) => !open && setSelectedMiniCex(null)}>
        <DialogContent className="sm:max-w-3xl rounded-3xl p-6 bg-white border border-slate-200 max-h-[85vh] flex flex-col">
          <DialogHeader className="pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <DialogTitle className="text-lg font-bold text-slate-900">
                {selectedMiniCex?.title}
              </DialogTitle>
              {selectedMiniCex && renderStatusBadge(selectedMiniCex.status)}
            </div>
            <DialogDescription className="text-xs text-slate-500 font-mono">
              Mã ca: {selectedMiniCex?.code} • Version: v{selectedMiniCex?.version}
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto py-3 space-y-4 text-xs">
            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-100 space-y-1.5">
              <span className="font-bold text-slate-800">Chủ đề lâm sàng (Topics):</span>
              <div className="flex flex-wrap gap-1.5">
                {selectedMiniCex?.topic_codes?.map((tc) => (
                  <Badge key={tc} variant="outline" className="text-[11px] font-mono bg-white">
                    {tc}
                  </Badge>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="font-bold text-slate-800 text-sm">
                Danh sách tiêu chuẩn quan sát lâm sàng ({selectedMiniCex?.observations?.length || 0})
              </h4>
              <div className="space-y-2">
                {selectedMiniCex?.observations?.map((obs, idx) => (
                  <div key={obs.code || idx} className="p-3 rounded-xl border border-slate-200 bg-white space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-blue-700 font-mono text-[11px]">{obs.code}</span>
                      <div className="flex gap-1">
                        {obs.topic_codes?.map((t) => (
                          <span key={t} className="text-[10px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                            {t}
                          </span>
                        ))}
                      </div>
                    </div>
                    <p className="text-slate-700 text-xs leading-relaxed">{obs.description}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* CBD Detail Dialog */}
      <Dialog open={selectedCbd !== null} onOpenChange={(open) => !open && setSelectedCbd(null)}>
        <DialogContent className="sm:max-w-3xl rounded-3xl p-6 bg-white border border-slate-200 max-h-[85vh] flex flex-col">
          <DialogHeader className="pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <DialogTitle className="text-lg font-bold text-slate-900">
                {selectedCbd?.title}
              </DialogTitle>
              {selectedCbd && renderStatusBadge(selectedCbd.status)}
            </div>
            <DialogDescription className="text-xs text-slate-500 font-mono">
              Mã ca: {selectedCbd?.code} • Version: v{selectedCbd?.version} • Mode: {selectedCbd?.mode}
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto py-3 space-y-4 text-xs">
            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-100 space-y-1.5">
              <span className="font-bold text-slate-800">Chủ đề liên kết (Topics):</span>
              <div className="flex flex-wrap gap-1.5">
                {selectedCbd?.topic_codes?.map((tc) => (
                  <Badge key={tc} variant="outline" className="text-[11px] font-mono bg-white">
                    {tc}
                  </Badge>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="font-bold text-slate-800 text-sm">
                Bộ câu hỏi thảo luận biện luận ca bệnh ({selectedCbd?.questions?.length || 0} câu)
              </h4>
              <div className="space-y-3">
                {selectedCbd?.questions?.map((q, idx) => (
                  <div key={q.code || idx} className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-blue-700 font-mono text-xs">
                        #{idx + 1} • {q.code}
                      </span>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="text-[11px] text-slate-600">
                          {q.difficulty_level}
                        </Badge>
                        <Badge className="bg-slate-100 text-slate-700 text-[10px] font-mono">
                          {q.criterion_code}
                        </Badge>
                      </div>
                    </div>
                    <p className="text-slate-900 font-medium text-xs leading-relaxed">
                      {q.prompt}
                    </p>
                    {q.reference_answer && (
                      <div className="p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-100 text-emerald-950 text-[11px] leading-relaxed">
                        <span className="font-bold text-emerald-800 block mb-0.5">Đáp án chuẩn tham chiếu:</span>
                        {q.reference_answer}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

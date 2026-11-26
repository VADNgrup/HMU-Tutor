"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Boxes, FileArchive, FolderOpen, ListChecks, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StationManagementTable } from "@/features/admin/components/StationManagementTable";
import { StationPackageUploader } from "@/features/admin/components/StationPackageUploader";
import { StationPreviewModal } from "@/features/admin/components/StationPreviewModal";
import type {
  StationAdminItem,
  StationPreviewResponse,
} from "@/features/admin/services/osce-station-admin.api";
import { fetchClinical3DBanks } from "../services/studio.api";
import type { StationBankItem } from "../types/studio.types";
import { AssetLibraryTab } from "./AssetLibraryTab";
import { CreateStationBankModal } from "./CreateStationBankModal";
import { DeleteStationConfirmModal } from "./DeleteStationConfirmModal";
import { StationEditor } from "./StationEditor";
import { TemplatePreviewModal } from "./TemplatePreviewModal";

type MainTab = "list" | "create" | "library";
type BuilderMode = "visual" | "zip";

export function OsceStudioPage() {
  const [activeTab, setActiveTab] = useState<MainTab>("list");
  const [builderMode, setBuilderMode] = useState<BuilderMode>("visual");
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const [banks, setBanks] = useState<StationBankItem[]>([]);
  const [zipBankId, setZipBankId] = useState("");
  const [bankModalOpen, setBankModalOpen] = useState(false);

  const [editingStationId, setEditingStationId] = useState<string | null>(null);
  const [templatePreviewStationId, setTemplatePreviewStationId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    title: string;
    station_code: string;
  } | null>(null);

  const [previewState, setPreviewState] = useState<{
    isOpen: boolean;
    url: string;
    title: string;
    code?: string;
    stationId?: string;
    previewData?: StationPreviewResponse | null;
  }>({
    isOpen: false,
    url: "",
    title: "",
  });

  const loadBanks = useCallback(async () => {
    try {
      const list = await fetchClinical3DBanks();
      setBanks(list);
      if (list.length > 0 && !zipBankId) {
        setZipBankId(list[0]._id);
      }
    } catch {
      setBanks([]);
    }
  }, [zipBankId]);

  useEffect(() => {
    loadBanks();
  }, [loadBanks]);

  const handleBankCreated = (bank: StationBankItem) => {
    setBanks((prev) => [bank, ...prev]);
    setZipBankId(bank._id);
  };

  const handleOpenPreview = (
    previewUrl: string,
    title: string,
    code?: string,
    previewData?: StationPreviewResponse,
    stationId?: string
  ) => {
    setPreviewState({
      isOpen: true,
      url: previewUrl,
      title,
      code,
      stationId,
      previewData: previewData || null,
    });
  };

  const handleEditStation = (item: StationAdminItem) => {
    setEditingStationId(item.id);
    setBuilderMode("visual");
    setActiveTab("create");
  };

  const handleSavedStation = () => {
    setEditingStationId(null);
    setRefreshTrigger((prev) => prev + 1);
    setActiveTab("list");
  };

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            OSCE Studio
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Quản lý, thiết kế và phát hành trạm thi mô phỏng 2D/3D.
          </p>
        </div>

        <div className="inline-flex border border-slate-200 bg-white p-1">
          <button
            type="button"
            onClick={() => {
              setEditingStationId(null);
              setActiveTab("list");
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold transition-colors cursor-pointer ${
              activeTab === "list"
                ? "bg-[#0A3268] text-white"
                : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            }`}
          >
            <ListChecks className="h-4 w-4" />
            <span>Danh sách trạm</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setEditingStationId(null);
              setActiveTab("create");
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold transition-colors cursor-pointer ${
              activeTab === "create"
                ? "bg-[#0A3268] text-white"
                : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            }`}
          >
            <Plus className="h-4 w-4" />
            <span>{editingStationId ? "Chỉnh sửa trạm" : "Tạo trạm mới"}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setEditingStationId(null);
              setActiveTab("library");
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold transition-colors cursor-pointer ${
              activeTab === "library"
                ? "bg-[#0A3268] text-white"
                : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            }`}
          >
            <FolderOpen className="h-4 w-4" />
            <span>Kho tài nguyên</span>
          </button>
        </div>
      </div>

      {activeTab === "list" && (
        <StationManagementTable
          onOpenPreview={handleOpenPreview}
          onOpenTemplatePreview={(item) => setTemplatePreviewStationId(item.id)}
          onEditStation={handleEditStation}
          onDeleteStation={(item) =>
            setDeleteTarget({
              id: item.id,
              title: item.title,
              station_code: item.station_code,
            })
          }
          refreshTrigger={refreshTrigger}
        />
      )}

      {activeTab === "create" && (
        <div className="space-y-5">
          {!editingStationId && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setBuilderMode("visual")}
                className={`flex items-center gap-3 border p-4 text-left transition-colors cursor-pointer ${
                  builderMode === "visual"
                    ? "border-[#0A3268] bg-blue-50/50"
                    : "border-slate-200 bg-white hover:border-slate-300"
                }`}
              >
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center ${
                    builderMode === "visual"
                      ? "bg-[#0A3268] text-white"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  <Boxes className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-900">
                    Thiết kế trực quan (2D / 3D)
                  </p>
                  <p className="text-xs text-slate-500">
                    Đặt mốc giải phẫu, sắp xếp bước, chọn vùng ảnh, nghe đếm nhịp
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setBuilderMode("zip")}
                className={`flex items-center gap-3 border p-4 text-left transition-colors cursor-pointer ${
                  builderMode === "zip"
                    ? "border-[#0A3268] bg-blue-50/50"
                    : "border-slate-200 bg-white hover:border-slate-300"
                }`}
              >
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center ${
                    builderMode === "zip"
                      ? "bg-[#0A3268] text-white"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  <FileArchive className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-900">
                    Tải gói mô phỏng nâng cao (.zip)
                  </p>
                  <p className="text-xs text-slate-500">
                    Nạp gói mô phỏng 3D đóng gói sẵn cho kỹ thuật chuyên sâu
                  </p>
                </div>
              </button>
            </div>
          )}

          {builderMode === "visual" ? (
            <StationEditor
              banks={banks}
              editingStationId={editingStationId}
              onBankCreated={handleBankCreated}
              onSaved={handleSavedStation}
              onCancelEdit={() => {
                setEditingStationId(null);
                setActiveTab("list");
              }}
            />
          ) : (
            <div className="space-y-4">
              <div className="border border-slate-200 bg-white p-4">
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Ngân hàng đề thi
                </label>
                <div className="flex gap-2">
                  <select
                    value={zipBankId}
                    onChange={(e) => setZipBankId(e.target.value)}
                    className="h-9 flex-1 border border-slate-200 bg-white px-3 text-sm text-slate-800 focus:border-[#0A3268] focus:outline-none"
                  >
                    <option value="">-- Chọn ngân hàng đề thi --</option>
                    {banks.map((b) => (
                      <option key={b._id} value={b._id}>
                        {b.title} ({b.specialty} - {b.subject})
                      </option>
                    ))}
                  </select>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setBankModalOpen(true)}
                    className="rounded-none text-xs gap-1 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Tạo mới
                  </Button>
                </div>
              </div>

              <StationPackageUploader
                stationBankId={zipBankId || undefined}
                onUploadSuccess={() => {
                  setRefreshTrigger((prev) => prev + 1);
                }}
                onOpenPreview={handleOpenPreview}
              />
            </div>
          )}
        </div>
      )}

      {activeTab === "library" && <AssetLibraryTab />}

      <StationPreviewModal
        isOpen={previewState.isOpen}
        onClose={() => setPreviewState((prev) => ({ ...prev, isOpen: false }))}
        previewUrl={previewState.url}
        stationTitle={previewState.title}
        stationCode={previewState.code}
        stationId={previewState.stationId}
        previewData={previewState.previewData}
      />

      <TemplatePreviewModal
        open={Boolean(templatePreviewStationId)}
        onClose={() => setTemplatePreviewStationId(null)}
        stationId={templatePreviewStationId}
      />

      <DeleteStationConfirmModal
        open={Boolean(deleteTarget)}
        station={deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onDeleted={() => setRefreshTrigger((prev) => prev + 1)}
      />

      <CreateStationBankModal
        open={bankModalOpen}
        onClose={() => setBankModalOpen(false)}
        onCreated={handleBankCreated}
      />
    </div>
  );
}

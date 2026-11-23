"use client";

import React, { useState } from "react";
import { StationPackageUploader } from "@/features/admin/components/StationPackageUploader";
import { StationManagementTable } from "@/features/admin/components/StationManagementTable";
import { StationPreviewModal } from "@/features/admin/components/StationPreviewModal";
import {
  StationUploadSuccess,
  StationPreviewResponse,
} from "@/features/admin/services/osce-station-admin.api";

export default function OsceStationsAdminPage() {
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [previewState, setPreviewState] = useState<{
    isOpen: boolean;
    url: string | null;
    title: string;
    code?: string;
    stationId?: string;
    previewData?: StationPreviewResponse | null;
  }>({
    isOpen: false,
    url: null,
    title: "",
    previewData: null,
  });

  const handleUploadSuccess = (_result: StationUploadSuccess) => {
    setRefreshTrigger((prev) => prev + 1);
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

  const handleClosePreview = () => {
    setPreviewState((prev) => ({ ...prev, isOpen: false }));
  };

  return (
    <div className="space-y-8 pb-12">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Quản lý Trạm thi Mô phỏng OSCE 3D
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Tải lên gói trạm thi (.zip), kiểm tra mốc giải phẫu, xem trước mô phỏng và quản lý ngân hàng đề thi.
        </p>
      </div>

      <StationPackageUploader
        onUploadSuccess={handleUploadSuccess}
        onOpenPreview={handleOpenPreview}
      />

      <div>
        <div className="mb-4">
          <h2 className="text-lg font-bold text-slate-900">Danh mục Trạm thi trong Hệ thống</h2>
          <p className="text-xs text-slate-500">
            Danh sách các trạm thi mô phỏng 3D đã sẵn sàng phục vụ kỳ thi.
          </p>
        </div>

        <StationManagementTable
          onOpenPreview={handleOpenPreview}
          refreshTrigger={refreshTrigger}
        />
      </div>

      <StationPreviewModal
        isOpen={previewState.isOpen}
        onClose={handleClosePreview}
        previewUrl={previewState.url}
        stationTitle={previewState.title}
        stationCode={previewState.code}
        stationId={previewState.stationId}
        previewData={previewState.previewData}
      />
    </div>
  );
}

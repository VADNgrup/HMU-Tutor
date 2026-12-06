"use client";

import React, { useState, useRef, DragEvent, ChangeEvent } from "react";
import { UploadCloud, FileArchive, CheckCircle2, AlertTriangle, Eye, RefreshCw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { uploadStationPackage, StationUploadSuccess } from "../services/osce-station-admin.api";

interface StationPackageUploaderProps {
  stationBankId?: string;
  onUploadSuccess?: (result: StationUploadSuccess) => void;
  onOpenPreview?: (
    previewUrl: string,
    title: string,
    code?: string,
    previewData?: any,
    stationId?: string
  ) => void;
}

export function StationPackageUploader({
  stationBankId,
  onUploadSuccess,
  onOpenPreview,
}: StationPackageUploaderProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadResult, setUploadResult] = useState<StationUploadSuccess | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      validateAndSetFile(files[0]);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      validateAndSetFile(files[0]);
    }
  };

  const validateAndSetFile = (file: File) => {
    setErrorMessage(null);
    setUploadResult(null);
    if (!file.name.toLowerCase().endsWith(".zip")) {
      setErrorMessage("Vui lòng chỉ tải lên tệp nén định dạng .zip của gói trạm thi.");
      setSelectedFile(null);
      return;
    }
    if (file.size > 250 * 1024 * 1024) {
      setErrorMessage("Dung lượng tệp vượt quá giới hạn 250MB.");
      setSelectedFile(null);
      return;
    }
    setSelectedFile(file);
  };

  const handleUpload = async () => {
    if (!selectedFile || isUploading) return;
    if (!stationBankId) {setErrorMessage("Chọn kho có chuyên ngành trước khi tải gói ZIP."); return;}

    setIsUploading(true);
    setUploadProgress(0);
    setErrorMessage(null);

    try {
      const res = await uploadStationPackage(selectedFile, stationBankId, (pct) => {
        setUploadProgress(pct);
      });
      setUploadResult(res);
      setSelectedFile(null);
      if (onUploadSuccess) {
        onUploadSuccess(res);
      }
    } catch (err: any) {
      setErrorMessage(err.message || "Tải lên gói trạm thất bại");
    } finally {
      setIsUploading(false);
    }
  };

  const handleReset = () => {
    setSelectedFile(null);
    setUploadResult(null);
    setErrorMessage(null);
    setUploadProgress(0);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h3 className="text-lg font-bold text-slate-900">Tải lên Gói Trạm thi 3D</h3>
          <p className="text-sm text-slate-500">
            Hỗ trợ tệp <span className="font-semibold text-slate-700">.zip</span> chứa{" "}
            <code className="rounded bg-slate-100 px-1 py-0.5 text-xs text-blue-600">station_manifest.json</code>{" "}
            và thư mục bản dựng <code className="rounded bg-slate-100 px-1 py-0.5 text-xs text-blue-600">dist/</code>.
          </p>
        </div>
        {uploadResult && (
          <Button variant="outline" size="sm" onClick={handleReset} className="gap-1.5 text-slate-600">
            <RefreshCw className="h-4 w-4" />
            <span>Nạp trạm khác</span>
          </Button>
        )}
      </div>

      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        accept=".zip"
        className="hidden"
      />

      {!selectedFile && !uploadResult && !isUploading && (
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 text-center transition-all cursor-pointer ${
            isDragging
              ? "border-blue-500 bg-blue-50/50 scale-[0.99]"
              : "border-slate-300 hover:border-blue-400 hover:bg-slate-50/50"
          }`}
        >
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 shadow-xs">
            <UploadCloud className="h-7 w-7" />
          </div>
          <p className="text-sm font-semibold text-slate-800">
            Kéo thả tệp gói trạm (.zip) vào đây hoặc bấm để chọn tệp
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Dung lượng tối đa 250MB. Hệ thống sẽ tự động quét kiểm tra mốc giải phẫu trong file 3D.
          </p>
        </div>
      )}

      {selectedFile && !isUploading && !uploadResult && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-100 text-blue-600">
                <FileArchive className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900">{selectedFile.name}</p>
                <p className="text-xs text-slate-500">{formatFileSize(selectedFile.size)}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={handleReset} className="h-9 w-9 p-0 text-slate-500">
                <X className="h-4 w-4" />
              </Button>
              <Button onClick={handleUpload} className="bg-blue-600 hover:bg-blue-700 text-white font-semibold">
                Nạp trạm vào hệ thống
              </Button>
            </div>
          </div>
        </div>
      )}

      {isUploading && (
        <div className="rounded-xl border border-blue-200 bg-blue-50/30 p-5">
          <div className="mb-2 flex items-center justify-between text-xs font-semibold">
            <span className="text-blue-900">
              {uploadProgress < 100
                ? `Đang tải lên (${uploadProgress}%)...`
                : "Đang xử lý gói trạm..."}
            </span>
            <span className="text-blue-600">{uploadProgress}%</span>
          </div>
          <Progress value={uploadProgress} className="h-2" />
        </div>
      )}

      {errorMessage && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-sm font-bold text-red-900">Tải lên không thành công</p>
              <p className="text-xs text-red-700 whitespace-pre-wrap leading-relaxed">{errorMessage}</p>
            </div>
          </div>
        </div>
      )}

      {uploadResult && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-5">
          <div className="flex items-start justify-between">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="h-6 w-6 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="text-base font-bold text-slate-900">{uploadResult.title}</h4>
                  <Badge className="bg-emerald-600 text-white hover:bg-emerald-600 text-xs">
                    {uploadResult.status}
                  </Badge>
                </div>
                <p className="mt-0.5 text-xs text-slate-600">
                  Mã trạm: <span className="font-semibold text-slate-900">{uploadResult.station_code}</span> | Chuyên khoa:{" "}
                  <span className="font-semibold text-slate-900">{uploadResult.specialty}</span> | Thời gian:{" "}
                  <span className="font-semibold text-slate-900">{uploadResult.time_limit}s</span>
                </p>
              </div>
            </div>

            {uploadResult.preview_url && onOpenPreview && (
              <Button
                onClick={() =>
                  onOpenPreview(
                    uploadResult.preview_url,
                    uploadResult.title,
                    uploadResult.station_code,
                    undefined,
                    uploadResult.station_id
                  )
                }
                className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs font-semibold"
              >
                <Eye className="h-4 w-4" />
                <span>Xem trước ngay</span>
              </Button>
            )}
          </div>

          <div className="mt-4 pt-3 border-t border-emerald-100 flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-700">Mốc giải phẫu phát hiện ({uploadResult.landmarks_detected.length}):</span>
            {uploadResult.landmarks_detected.length > 0 ? (
              uploadResult.landmarks_detected.map((lm) => (
                <span
                  key={lm}
                  className="inline-flex items-center rounded-md bg-white px-2 py-0.5 text-xs font-mono font-medium text-emerald-800 border border-emerald-200 shadow-2xs"
                >
                  {lm}
                </span>
              ))
            ) : (
              <span className="text-xs text-slate-500 italic">Không có mốc LM_ (Trạm sử dụng tương tác tùy biến)</span>
            )}
            <span className="ml-auto text-xs text-slate-500">
              Tổng số tệp: {uploadResult.asset_count} ({formatFileSize(uploadResult.total_size_bytes)})
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

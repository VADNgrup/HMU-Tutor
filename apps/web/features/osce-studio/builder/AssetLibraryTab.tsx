"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Box,
  Eye,
  Image as ImageIcon,
  Loader2,
  Plus,
  Search,
  Trash2,
  Upload,
  Volume2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  deleteLibraryAsset,
  fetchLibraryAssets,
  uploadLibraryAsset,
} from "../services/studio.api";
import type { LibraryAssetItem } from "../types/studio.types";
import { Model3DCanvas } from "../canvas/Model3DCanvas";

const SPECIALTIES = [
  "Tất cả",
  "Dùng chung",
  "Tim mạch",
  "Hô hấp",
  "Chấn thương chỉnh hình",
  "Nội khoa",
  "Ngoại khoa",
  "Hồi sức Cấp cứu",
];

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function AssetLibraryTab() {
  const [assets, setAssets] = useState<LibraryAssetItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [specialty, setSpecialty] = useState("Tất cả");
  const [mediaType, setMediaType] = useState("ALL");

  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [newFile, setNewFile] = useState<File | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [newSpecialty, setNewSpecialty] = useState("Dùng chung");

  const [previewAsset, setPreviewAsset] = useState<LibraryAssetItem | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadAssets = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchLibraryAssets({
        specialty: specialty === "Tất cả" ? "ALL" : specialty,
        mediaType,
        search,
      });
      setAssets(list);
    } catch {
      setAssets([]);
    } finally {
      setLoading(false);
    }
  }, [specialty, mediaType, search]);

  useEffect(() => {
    loadAssets();
  }, [loadAssets]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFile || !newTitle.trim()) {
      toast.error("Vui lòng chọn tệp và nhập tên tài nguyên.");
      return;
    }
    setUploading(true);
    try {
      await uploadLibraryAsset({
        file: newFile,
        title: newTitle.trim(),
        specialty: newSpecialty,
      });
      toast.success("Đã tải tài nguyên lên kho.");
      setNewFile(null);
      setNewTitle("");
      setUploadOpen(false);
      await loadAssets();
    } catch (err: any) {
      toast.error(err?.message || "Tải tài nguyên lên thất bại.");
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (asset: LibraryAssetItem) => {
    setDeletingId(asset.id);
    try {
      const res = await deleteLibraryAsset(asset.id);
      toast.success(res.message || "Đã xóa tài nguyên thành công.");
      await loadAssets();
    } catch (err: any) {
      toast.error(err?.message || "Không thể xóa tài nguyên.");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border border-slate-200 bg-white p-4">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tài nguyên..."
              className="pl-9 rounded-none"
            />
          </div>

          <select
            value={specialty}
            onChange={(e) => setSpecialty(e.target.value)}
            className="h-9 border border-slate-200 bg-white px-3 text-sm text-slate-700"
          >
            {SPECIALTIES.map((sp) => (
              <option key={sp} value={sp}>
                {sp}
              </option>
            ))}
          </select>

          <select
            value={mediaType}
            onChange={(e) => setMediaType(e.target.value)}
            className="h-9 border border-slate-200 bg-white px-3 text-sm text-slate-700"
          >
            <option value="ALL">Tất cả loại</option>
            <option value="MODEL_3D">Mô hình 3D</option>
            <option value="IMAGE">Hình ảnh</option>
            <option value="AUDIO">Âm thanh</option>
          </select>
        </div>

        <Button
          type="button"
          onClick={() => setUploadOpen(true)}
          className="rounded-none bg-[#0A3268] text-white hover:bg-blue-900 gap-1.5 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Thêm tài nguyên
        </Button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center border border-slate-200 bg-white py-16 text-sm text-slate-500 gap-2">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Đang tải kho tài nguyên...</span>
        </div>
      ) : assets.length === 0 ? (
        <div className="border border-slate-200 bg-white py-16 text-center text-sm text-slate-500">
          Chưa có tài nguyên nào trong kho.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {assets.map((asset) => (
            <div
              key={asset.id}
              className="flex flex-col justify-between border border-slate-200 bg-white p-3.5"
            >
              <div>
                <div className="mb-3 flex h-32 items-center justify-center overflow-hidden border border-slate-100 bg-slate-50">
                  {asset.media_type === "IMAGE" ? (
                    <img
                      src={asset.url}
                      alt={asset.title}
                      className="h-full w-full object-contain"
                    />
                  ) : asset.preview_url ? (
                    <img
                      src={asset.preview_url}
                      alt={asset.title}
                      className="h-full w-full object-contain"
                    />
                  ) : asset.media_type === "MODEL_3D" ? (
                    <Box className="h-9 w-9 text-[#0A3268]" />
                  ) : asset.media_type === "AUDIO" ? (
                    <Volume2 className="h-9 w-9 text-blue-600" />
                  ) : (
                    <ImageIcon className="h-9 w-9 text-slate-400" />
                  )}
                </div>

                <h4 className="text-sm font-semibold text-slate-900 line-clamp-2">
                  {asset.title}
                </h4>
                <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
                  <span>{asset.specialty}</span>
                  <span>{formatBytes(asset.size_bytes)}</span>
                </div>
                {asset.usage_count > 0 && (
                  <p className="mt-1 text-xs font-medium text-blue-700">
                    Đang dùng ở {asset.usage_count} trạm
                  </p>
                )}
              </div>

              <div className="mt-3 flex items-center gap-2 pt-2 border-t border-slate-100">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setPreviewAsset(asset)}
                  className="flex-1 rounded-none text-xs gap-1 cursor-pointer"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Xem
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={deletingId === asset.id || asset.usage_count > 0}
                  onClick={() => handleDelete(asset)}
                  className="rounded-none text-xs text-rose-600 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-40 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={uploadOpen} onOpenChange={(o) => !o && !uploading && setUploadOpen(false)}>
        <DialogContent className="max-w-md rounded-none border border-slate-200 bg-white p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900">
              Thêm tài nguyên vào kho
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleUpload} className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">Tên hiển thị</label>
              <Input
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Ví dụ: Tim người 3D, X-quang ngực"
                className="rounded-none"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">Chuyên khoa</label>
              <select
                value={newSpecialty}
                onChange={(e) => setNewSpecialty(e.target.value)}
                className="h-9 w-full border border-slate-200 bg-white px-3 text-sm text-slate-800"
              >
                {SPECIALTIES.filter((s) => s !== "Tất cả").map((sp) => (
                  <option key={sp} value={sp}>
                    {sp}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">
                Chọn tệp (3D, Hình ảnh hoặc Âm thanh)
              </label>
              <label className="flex cursor-pointer items-center justify-center gap-2 border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-sm text-slate-600 hover:border-[#0A3268]">
                <Upload className="h-4 w-4" />
                <span className="truncate">{newFile ? newFile.name : "Chọn tệp từ máy tính"}</span>
                <input
                  type="file"
                  accept=".glb,.png,.jpg,.jpeg,.webp,.wav,.mp3,.ogg"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      setNewFile(f);
                      if (!newTitle) setNewTitle(f.name.replace(/\.[^.]+$/, ""));
                    }
                  }}
                />
              </label>
            </div>

            <DialogFooter className="gap-2 pt-3 border-t border-slate-100">
              <Button
                type="button"
                variant="outline"
                disabled={uploading}
                onClick={() => setUploadOpen(false)}
                className="rounded-none cursor-pointer"
              >
                Hủy
              </Button>
              <Button
                type="submit"
                disabled={uploading}
                className="rounded-none bg-[#0A3268] text-white hover:bg-blue-900 cursor-pointer"
              >
                {uploading ? (
                  <>
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                    Đang tải lên...
                  </>
                ) : (
                  "Lưu vào kho"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!previewAsset} onOpenChange={(o) => !o && setPreviewAsset(null)}>
        <DialogContent className="max-w-3xl sm:max-w-3xl rounded-none border border-slate-200 bg-white p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900">
              {previewAsset?.title}
            </DialogTitle>
          </DialogHeader>
          {previewAsset?.media_type === "MODEL_3D" ? (
            <Model3DCanvas src={previewAsset.url} className="h-[460px]" />
          ) : previewAsset?.media_type === "IMAGE" ? (
            <div className="flex justify-center border border-slate-200 bg-slate-50 p-4">
              <img
                src={previewAsset.url}
                alt={previewAsset.title}
                className="max-h-[460px] object-contain"
              />
            </div>
          ) : previewAsset?.media_type === "AUDIO" ? (
            <div className="py-8">
              <audio controls src={previewAsset.url} className="w-full" />
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

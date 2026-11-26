"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  BookOpen,
  Box,
  ExternalLink,
  Eye,
  Image as ImageIcon,
  Loader2,
  Pencil,
  Plus,
  RotateCw,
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
  updateLibraryAsset,
  uploadLibraryAsset,
} from "../services/studio.api";
import type { LibraryAssetItem } from "../types/studio.types";
import { Model3DCanvas } from "../canvas/Model3DCanvas";
import { captureGlbThumbnail } from "../canvas/glbThumbnail";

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

const OPEN_MEDICAL_SOURCES = [
  {
    name: "Servier Medical Art",
    detail: "Bộ hình minh họa giải phẫu, sinh lý và dụng cụ y khoa chất lượng cao.",
    license: "CC BY 4.0",
    url: "https://smart.servier.com/",
  },
  {
    name: "Human Atlas · BodyParts3D",
    detail: "Kho mô hình giải phẫu 3D chi tiết theo từng hệ cơ quan (tim, phổi, xương, khớp).",
    license: "CC BY 4.0",
    url: "https://human-atlas.co/",
  },
  {
    name: "PhysioNet · PTB-XL",
    detail: "Kho dữ liệu điện tâm đồ (ECG) và tín hiệu sinh học lâm sàng chuẩn quốc tế.",
    license: "CC BY 4.0",
    url: "https://physionet.org/",
  },
  {
    name: "Wikimedia Commons (Y khoa)",
    detail: "Sơ đồ giải phẫu, X-quang, hình ảnh và âm thanh y khoa mở.",
    license: "Kiểm tra theo từng tệp",
    url: "https://commons.wikimedia.org/",
  },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function mediaTypeLabel(type: string): string {
  if (type === "MODEL_3D") return "Mô hình 3D";
  if (type === "AUDIO") return "Âm thanh";
  return "Hình ảnh 2D";
}

export function AssetLibraryTab() {
  const [assets, setAssets] = useState<LibraryAssetItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [specialty, setSpecialty] = useState("Tất cả");
  const [mediaType, setMediaType] = useState("ALL");

  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [capturingThumb, setCapturingThumb] = useState(false);
  const [newFile, setNewFile] = useState<File | null>(null);
  const [newThumbnail, setNewThumbnail] = useState<File | null>(null);
  const [newThumbPreview, setNewThumbPreview] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [newSpecialty, setNewSpecialty] = useState("Dùng chung");
  const [newFolderLabel, setNewFolderLabel] = useState("");
  const [newAuthor, setNewAuthor] = useState("");
  const [newLicense, setNewLicense] = useState("");
  const [newAttribution, setNewAttribution] = useState("");
  const [newSourceUrl, setNewSourceUrl] = useState("");

  const [editingAsset, setEditingAsset] = useState<LibraryAssetItem | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editSpecialty, setEditSpecialty] = useState("Dùng chung");
  const [editFolderLabel, setEditFolderLabel] = useState("");
  const [editAuthor, setEditAuthor] = useState("");
  const [editLicense, setEditLicense] = useState("");
  const [editAttribution, setEditAttribution] = useState("");
  const [editSourceUrl, setEditSourceUrl] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const [previewAsset, setPreviewAsset] = useState<LibraryAssetItem | null>(null);
  const [sourcesOpen, setSourcesOpen] = useState(false);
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

  useEffect(() => {
    return () => {
      if (newThumbPreview) URL.revokeObjectURL(newThumbPreview);
    };
  }, [newThumbPreview]);

  const resetUploadForm = () => {
    if (newThumbPreview) URL.revokeObjectURL(newThumbPreview);
    setNewFile(null);
    setNewThumbnail(null);
    setNewThumbPreview("");
    setNewTitle("");
    setNewSpecialty("Dùng chung");
    setNewFolderLabel("");
    setNewAuthor("");
    setNewLicense("");
    setNewAttribution("");
    setNewSourceUrl("");
  };

  const handleSelectUploadFile = async (file: File) => {
    setNewFile(file);
    if (!newTitle) {
      setNewTitle(file.name.replace(/\.[^.]+$/, ""));
    }
    if (newThumbPreview) {
      URL.revokeObjectURL(newThumbPreview);
      setNewThumbPreview("");
    }
    setNewThumbnail(null);

    if (file.name.toLowerCase().endsWith(".glb")) {
      setCapturingThumb(true);
      const captured = await captureGlbThumbnail(file);
      if (captured) {
        setNewThumbnail(captured);
        setNewThumbPreview(URL.createObjectURL(captured));
      }
      setCapturingThumb(false);
    }
  };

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
        thumbnail: newThumbnail,
        title: newTitle.trim(),
        specialty: newSpecialty,
        folderLabel: newFolderLabel.trim(),
        author: newAuthor.trim(),
        license: newLicense.trim(),
        attribution: newAttribution.trim(),
        sourceUrl: newSourceUrl.trim() || undefined,
      });
      toast.success("Đã tải tài nguyên lên kho.");
      resetUploadForm();
      setUploadOpen(false);
      await loadAssets();
    } catch (err: any) {
      toast.error(err?.message || "Tải tài nguyên lên thất bại.");
    } finally {
      setUploading(false);
    }
  };

  const openEditDialog = (asset: LibraryAssetItem) => {
    setEditingAsset(asset);
    setEditTitle(asset.title);
    setEditSpecialty(asset.specialty || "Dùng chung");
    setEditFolderLabel(asset.folder_label || "");
    setEditAuthor(asset.author || "");
    setEditLicense(asset.license || "");
    setEditAttribution(asset.attribution || "");
    setEditSourceUrl(asset.source_url || "");
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAsset || !editTitle.trim()) return;
    setSavingEdit(true);
    try {
      const res = await updateLibraryAsset(editingAsset.id, {
        title: editTitle.trim(),
        specialty: editSpecialty,
        folder_label: editFolderLabel.trim(),
        author: editAuthor.trim(),
        license: editLicense.trim(),
        attribution: editAttribution.trim(),
        source_url: editSourceUrl.trim(),
      });
      toast.success(res.message || "Đã cập nhật tài nguyên.");
      setEditingAsset(null);
      await loadAssets();
    } catch (err: any) {
      toast.error(err?.message || "Cập nhật tài nguyên thất bại.");
    } finally {
      setSavingEdit(false);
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
    <div className="grid grid-cols-1 lg:grid-cols-[270px_minmax(0,1fr)] gap-5 items-start">
      <aside className="border border-slate-200 bg-white p-4 space-y-4 lg:sticky lg:top-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Kho tư liệu dùng chung
          </p>
          <h2 className="mt-0.5 text-base font-bold text-slate-900">
            Thư viện tài nguyên{" "}
            <span className="text-sm font-medium text-slate-400">({assets.length})</span>
          </h2>
          <p className="mt-1 text-xs text-slate-500 leading-relaxed">
            Lưu trữ mô hình 3D, hình ảnh giải phẫu và âm thanh lâm sàng để dùng lại cho nhiều trạm thi.
          </p>
        </div>

        <Button
          type="button"
          onClick={() => setUploadOpen(true)}
          className="w-full rounded-none bg-[#0A3268] text-white hover:bg-blue-900 gap-1.5 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Thêm tài nguyên mới
        </Button>

        <div className="space-y-3 pt-2 border-t border-slate-100">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Tìm kiếm</label>
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tên, nhóm, tác giả..."
                className="h-9 pl-8 rounded-none text-xs"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Chuyên khoa</label>
            <select
              value={specialty}
              onChange={(e) => setSpecialty(e.target.value)}
              className="h-9 w-full border border-slate-200 bg-white px-2.5 text-xs text-slate-700"
            >
              {SPECIALTIES.map((sp) => (
                <option key={sp} value={sp}>
                  {sp}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Loại tài nguyên</label>
            <div className="grid grid-cols-2 gap-1.5">
              {[
                { value: "ALL", label: "Tất cả" },
                { value: "MODEL_3D", label: "Mô hình 3D" },
                { value: "IMAGE", label: "Hình ảnh" },
                { value: "AUDIO", label: "Âm thanh" },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setMediaType(opt.value)}
                  className={`border px-2 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    mediaType === opt.value
                      ? "border-[#0A3268] bg-blue-50 text-[#0A3268]"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={() => setSourcesOpen(true)}
            className="flex w-full items-center justify-between border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:border-[#0A3268]/40 hover:bg-blue-50/40 hover:text-[#0A3268] transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5">
              <BookOpen className="h-3.5 w-3.5" />
              <span>Nguồn tư liệu y khoa mở</span>
            </span>
            <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
          </button>
        </div>
      </aside>

      <section className="space-y-4">
        <div className="flex items-center justify-between border border-slate-200 bg-white px-4 py-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Tài nguyên sẵn sàng sử dụng
            </p>
            <h3 className="text-sm font-bold text-slate-900">
              {assets.length} tài nguyên phù hợp bộ lọc
            </h3>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={loadAssets}
            disabled={loading}
            className="rounded-none gap-1.5 text-xs cursor-pointer"
          >
            <RotateCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Làm mới
          </Button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center border border-slate-200 bg-white py-20 text-sm text-slate-500 gap-2">
            <Loader2 className="h-4 w-4 animate-spin text-[#0A3268]" />
            <span>Đang tải kho tài nguyên...</span>
          </div>
        ) : assets.length === 0 ? (
          <div className="flex flex-col items-center justify-center border border-slate-200 bg-white py-20 px-6 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center bg-slate-100 text-slate-400">
              <ImageIcon className="h-6 w-6" />
            </div>
            <p className="text-sm font-semibold text-slate-800">Chưa có tài nguyên nào</p>
            <p className="mt-1 text-xs text-slate-500 max-w-sm">
              Tải mô hình giải phẫu 3D, hình ảnh minh họa hoặc âm thanh lâm sàng để dùng chung cho các trạm OSCE.
            </p>
            <Button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="mt-4 rounded-none bg-[#0A3268] text-white hover:bg-blue-900 gap-1.5 text-xs cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Thêm tài nguyên đầu tiên
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {assets.map((asset) => (
              <article
                key={asset.id}
                className="group flex flex-col justify-between border border-slate-200 bg-white transition-all hover:border-[#0A3268]/50 hover:shadow-sm"
              >
                <div>
                  <div className="relative flex h-40 items-center justify-center overflow-hidden border-b border-slate-100 bg-[#f4f6f2]">
                    {asset.media_type === "IMAGE" ? (
                      <img
                        src={asset.url}
                        alt={asset.title}
                        className="h-full w-full object-contain p-2 transition-transform duration-200 group-hover:scale-[1.03]"
                        loading="lazy"
                      />
                    ) : asset.preview_url ? (
                      <img
                        src={asset.preview_url}
                        alt={asset.title}
                        className="h-full w-full object-contain p-2 transition-transform duration-200 group-hover:scale-[1.03]"
                        loading="lazy"
                      />
                    ) : asset.media_type === "MODEL_3D" ? (
                      <div className="flex flex-col items-center gap-1.5 text-[#0A3268]">
                        <Box className="h-9 w-9" />
                        <span className="text-[11px] font-medium text-slate-500">Mô hình 3D</span>
                      </div>
                    ) : asset.media_type === "AUDIO" ? (
                      <div className="flex flex-col items-center gap-1.5 text-blue-700">
                        <Volume2 className="h-9 w-9" />
                        <span className="text-[11px] font-medium text-slate-500">Tệp âm thanh</span>
                      </div>
                    ) : (
                      <ImageIcon className="h-9 w-9 text-slate-400" />
                    )}

                    <span className="absolute right-2 bottom-2 border border-slate-200 bg-white/95 px-2 py-0.5 text-[10px] font-bold text-[#0A3268]">
                      {mediaTypeLabel(asset.media_type)}
                    </span>
                  </div>

                  <div className="p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span className="truncate font-medium text-slate-600">
                        {asset.folder_label || asset.specialty}
                      </span>
                      <span className="shrink-0">{formatBytes(asset.size_bytes)}</span>
                    </div>

                    <h4 className="text-sm font-bold text-slate-900 line-clamp-2 min-h-[2.5rem]">
                      {asset.title}
                    </h4>

                    {(asset.author || asset.license) && (
                      <p className="text-[11px] text-slate-500 truncate">
                        {[asset.author, asset.license].filter(Boolean).join(" · ")}
                      </p>
                    )}

                    {asset.usage_count > 0 && (
                      <p className="text-[11px] font-semibold text-[#0A3268]">
                        Đang sử dụng ở {asset.usage_count} trạm thi
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 border-t border-slate-100 bg-slate-50/70 px-3 py-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setPreviewAsset(asset)}
                    className="h-8 flex-1 rounded-none bg-white text-xs gap-1 cursor-pointer"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Xem
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => openEditDialog(asset)}
                    className="h-8 rounded-none bg-white px-2.5 text-xs gap-1 cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Sửa
                  </Button>
                  {asset.source_url && (
                    <a
                      href={asset.source_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-8 w-8 items-center justify-center border border-slate-200 bg-white text-slate-500 hover:text-[#0A3268]"
                      title="Mở nguồn tài nguyên"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={deletingId === asset.id || asset.usage_count > 0}
                    onClick={() => handleDelete(asset)}
                    title={
                      asset.usage_count > 0
                        ? "Tài nguyên đang được dùng trong trạm thi"
                        : "Xóa khỏi kho"
                    }
                    className="h-8 w-8 rounded-none bg-white p-0 text-rose-600 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-40 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <Dialog
        open={uploadOpen}
        onOpenChange={(o) => {
          if (!o && !uploading) {
            setUploadOpen(false);
          }
        }}
      >
        <DialogContent className="max-w-lg rounded-none border border-slate-200 bg-white p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900">
              Thêm tài nguyên vào kho dùng chung
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleUpload} className="space-y-3.5 pt-2">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">
                Chọn tệp (Mô hình 3D, Hình ảnh hoặc Âm thanh)
              </label>
              <label className="flex cursor-pointer items-center justify-center gap-2 border border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-sm text-slate-600 hover:border-[#0A3268]">
                <Upload className="h-4 w-4" />
                <span className="truncate">{newFile ? newFile.name : "Chọn tệp từ máy tính"}</span>
                <input
                  type="file"
                  accept=".glb,.png,.jpg,.jpeg,.webp,.svg,.wav,.mp3,.ogg"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleSelectUploadFile(f);
                  }}
                />
              </label>
            </div>

            {newFile?.name.toLowerCase().endsWith(".glb") && (
              <div className="flex items-center gap-3 border border-slate-200 bg-[#f4f6f2] p-2.5">
                <div className="flex h-16 w-20 shrink-0 items-center justify-center overflow-hidden border border-slate-200 bg-white">
                  {capturingThumb ? (
                    <Loader2 className="h-4 w-4 animate-spin text-[#0A3268]" />
                  ) : newThumbPreview ? (
                    <img
                      src={newThumbPreview}
                      alt="Ảnh đại diện 3D"
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <Box className="h-5 w-5 text-slate-400" />
                  )}
                </div>
                <div className="flex-1 text-xs">
                  <p className="font-semibold text-slate-800">
                    {capturingThumb
                      ? "Đang tạo ảnh đại diện từ mô hình 3D..."
                      : newThumbPreview
                      ? "Đã tạo sẵn ảnh đại diện mô hình 3D"
                      : "Có thể chọn ảnh đại diện minh họa"}
                  </p>
                  <label className="mt-1 inline-block cursor-pointer text-[11px] font-medium text-[#0A3268] underline">
                    Đổi ảnh đại diện khác
                    <input
                      type="file"
                      accept=".png,.jpg,.jpeg,.webp,.svg"
                      className="hidden"
                      onChange={(e) => {
                        const tf = e.target.files?.[0];
                        if (!tf) return;
                        if (newThumbPreview) URL.revokeObjectURL(newThumbPreview);
                        setNewThumbnail(tf);
                        setNewThumbPreview(URL.createObjectURL(tf));
                      }}
                    />
                  </label>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Tên hiển thị *</label>
                <Input
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Ví dụ: Tim người giải phẫu 3D"
                  className="rounded-none text-sm"
                  required
                />
              </div>

              <div className="space-y-1">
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
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Nhóm tư liệu</label>
                <Input
                  value={newFolderLabel}
                  onChange={(e) => setNewFolderLabel(e.target.value)}
                  placeholder="Ví dụ: Giải phẫu tim mạch"
                  className="rounded-none text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Tác giả / Nguồn</label>
                <Input
                  value={newAuthor}
                  onChange={(e) => setNewAuthor(e.target.value)}
                  placeholder="Ví dụ: Servier / BodyParts3D"
                  className="rounded-none text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Giấy phép</label>
                <Input
                  value={newLicense}
                  onChange={(e) => setNewLicense(e.target.value)}
                  placeholder="Ví dụ: CC BY 4.0"
                  className="rounded-none text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Liên kết nguồn</label>
                <Input
                  type="url"
                  value={newSourceUrl}
                  onChange={(e) => setNewSourceUrl(e.target.value)}
                  placeholder="https://..."
                  className="rounded-none text-sm"
                />
              </div>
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
                disabled={uploading || capturingThumb}
                className="rounded-none bg-[#0A3268] text-white hover:bg-blue-900 cursor-pointer"
              >
                {uploading ? (
                  <>
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                    Đang lưu...
                  </>
                ) : (
                  "Lưu vào kho"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!editingAsset} onOpenChange={(o) => !o && !savingEdit && setEditingAsset(null)}>
        <DialogContent className="max-w-lg rounded-none border border-slate-200 bg-white p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900">
              Chỉnh sửa thông tin tài nguyên
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveEdit} className="space-y-3.5 pt-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Tên hiển thị</label>
                <Input
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="rounded-none text-sm"
                  required
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Chuyên khoa</label>
                <select
                  value={editSpecialty}
                  onChange={(e) => setEditSpecialty(e.target.value)}
                  className="h-9 w-full border border-slate-200 bg-white px-3 text-sm text-slate-800"
                >
                  {SPECIALTIES.filter((s) => s !== "Tất cả").map((sp) => (
                    <option key={sp} value={sp}>
                      {sp}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Nhóm tư liệu</label>
                <Input
                  value={editFolderLabel}
                  onChange={(e) => setEditFolderLabel(e.target.value)}
                  className="rounded-none text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Tác giả / Đơn vị</label>
                <Input
                  value={editAuthor}
                  onChange={(e) => setEditAuthor(e.target.value)}
                  className="rounded-none text-sm"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Giấy phép</label>
                <Input
                  value={editLicense}
                  onChange={(e) => setEditLicense(e.target.value)}
                  className="rounded-none text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Liên kết nguồn</label>
                <Input
                  type="url"
                  value={editSourceUrl}
                  onChange={(e) => setEditSourceUrl(e.target.value)}
                  className="rounded-none text-sm"
                />
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Ghi chú bản quyền</label>
              <textarea
                rows={2}
                value={editAttribution}
                onChange={(e) => setEditAttribution(e.target.value)}
                className="w-full border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-[#0A3268] focus:outline-none"
              />
            </div>
            <DialogFooter className="gap-2 pt-3 border-t border-slate-100">
              <Button
                type="button"
                variant="outline"
                disabled={savingEdit}
                onClick={() => setEditingAsset(null)}
                className="rounded-none cursor-pointer"
              >
                Hủy
              </Button>
              <Button
                type="submit"
                disabled={savingEdit}
                className="rounded-none bg-[#0A3268] text-white hover:bg-blue-900 cursor-pointer"
              >
                {savingEdit ? "Đang lưu..." : "Lưu thay đổi"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={sourcesOpen} onOpenChange={setSourcesOpen}>
        <DialogContent className="max-w-xl rounded-none border border-slate-200 bg-white p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900">
              Nguồn tư liệu y khoa mở tham khảo
            </DialogTitle>
          </DialogHeader>
          <p className="text-xs text-slate-500">
            Khi sử dụng tài nguyên từ các kho mở, vui lòng lưu thông tin tác giả và giấy phép để đảm bảo ghi công đầy đủ.
          </p>
          <div className="space-y-2.5 pt-1">
            {OPEN_MEDICAL_SOURCES.map((src) => (
              <div
                key={src.name}
                className="flex items-start justify-between gap-3 border border-slate-200 bg-slate-50/70 p-3"
              >
                <div className="space-y-0.5">
                  <p className="text-sm font-bold text-slate-900">{src.name}</p>
                  <p className="text-xs text-slate-600">{src.detail}</p>
                  <span className="inline-block border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-[#0A3268]">
                    {src.license}
                  </span>
                </div>
                <a
                  href={src.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center border border-slate-200 bg-white text-[#0A3268] hover:bg-blue-50"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            ))}
          </div>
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
            <div className="flex justify-center border border-slate-200 bg-[#f4f6f2] p-4">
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

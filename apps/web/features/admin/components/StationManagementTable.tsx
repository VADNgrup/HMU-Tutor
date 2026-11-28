"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Box,
  Clock,
  Eye,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  List,
  MapPin,
  PauseCircle,
  Pencil,
  PlayCircle,
  RotateCw,
  Search,
  Stethoscope,
  Trash2,
  Volume2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  fetchAdminStations,
  updateStationStatus,
  fetchStationPreviewUrl,
  StationAdminItem,
  StationPreviewResponse,
} from "../services/osce-station-admin.api";

interface StationManagementTableProps {
  onOpenPreview: (
    previewUrl: string,
    title: string,
    code?: string,
    previewData?: StationPreviewResponse,
    stationId?: string
  ) => void;
  onOpenTemplatePreview?: (item: StationAdminItem) => void;
  onEditStation?: (item: StationAdminItem) => void;
  onDeleteStation?: (item: StationAdminItem) => void;
  refreshTrigger?: number;
}

const INTERACTION_LABELS: Record<string, string> = {
  "hotspot-sequence": "Chạm mốc giải phẫu",
  sequence: "Sắp xếp quy trình",
  "image-region": "Chọn vùng trên ảnh",
  "audio-count": "Nghe và đếm nhịp",
};

function specialtyDotClass(specialty: string): string {
  const key = (specialty || "").toLowerCase();
  if (key.includes("tim")) return "bg-rose-500";
  if (key.includes("hô hấp") || key.includes("phổi")) return "bg-sky-500";
  if (key.includes("cấp cứu") || key.includes("hồi sức")) return "bg-amber-500";
  if (key.includes("xương") || key.includes("chấn thương")) return "bg-emerald-600";
  return "bg-[#0A3268]";
}

function interactionLabelFor(item: StationAdminItem): string {
  if (item.runtime_mode === "DECLARATIVE_TEMPLATE") {
    return INTERACTION_LABELS[item.interaction_type || ""] || "Thiết kế trực quan";
  }
  return "Gói mô phỏng 3D";
}

function mediaBadgeFor(item: StationAdminItem): string {
  if (item.runtime_mode !== "DECLARATIVE_TEMPLATE") return "Mô phỏng 3D";
  if (item.media_mode === "MODEL_3D") return "Mô hình 3D";
  if (item.media_mode === "AUDIO_ONLY") return "Âm thanh";
  return "Hình ảnh 2D";
}

export function StationManagementTable({
  onOpenPreview,
  onOpenTemplatePreview,
  onEditStation,
  onDeleteStation,
  refreshTrigger = 0,
}: StationManagementTableProps) {
  const [stations, setStations] = useState<StationAdminItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [specialtyFilter, setSpecialtyFilter] = useState("ALL");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadStations = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchAdminStations({ limit: 50 });
      setStations(res.items || []);
    } catch {
      setStations([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStations();
  }, [loadStations, refreshTrigger]);

  const handleToggleStatus = async (item: StationAdminItem) => {
    const nextStatus = item.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    setUpdatingId(item.id);
    try {
      await updateStationStatus(item.id, nextStatus);
      setStations((prev) =>
        prev.map((s) => (s.id === item.id ? { ...s, status: nextStatus } : s))
      );
      toast.success(
        nextStatus === "ACTIVE"
          ? `Đã kích hoạt trạm ${item.station_code}.`
          : `Đã tạm dừng trạm ${item.station_code}.`
      );
    } catch (e: any) {
      toast.error(e.message || "Cập nhật trạng thái thất bại");
    } finally {
      setUpdatingId(null);
    }
  };

  const handlePreview = async (item: StationAdminItem) => {
    if (item.runtime_mode === "DECLARATIVE_TEMPLATE") {
      onOpenTemplatePreview?.(item);
      return;
    }
    try {
      const data = await fetchStationPreviewUrl(item.id);
      onOpenPreview(data.preview_url, item.title, item.station_code, data, item.id);
    } catch (e: any) {
      toast.error(e.message || "Không thể xem trước trạm thi");
    }
  };

  const specialtyCounts = stations.reduce<Record<string, number>>((acc, s) => {
    if (s.specialty) {
      acc[s.specialty] = (acc[s.specialty] || 0) + 1;
    }
    return acc;
  }, {});
  const specialties = Object.keys(specialtyCounts);
  const activeCount = stations.filter((s) => s.status === "ACTIVE").length;

  const filteredStations = stations.filter((s) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      s.title.toLowerCase().includes(q) ||
      s.station_code.toLowerCase().includes(q) ||
      s.specialty.toLowerCase().includes(q);
    const matchesStatus = statusFilter === "ALL" || s.status === statusFilter;
    const matchesSpecialty = specialtyFilter === "ALL" || s.specialty === specialtyFilter;
    return matchesSearch && matchesStatus && matchesSpecialty;
  });

  return (
    <div className="space-y-4">
      <div className="border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                placeholder="Tìm theo tên trạm, mã trạm, chuyên khoa..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 rounded-none bg-white"
              />
            </div>

            <Select value={statusFilter} onValueChange={(val) => setStatusFilter(val || "ALL")}>
              <SelectTrigger className="w-[170px] rounded-none bg-white">
                <SelectValue placeholder="Trạng thái" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Tất cả trạng thái</SelectItem>
                <SelectItem value="ACTIVE">Đang hoạt động</SelectItem>
                <SelectItem value="INACTIVE">Tạm dừng</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden sm:inline-block text-xs text-slate-500 mr-1">
              Đang mở <strong className="text-slate-900">{activeCount}</strong>/{stations.length} trạm
            </span>

            <div className="inline-flex border border-slate-200 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  viewMode === "grid"
                    ? "bg-[#0A3268] text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
                title="Hiển thị dạng thư viện"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span>Thư viện</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("list")}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  viewMode === "list"
                    ? "bg-[#0A3268] text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
                title="Hiển thị dạng danh sách"
              >
                <List className="h-3.5 w-3.5" />
                <span>Danh sách</span>
              </button>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={loadStations}
              disabled={loading}
              className="rounded-none gap-1.5 text-slate-600 bg-white cursor-pointer"
            >
              <RotateCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              <span>Làm mới</span>
            </Button>
          </div>
        </div>

        {specialties.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setSpecialtyFilter("ALL")}
              className={`inline-flex items-center gap-1.5 border px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                specialtyFilter === "ALL"
                  ? "border-[#0A3268] bg-[#0A3268] text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900"
              }`}
            >
              <span>Tất cả</span>
              <span
                className={`text-[11px] ${
                  specialtyFilter === "ALL" ? "text-blue-200" : "text-slate-400"
                }`}
              >
                {stations.length}
              </span>
            </button>
            {specialties.map((spec) => {
              const active = specialtyFilter === spec;
              return (
                <button
                  key={spec}
                  type="button"
                  onClick={() => setSpecialtyFilter(spec)}
                  className={`inline-flex items-center gap-1.5 border px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? "border-[#0A3268] bg-blue-50 text-[#0A3268]"
                      : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900"
                  }`}
                >
                  <span className={`h-2 w-2 rounded-full ${specialtyDotClass(spec)}`} />
                  <span>{spec}</span>
                  <span className="text-[11px] text-slate-400">{specialtyCounts[spec]}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center border border-slate-200 bg-white p-16 text-slate-500 text-sm">
          Đang tải thư viện trạm thi...
        </div>
      ) : filteredStations.length === 0 ? (
        <div className="flex flex-col items-center justify-center border border-slate-200 bg-white p-16 text-center">
          <div className="h-12 w-12 bg-slate-100 flex items-center justify-center text-slate-400 mb-3">
            <Layers className="h-6 w-6" />
          </div>
          <p className="text-sm font-semibold text-slate-800">Không tìm thấy trạm thi phù hợp</p>
          <p className="text-xs text-slate-500 mt-1 max-w-sm">
            Chuyển sang mục Tạo trạm mới để thiết kế trực quan hoặc tải gói mô phỏng 3D.
          </p>
        </div>
      ) : viewMode === "grid" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredStations.map((item) => {
            const isActive = item.status === "ACTIVE";
            const isTemplate = item.runtime_mode === "DECLARATIVE_TEMPLATE";
            return (
              <article
                key={item.id}
                className="group flex flex-col justify-between border border-slate-200 bg-white transition-all hover:border-[#0A3268]/50 hover:shadow-sm"
              >
                <div>
                  <div className="flex items-center justify-between px-4 pt-3.5 pb-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                      <span className={`h-2 w-2 rounded-full ${specialtyDotClass(item.specialty)}`} />
                      <span className="truncate max-w-[160px]">{item.specialty}</span>
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-slate-400">
                      {item.station_code}
                    </span>
                  </div>

                  <div className="relative mx-4 flex h-40 items-center justify-center overflow-hidden border border-slate-200/80 bg-[#f4f6f2]">
                    {item.thumbnail_url ? (
                      <img
                        src={item.thumbnail_url}
                        alt={item.title}
                        className="h-full w-full object-contain p-2 transition-transform duration-200 group-hover:scale-[1.03]"
                        loading="lazy"
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center gap-2 text-center px-4">
                        <div className="flex h-12 w-12 items-center justify-center border border-slate-200 bg-white text-[#0A3268]">
                          {item.media_mode === "AUDIO_ONLY" ? (
                            <Volume2 className="h-6 w-6" />
                          ) : item.media_mode === "IMAGE_2D" ? (
                            <ImageIcon className="h-6 w-6" />
                          ) : isTemplate ? (
                            <Box className="h-6 w-6" />
                          ) : (
                            <Stethoscope className="h-6 w-6" />
                          )}
                        </div>
                        <span className="text-[11px] font-medium text-slate-500">
                          {interactionLabelFor(item)}
                        </span>
                      </div>
                    )}

                    <span className="absolute right-2 bottom-2 border border-slate-200 bg-white/95 px-2 py-0.5 text-[10px] font-semibold text-[#0A3268]">
                      {mediaBadgeFor(item)}
                    </span>

                    <span
                      className={`absolute left-2 top-2 border px-2 py-0.5 text-[10px] font-semibold ${
                        isActive
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                          : "border-slate-200 bg-white/95 text-slate-600"
                      }`}
                    >
                      {isActive ? "Đang hoạt động" : "Tạm dừng"}
                    </span>
                  </div>

                  <div className="px-4 pt-3.5 pb-3">
                    <h3 className="text-sm font-bold text-slate-900 leading-snug line-clamp-2 min-h-[2.5rem]">
                      {item.title}
                    </h3>

                    <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-slate-400" />
                        {item.time_limit} giây
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-slate-400" />
                        {item.landmark_count} mục kiểm tra
                      </span>
                    </div>

                    {item.landmarks && item.landmarks.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1">
                        {item.landmarks.slice(0, 3).map((lm) => (
                          <span
                            key={lm}
                            className="border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] text-slate-600 truncate max-w-[130px]"
                          >
                            {lm}
                          </span>
                        ))}
                        {item.landmarks.length > 3 && (
                          <span className="text-[11px] text-slate-400 self-center">
                            +{item.landmarks.length - 3}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-1.5 border-t border-slate-100 bg-slate-50/70 px-3 py-2.5">
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handlePreview(item)}
                      className="h-8 rounded-none gap-1.5 border-blue-200 bg-white px-2.5 text-xs font-medium text-[#0A3268] hover:bg-blue-50 cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>Xem trước</span>
                    </Button>

                    {isTemplate && onEditStation && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => onEditStation(item)}
                        className="h-8 rounded-none gap-1 border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Sửa</span>
                      </Button>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={updatingId === item.id}
                      onClick={() => handleToggleStatus(item)}
                      className="h-8 rounded-none gap-1 border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      {isActive ? (
                        <>
                          <PauseCircle className="h-3.5 w-3.5 text-slate-500" />
                          <span>Tạm dừng</span>
                        </>
                      ) : (
                        <>
                          <PlayCircle className="h-3.5 w-3.5 text-[#0A3268]" />
                          <span>Kích hoạt</span>
                        </>
                      )}
                    </Button>

                    {onDeleteStation && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onDeleteStation(item)}
                        className="h-8 w-8 rounded-none p-0 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                        title="Xóa trạm thi"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="border border-slate-200 bg-white overflow-hidden">
          <div className="divide-y divide-slate-100">
            {filteredStations.map((item) => {
              const isActive = item.status === "ACTIVE";
              const isTemplate = item.runtime_mode === "DECLARATIVE_TEMPLATE";
              return (
                <div
                  key={item.id}
                  className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="flex items-start gap-3.5">
                    <div className="flex h-14 w-20 shrink-0 items-center justify-center overflow-hidden border border-slate-200 bg-[#f4f6f2]">
                      {item.thumbnail_url ? (
                        <img
                          src={item.thumbnail_url}
                          alt={item.title}
                          className="h-full w-full object-contain p-1"
                        />
                      ) : (
                        <Stethoscope className="h-5 w-5 text-[#0A3268]" />
                      )}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm font-bold text-slate-900">{item.title}</h4>
                        <Badge
                          variant="outline"
                          className="rounded-none font-mono text-xs text-[#0A3268] bg-blue-50/60 border-blue-200"
                        >
                          {item.station_code}
                        </Badge>
                        <Badge
                          variant="outline"
                          className={`rounded-none text-xs ${
                            isActive
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                              : "border-slate-200 bg-slate-100 text-slate-600"
                          }`}
                        >
                          {isActive ? "Đang hoạt động" : "Tạm dừng"}
                        </Badge>
                        <Badge
                          variant="secondary"
                          className="rounded-none text-xs bg-slate-100 text-slate-700"
                        >
                          {interactionLabelFor(item)}
                        </Badge>
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                        <span>
                          Chuyên khoa: <strong className="text-slate-700">{item.specialty}</strong>
                        </span>
                        <span>
                          Thời gian: <strong className="text-slate-700">{item.time_limit} giây</strong>
                        </span>
                        <span>
                          Số mục: <strong className="text-slate-700">{item.landmark_count}</strong>
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 self-end md:self-center shrink-0">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handlePreview(item)}
                      className="rounded-none gap-1.5 text-[#0A3268] hover:bg-blue-50 border-blue-200 font-medium cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>Xem trước</span>
                    </Button>

                    {isTemplate && onEditStation && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => onEditStation(item)}
                        className="rounded-none gap-1.5 text-slate-700 hover:bg-slate-100 border-slate-200 font-medium cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Chỉnh sửa</span>
                      </Button>
                    )}

                    <Button
                      variant="outline"
                      size="sm"
                      disabled={updatingId === item.id}
                      onClick={() => handleToggleStatus(item)}
                      className="rounded-none gap-1.5 border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      {isActive ? (
                        <>
                          <PauseCircle className="h-3.5 w-3.5 text-slate-500" />
                          <span>Tạm dừng</span>
                        </>
                      ) : (
                        <>
                          <PlayCircle className="h-3.5 w-3.5 text-[#0A3268]" />
                          <span>Kích hoạt</span>
                        </>
                      )}
                    </Button>

                    {onDeleteStation && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onDeleteStation(item)}
                        className="rounded-none text-slate-400 hover:text-rose-600 hover:bg-rose-50 px-2 cursor-pointer"
                        title="Xóa trạm thi"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Eye, Pencil, Power, RotateCw, Stethoscope, Search, Layers, Trash2 } from "lucide-react";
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
  fetchStationPreviewUrl,
  updateStationStatus,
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
  onEditStation?: (item: StationAdminItem) => void;
  onDeleteStation?: (item: StationAdminItem) => void;
  refreshTrigger?: number;
}

export function StationManagementTable({
  onOpenPreview,
  onEditStation,
  onDeleteStation,
  refreshTrigger = 0,
}: StationManagementTableProps) {
  const [stations, setStations] = useState<StationAdminItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [specialtyFilter, setSpecialtyFilter] = useState<string>("ALL");
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadStations = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchAdminStations();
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
    } catch (e: any) {
      toast.error(e.message || "Cập nhật trạng thái thất bại");
    } finally {
      setUpdatingId(null);
    }
  };

  const handlePreview = async (item: StationAdminItem) => {
    try {
      const data = await fetchStationPreviewUrl(item.id);
      onOpenPreview(data.preview_url, item.title, item.station_code, data, item.id);
    } catch (e: any) {
      toast.error(e.message || "Không thể xem trước trạm thi");
    }
  };

  const specialties = Array.from(new Set(stations.map((s) => s.specialty).filter(Boolean)));

  const filteredStations = stations.filter((s) => {
    const matchesSearch =
      s.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.station_code.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.specialty.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === "ALL" || s.status === statusFilter;
    const matchesSpecialty = specialtyFilter === "ALL" || s.specialty === specialtyFilter;
    return matchesSearch && matchesStatus && matchesSpecialty;
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 items-center gap-2">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              placeholder="Tìm theo tên bài thi, mã trạm..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 bg-white"
            />
          </div>

          <Select value={statusFilter} onValueChange={(val) => setStatusFilter(val || "ALL")}>
            <SelectTrigger className="w-[140px] bg-white">
              <SelectValue placeholder="Trạng thái" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Tất cả trạng thái</SelectItem>
              <SelectItem value="ACTIVE">Hoạt động (ACTIVE)</SelectItem>
              <SelectItem value="INACTIVE">Tạm dừng (INACTIVE)</SelectItem>
            </SelectContent>
          </Select>

          {specialties.length > 0 && (
            <Select value={specialtyFilter} onValueChange={(val) => setSpecialtyFilter(val || "ALL")}>
              <SelectTrigger className="w-[160px] bg-white">
                <SelectValue placeholder="Chuyên khoa" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Tất cả chuyên khoa</SelectItem>
                {specialties.map((spec) => (
                  <SelectItem key={spec} value={spec}>
                    {spec}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={loadStations}
          disabled={loading}
          className="gap-1.5 text-slate-600 bg-white"
        >
          <RotateCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          <span>Làm mới</span>
        </Button>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs">
        {loading ? (
          <div className="flex items-center justify-center p-12 text-slate-400 text-sm">
            Đang tải danh sách trạm thi 3D...
          </div>
        ) : filteredStations.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-12 text-center">
            <div className="h-12 w-12 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400 mb-3">
              <Layers className="h-6 w-6" />
            </div>
            <p className="text-sm font-semibold text-slate-800">Chưa có trạm thi 3D nào</p>
            <p className="text-xs text-slate-500 mt-1 max-w-sm">
              Sử dụng khung nạp bên trên để tải lên gói trạm thi (.zip) đầu tiên cho hệ thống.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredStations.map((item) => (
              <div
                key={item.id}
                className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
              >
                <div className="flex items-start gap-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                    <Stethoscope className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-sm font-bold text-slate-900">{item.title}</h4>
                      <Badge variant="outline" className="font-mono text-xs text-blue-700 bg-blue-50/80 border-blue-200">
                        {item.station_code}
                      </Badge>
                      <Badge
                        className={`text-xs ${
                          item.status === "ACTIVE"
                            ? "bg-emerald-600 hover:bg-emerald-600 text-white"
                            : "bg-slate-400 hover:bg-slate-400 text-white"
                        }`}
                      >
                        {item.status === "ACTIVE" ? "Đang mở" : "Chưa kích hoạt"}
                      </Badge>
                      <Badge variant="secondary" className="text-xs bg-slate-100 text-slate-700">
                        {item.runtime_mode === "DECLARATIVE_TEMPLATE" ? "Trực quan" : "Gói 3D"}
                      </Badge>
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                      <span>Chuyên khoa: <strong className="text-slate-700 font-semibold">{item.specialty}</strong></span>
                      <span>Thời gian: <strong className="text-slate-700 font-semibold">{item.time_limit}s</strong></span>
                      <span>Mốc giải phẫu: <strong className="text-slate-700 font-semibold">{item.landmark_count}</strong></span>
                    </div>

                    {item.landmarks && item.landmarks.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {item.landmarks.slice(0, 5).map((lm) => (
                          <span
                            key={lm}
                            className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-mono text-slate-600"
                          >
                            {lm}
                          </span>
                        ))}
                        {item.landmarks.length > 5 && (
                          <span className="text-[11px] text-slate-400 self-center">
                            +{item.landmarks.length - 5} mốc khác
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end md:self-center shrink-0">
                  {item.runtime_mode === "DECLARATIVE_TEMPLATE" ? (
                    onEditStation && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => onEditStation(item)}
                        className="rounded-none gap-1.5 text-[#0A3268] hover:bg-blue-50 border-slate-200 font-medium cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Chỉnh sửa</span>
                      </Button>
                    )
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handlePreview(item)}
                      className="rounded-none gap-1.5 text-blue-600 hover:text-blue-700 hover:bg-blue-50 border-blue-200 font-medium cursor-pointer"
                    >
                      <Eye className="h-4 w-4" />
                      <span>Xem trước</span>
                    </Button>
                  )}

                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={updatingId === item.id}
                    onClick={() => handleToggleStatus(item)}
                    className={`rounded-none gap-1.5 text-xs font-semibold cursor-pointer ${
                      item.status === "ACTIVE"
                        ? "text-amber-600 hover:text-amber-700 hover:bg-amber-50"
                        : "text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50"
                    }`}
                  >
                    <Power className="h-3.5 w-3.5" />
                    <span>{item.status === "ACTIVE" ? "Tạm dừng" : "Kích hoạt"}</span>
                  </Button>

                  {onDeleteStation && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onDeleteStation(item)}
                      className="rounded-none text-rose-600 hover:text-rose-700 hover:bg-rose-50 px-2 cursor-pointer"
                      title="Xóa trạm thi"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

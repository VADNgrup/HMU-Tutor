"use client";

import React, { useEffect, useState } from "react";
import { Box, Image as ImageIcon, Loader2, Search, Volume2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { fetchLibraryAssets } from "../services/studio.api";
import type { LibraryAssetItem } from "../types/studio.types";

interface AssetLibraryModalProps {
  open: boolean;
  mediaType?: "MODEL_3D" | "IMAGE" | "AUDIO" | "ALL";
  onClose: () => void;
  onSelect: (asset: LibraryAssetItem) => void;
}

export function AssetLibraryModal({
  open,
  mediaType = "ALL",
  onClose,
  onSelect,
}: AssetLibraryModalProps) {
  const [assets, setAssets] = useState<LibraryAssetItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState<string>(mediaType);

  useEffect(() => {
    setFilterType(mediaType);
  }, [mediaType]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    fetchLibraryAssets({ mediaType: filterType, search })
      .then((list) => {
        if (active) setAssets(list);
      })
      .catch(() => {
        if (active) setAssets([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, filterType, search]);

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="max-w-3xl sm:max-w-3xl rounded-none border border-slate-200 bg-white p-6">
        <DialogHeader>
          <DialogTitle className="text-base font-bold text-slate-900">
            Chọn từ kho tài nguyên
          </DialogTitle>
        </DialogHeader>

        <div className="flex flex-col sm:flex-row gap-2 py-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm theo tên tài nguyên..."
              className="pl-9 rounded-none"
            />
          </div>
          {mediaType === "ALL" && (
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className="h-9 border border-slate-200 bg-white px-3 text-sm text-slate-700"
            >
              <option value="ALL">Tất cả định dạng</option>
              <option value="MODEL_3D">Mô hình 3D</option>
              <option value="IMAGE">Hình ảnh</option>
              <option value="AUDIO">Âm thanh</option>
            </select>
          )}
        </div>

        <div className="max-h-[420px] overflow-y-auto border-t border-slate-100 pt-3">
          {loading ? (
            <div className="flex items-center justify-center py-12 text-sm text-slate-500 gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Đang tải...</span>
            </div>
          ) : assets.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Chưa có tài nguyên phù hợp trong kho.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {assets.map((asset) => (
                <div
                  key={asset.id}
                  className="flex flex-col justify-between border border-slate-200 bg-white p-3 hover:border-[#0A3268] transition-colors"
                >
                  <div>
                    <div className="mb-2 flex h-28 items-center justify-center overflow-hidden bg-slate-50 border border-slate-100">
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
                        <Box className="h-8 w-8 text-[#0A3268]" />
                      ) : asset.media_type === "AUDIO" ? (
                        <Volume2 className="h-8 w-8 text-blue-600" />
                      ) : (
                        <ImageIcon className="h-8 w-8 text-slate-400" />
                      )}
                    </div>
                    <p className="text-sm font-semibold text-slate-900 line-clamp-2">
                      {asset.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">{asset.specialty}</p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      onSelect(asset);
                      onClose();
                    }}
                    className="mt-3 w-full rounded-none bg-[#0A3268] text-xs text-white hover:bg-blue-900 cursor-pointer"
                  >
                    Chọn
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

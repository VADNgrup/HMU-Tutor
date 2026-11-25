"use client";

import React, { useState } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { deleteClinicalStation } from "../services/studio.api";

interface DeleteStationConfirmModalProps {
  open: boolean;
  station: { id: string; title: string; station_code: string } | null;
  onClose: () => void;
  onDeleted: () => void;
}

export function DeleteStationConfirmModal({
  open,
  station,
  onClose,
  onDeleted,
}: DeleteStationConfirmModalProps) {
  const [deleting, setDeleting] = useState(false);

  const handleConfirm = async () => {
    if (!station) return;
    setDeleting(true);
    try {
      const res = await deleteClinicalStation(station.id);
      toast.success(res.message || "Đã xóa trạm thi thành công.");
      onDeleted();
      onClose();
    } catch (err: any) {
      toast.error(err?.message || "Không thể xóa trạm thi.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && !deleting && onClose()}>
      <DialogContent className="max-w-md rounded-none border border-slate-200 bg-white p-6">
        <DialogHeader className="space-y-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center bg-rose-50 text-rose-600 border border-rose-200">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <DialogTitle className="text-base font-bold text-slate-900">
              Xác nhận xóa trạm thi
            </DialogTitle>
          </div>
        </DialogHeader>

        {station && (
          <div className="space-y-3 py-2 text-sm text-slate-600">
            <div className="border border-slate-200 bg-slate-50 p-3">
              <p className="font-semibold text-slate-900">{station.title}</p>
              {station.station_code && (
                <p className="mt-0.5 text-xs text-slate-500">Mã trạm: {station.station_code}</p>
              )}
            </div>
            <p>
              Thao tác này sẽ xóa trạm thi khỏi danh sách. Ngân hàng đề thi chung vẫn được giữ nguyên.
            </p>
          </div>
        )}

        <DialogFooter className="gap-2 pt-3 border-t border-slate-100">
          <Button
            type="button"
            variant="outline"
            disabled={deleting}
            onClick={onClose}
            className="rounded-none cursor-pointer"
          >
            Hủy
          </Button>
          <Button
            type="button"
            disabled={deleting}
            onClick={handleConfirm}
            className="rounded-none bg-rose-600 text-white hover:bg-rose-700 cursor-pointer"
          >
            {deleting ? (
              <>
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                Đang xóa...
              </>
            ) : (
              "Xác nhận xóa"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

"use client";

import React, { useState } from "react";
import { Loader2 } from "lucide-react";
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
import { createStationBank } from "../services/studio.api";
import type { StationBankItem } from "../types/studio.types";

const SPECIALTY_OPTIONS = [
  "Nội khoa",
  "Ngoại khoa",
  "Hồi sức Cấp cứu",
  "Tim mạch",
  "Hô hấp",
  "Chấn thương chỉnh hình",
  "Nhi khoa",
  "Sản phụ khoa",
  "Điều dưỡng",
];

interface CreateStationBankModalProps {
  open: boolean;
  defaultSpecialty?: string;
  onClose: () => void;
  onCreated: (bank: StationBankItem) => void;
}

export function CreateStationBankModal({
  open,
  defaultSpecialty = "Nội khoa",
  onClose,
  onCreated,
}: CreateStationBankModalProps) {
  const [title, setTitle] = useState("");
  const [specialty, setSpecialty] = useState(defaultSpecialty);
  const [subject, setSubject] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !subject.trim()) {
      toast.error("Vui lòng nhập đầy đủ tên ngân hàng và chủ đề.");
      return;
    }
    setSaving(true);
    try {
      const created = await createStationBank({
        title: title.trim(),
        specialty: specialty.trim() || "Nội khoa",
        subject: subject.trim(),
      });
      toast.success("Đã tạo ngân hàng đề thi.");
      setTitle("");
      setSubject("");
      onCreated(created);
      onClose();
    } catch (err: any) {
      toast.error(err?.message || "Không thể tạo ngân hàng đề thi.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && !saving && onClose()}>
      <DialogContent className="max-w-md rounded-none border border-slate-200 bg-white p-6">
        <DialogHeader>
          <DialogTitle className="text-base font-bold text-slate-900">
            Tạo ngân hàng đề thi mới
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">Tên ngân hàng</label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ví dụ: Ngân hàng OSCE Tim mạch"
              className="rounded-none"
              required
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">Chuyên khoa</label>
            <select
              value={specialty}
              onChange={(e) => setSpecialty(e.target.value)}
              className="h-9 w-full border border-slate-200 bg-white px-3 text-sm text-slate-800 focus:border-[#0A3268] focus:outline-none"
            >
              {SPECIALTY_OPTIONS.map((spec) => (
                <option key={spec} value={spec}>
                  {spec}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">Chủ đề / Bộ môn</label>
            <Input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Ví dụ: Điện tâm đồ ECG, Hồi sinh tim phổi"
              className="rounded-none"
              required
            />
          </div>

          <DialogFooter className="gap-2 pt-3 border-t border-slate-100">
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={onClose}
              className="rounded-none cursor-pointer"
            >
              Hủy
            </Button>
            <Button
              type="submit"
              disabled={saving}
              className="rounded-none bg-[#0A3268] text-white hover:bg-blue-900 cursor-pointer"
            >
              {saving ? (
                <>
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                  Đang tạo...
                </>
              ) : (
                "Tạo ngân hàng"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

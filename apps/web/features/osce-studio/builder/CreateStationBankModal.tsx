"use client";

import React, { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useConfirmDialog } from "@/components/common/ConfirmDialog";
import { createStationBank, updateStationBank } from "../services/studio.api";
import type { SpecialtyItem, StationBankItem } from "../types/studio.types";
import { authoringFieldClass, Field, Problem } from "./StationAuthoringFields";

interface Props {
  defaultSpecialty?: string;
  bank: StationBankItem | null;
  specialties: SpecialtyItem[];
  onCancel: () => void;
  onSaved: (bank: StationBankItem) => void;
  onStateChange: (state: {dirty: boolean; busy: boolean}) => void;
}

export function StationBankForm({defaultSpecialty = "", bank, specialties, onCancel, onSaved, onStateChange}: Props) {
  const {confirm, confirmationDialog} = useConfirmDialog();
  const [title, setTitle] = useState(bank?.title || "");
  const initialCode = bank ? bank.specialty_code || "" : defaultSpecialty;
  const [code, setCode] = useState(initialCode);
  const [subject, setSubject] = useState(bank?.subject || "");
  const [description, setDescription] = useState(bank?.description || "");
  const [error, setError] = useState<unknown>(null);
  const [saving, setSaving] = useState(false);
  const submitting = useRef(false);
  const dirty = title !== (bank?.title || "") || code !== initialCode
    || subject !== (bank?.subject || "") || description !== (bank?.description || "");

  useEffect(() => {onStateChange({dirty, busy: saving});}, [dirty, saving, onStateChange]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (submitting.current) return;
    if (!title.trim() || (!code && !bank)) {setError(new Error("Nhập tên kho và chọn chuyên ngành.")); return;}
    submitting.current = true;
    setSaving(true); setError(null);
    try {
      if (bank && code && code !== bank.specialty_code && !(await confirm({
        title: "Đổi chuyên ngành của kho", description: "Đổi chuyên ngành sẽ phân loại lại mọi trạm trong kho cho lượt tương lai. Bạn có muốn tiếp tục?",
        confirmLabel: "Đổi chuyên ngành",
      }))) return;
      const payload = {title: title.trim(), subject: subject.trim(), description: description.trim()};
      const result = bank ? await updateStationBank(bank._id, {...payload, ...(code ? {specialty_code: code} : {})})
        : await createStationBank({...payload, specialty_code: code});
      if ("affected_exam_ids" in result && Array.isArray(result.affected_exam_ids) && result.affected_exam_ids.length) {
        toast.warning(`${result.affected_exam_ids.length} đề cần kiểm tra lại nguồn trạm.`);
      }
      onSaved({...result, _id: result._id || result.id || ""});
      toast.success(bank ? "Đã cập nhật kho trạm." : "Đã tạo kho trạm.");
    } catch (error) {setError(error);}
    finally {submitting.current = false; setSaving(false);}
  }

  return <>{confirmationDialog}<form onSubmit={submit} className="space-y-5">
    <Problem error={error} />
    <fieldset disabled={saving} className="grid min-w-0 gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2"><Field label="Tên kho"><input className={authoringFieldClass} required value={title} onChange={e => setTitle(e.target.value)} /></Field></div>
      <Field label="Chuyên ngành"><select className={authoringFieldClass} value={code} onChange={e => setCode(e.target.value)} required={!bank}>
        <option value="" disabled={Boolean(bank?.specialty_code)}>{bank ? "Chưa gán chuyên ngành" : "Chọn chuyên ngành"}</option>
        {code && !specialties.some(item => item.code === code) && <option value={code} disabled>Chuyên ngành không còn trong danh mục</option>}
        {specialties.map(item => <option key={item.code} value={item.code}>{item.name} — {item.major_specialty}</option>)}
      </select></Field>
      <Field label="Chủ đề / Bộ môn"><input className={authoringFieldClass} value={subject} onChange={e => setSubject(e.target.value)} /></Field>
      {specialties.length === 0 && <p className="text-sm text-amber-700 sm:col-span-2">Chưa có danh mục chuyên ngành. Đóng và mở lại quản lý kho để thử tải lại.</p>}
      <div className="sm:col-span-2"><Field label="Mô tả"><textarea rows={5} className={`${authoringFieldClass} [&:is(textarea)]:min-h-32`} value={description} onChange={e => setDescription(e.target.value)} /></Field></div>
    </fieldset>
    <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
      <Button type="button" variant="outline" className="rounded-none" disabled={saving} onClick={onCancel}>Hủy</Button>
      <Button type="submit" className="rounded-none bg-[#0A3268] text-white hover:bg-blue-800" disabled={saving || (!bank && specialties.length === 0)}>{saving ? "Đang lưu…" : "Lưu kho"}</Button>
    </div>
  </form></>;
}

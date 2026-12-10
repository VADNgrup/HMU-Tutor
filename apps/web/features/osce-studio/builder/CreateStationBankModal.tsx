"use client";
import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useConfirmDialog } from "@/components/common/ConfirmDialog";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { createStationBank, fetchSpecialties, updateStationBank } from "../services/studio.api";
import type { SpecialtyItem, StationBankItem } from "../types/studio.types";
import { authoringFieldClass, Field } from "./StationAuthoringFields";
interface Props { open: boolean; defaultSpecialty?: string; bank?: StationBankItem | null; onClose: () => void; onCreated: (bank: StationBankItem) => void }
export function CreateStationBankModal({open, defaultSpecialty = "", bank, onClose, onCreated}: Props) {
  return open ? <BankModalBody open={open} defaultSpecialty={defaultSpecialty} bank={bank} onClose={onClose} onCreated={onCreated} /> : null;
}
function BankModalBody({open, defaultSpecialty = "", bank, onClose, onCreated}: Props) {
  const {confirm, confirmationDialog} = useConfirmDialog();
  const [title, setTitle] = useState(bank?.title || ""); const [code, setCode] = useState(bank?.specialty_code || "");
  const [subject, setSubject] = useState(bank?.subject || ""); const [description, setDescription] = useState(bank?.description || "");
  const [specialties, setSpecialties] = useState<SpecialtyItem[]>([]);
  const [error, setError] = useState(""); const [loading, setLoading] = useState(true); const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!open) return;
    let active = true;
    fetchSpecialties().then(items => {
      if (!active) return; setSpecialties(items);
      setCode(bank?.specialty_code || items.find(item => item.code === defaultSpecialty || item.name === defaultSpecialty)?.code || "");
    }).catch(error => active && setError(error.message)).finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [open, bank, defaultSpecialty, attempt]);
  async function submit(event: React.FormEvent) {
    event.preventDefault(); if (saving) return;
    if (!title.trim() || (!code && !bank)) { setError("Nhập tên kho và chọn chuyên ngành."); return; }
    if (bank && code && code !== bank.specialty_code && !(await confirm({"title": "Đổi chuyên ngành của kho", "description": "Đổi chuyên ngành sẽ phân loại lại mọi trạm trong kho cho lượt tương lai. Bạn có muốn tiếp tục?", "confirmLabel": "Đổi chuyên ngành", "destructive": false}))) return;
    setSaving(true); setError("");
    try {
      const payload = {title: title.trim(), subject: subject.trim(), description: description.trim()};
      const result = bank ? await updateStationBank(bank._id, {...payload, ...(code ? {specialty_code: code} : {})}) : await createStationBank({...payload, specialty_code: code});
      if ("affected_exam_ids" in result && Array.isArray(result.affected_exam_ids) && result.affected_exam_ids.length) toast.warning(`${result.affected_exam_ids.length} đề cần kiểm tra lại nguồn trạm.`);
      onCreated({...result, _id: result._id || result.id || ""}); onClose(); toast.success(bank ? "Đã cập nhật kho trạm." : "Đã tạo kho trạm.");
    } catch (error) { setError(error instanceof Error ? error.message : "Không lưu được kho."); }
    finally { setSaving(false); }
  }
  return <>{confirmationDialog}<Dialog open={open} onOpenChange={value => !value && !saving && onClose()}>
    <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-none bg-white sm:max-w-3xl"><DialogHeader className="border-b border-slate-100 pb-4"><DialogTitle className="text-lg font-semibold">{bank ? "Sửa kho trạm" : "Tạo kho trạm"}</DialogTitle></DialogHeader>
      <form onSubmit={submit} className="space-y-5">
        {error && <div role="alert" className="text-sm text-red-700">{error}{!loading && specialties.length === 0 && <button type="button" className="underline ml-2" onClick={() => {setError(""); setLoading(true); setAttempt(v => v + 1);}}>Tải lại danh mục</button>}</div>}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2"><Field label="Tên kho"><input className={authoringFieldClass} required value={title} onChange={e => setTitle(e.target.value)} /></Field></div>
          <Field label="Chuyên ngành"><select className={authoringFieldClass} disabled={loading || saving} value={code} onChange={e => setCode(e.target.value)} required={!bank}>
            <option value="">{loading ? "Đang tải…" : bank ? "Chưa gán mã chuyên ngành" : "Chọn chuyên ngành"}</option>
            {specialties.map(item => <option key={item.code} value={item.code}>{item.name} — {item.major_specialty}</option>)}
          </select></Field>
          <Field label="Chủ đề / Bộ môn"><input className={authoringFieldClass} value={subject} onChange={e => setSubject(e.target.value)} /></Field>
          {!loading && specialties.length === 0 && <p className="text-sm text-amber-700 sm:col-span-2">Chưa có danh mục chuyên ngành.</p>}
          <div className="sm:col-span-2"><Field label="Mô tả"><textarea rows={5} className={`${authoringFieldClass} [&:is(textarea)]:min-h-32`} value={description} onChange={e => setDescription(e.target.value)} /></Field></div>
        </div>
        <DialogFooter className="rounded-none"><Button type="button" variant="outline" className="rounded-[3px]" disabled={saving} onClick={onClose}>Hủy</Button><Button type="submit" className="rounded-[3px] bg-[#0A3268] text-white hover:bg-blue-800" disabled={saving || loading}>{saving ? "Đang lưu…" : "Lưu kho"}</Button></DialogFooter>
      </form>
    </DialogContent>
  </Dialog></>;
}

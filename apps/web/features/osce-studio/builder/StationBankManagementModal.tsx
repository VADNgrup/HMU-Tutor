"use client";

import React, { useEffect, useRef, useState } from "react";
import { ArrowLeft, Pencil, Plus, RefreshCw, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useConfirmDialog } from "@/components/common/ConfirmDialog";
import { deleteStationBank, fetchSpecialties, fetchStationBanks } from "../services/studio.api";
import type { SpecialtyItem, StationBankItem } from "../types/studio.types";
import { StationBankForm } from "./CreateStationBankModal";
import { authoringFieldClass, Problem } from "./StationAuthoringFields";

interface Props {
  defaultSpecialty?: string;
  onClose: () => void;
  onLoaded: (banks: StationBankItem[], specialties: SpecialtyItem[]) => void;
  onSaved: (bank: StationBankItem) => void;
  onDeleted: (id: string) => void;
}
const buttonClass = "h-9 rounded-none";
const normalize = (value: string) => value.toLocaleLowerCase("vi").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");

export function StationBankManagementModal({defaultSpecialty, onClose, onLoaded, onSaved, onDeleted}: Props) {
  const {confirm, confirmationDialog} = useConfirmDialog();
  const [data, setData] = useState<{banks: StationBankItem[]; specialties: SpecialtyItem[]} | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [editing, setEditing] = useState<StationBankItem | "new" | null>(null);
  const [formState, setFormState] = useState({dirty: false, busy: false});
  const [deleting, setDeleting] = useState<string | null>(null);
  const mutation = useRef(false);
  const [filters, setFilters] = useState({q: "", specialty: "", page: 1});

  useEffect(() => {
    let live = true;
    Promise.all([fetchStationBanks(), fetchSpecialties()]).then(([banks, specialties]) => {
      if (!live) return;
      setData({banks, specialties}); onLoaded(banks, specialties);
    }).catch(error => {if (live) setError(error);}).finally(() => {if (live) setLoading(false);});
    return () => {live = false;};
  }, [retry, onLoaded]);

  async function leave(close: boolean) {
    if (formState.busy || mutation.current) return;
    if (formState.dirty && !(await confirm({title: "Bỏ thay đổi kho?", description: "Thông tin kho chưa được lưu. Bạn có muốn bỏ thay đổi?", confirmLabel: "Bỏ thay đổi", destructive: true}))) return;
    if (close) onClose(); else {setEditing(null); setFormState({dirty: false, busy: false});}
  }
  function edit(bank: StationBankItem | "new") {
    setError(null); setFormState({dirty: false, busy: false}); setEditing(bank);
  }
  function saved(bank: StationBankItem) {
    setData(current => current && {...current, banks: [...current.banks.filter(item => item._id !== bank._id), bank]});
    onSaved(bank); setEditing(null); setFormState({dirty: false, busy: false});
  }
  async function remove(bank: StationBankItem) {
    if (mutation.current) return;
    mutation.current = true;
    try {
      if (!(await confirm({title: "Xóa kho trạm?", description: `Xóa kho “${bank.title}”? Chỉ có thể xóa kho rỗng và không được đề thi sử dụng.`, confirmLabel: "Xóa kho", destructive: true}))) return;
      setDeleting(bank._id); setError(null);
      await deleteStationBank(bank._id);
      setData(current => current && {...current, banks: current.banks.filter(item => item._id !== bank._id)});
      onDeleted(bank._id); toast.success("Đã xóa kho trạm.");
    } catch (error) {setError(error);}
    finally {mutation.current = false; setDeleting(null);}
  }

  const filtered = (data?.banks || []).filter(bank => (!filters.specialty || bank.specialty_code === filters.specialty)
    && normalize(bank.title).includes(normalize(filters.q.trim())))
    .sort((a, b) => a.title.localeCompare(b.title, "vi") || a._id.localeCompare(b._id));
  const pages = Math.max(1, Math.ceil(filtered.length / 10));
  const page = Math.min(filters.page, pages);
  const rows = filtered.slice((page - 1) * 10, page * 10);
  const busy = Boolean(deleting) || formState.busy;

  return <Dialog open onOpenChange={open => {if (!open) void leave(true);}}>
    <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-none bg-white sm:max-w-[960px]" showCloseButton={!busy}>
      {confirmationDialog}
      <DialogHeader className="border-b border-slate-200 pb-4 pr-8">
        <DialogTitle className="text-lg font-semibold text-slate-900">{editing ? editing === "new" ? "Thêm kho trạm" : "Sửa kho trạm" : "Quản lý kho trạm"}</DialogTitle>
        <DialogDescription>{editing ? "Thông tin phân loại và mô tả kho trạm." : "Thêm, sửa và xóa các kho trạm OSCE."}</DialogDescription>
      </DialogHeader>
      {editing ? <div className="space-y-4">
        <Button variant="ghost" className={`${buttonClass} -ml-2 gap-2`} disabled={busy} onClick={() => void leave(false)}><ArrowLeft className="size-4" />Danh sách kho</Button>
        <StationBankForm key={editing === "new" ? "new" : editing._id} bank={editing === "new" ? null : editing} specialties={data?.specialties || []} defaultSpecialty={defaultSpecialty} onCancel={() => void leave(false)} onSaved={saved} onStateChange={setFormState} />
      </div> : <div className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-slate-500">{loading ? "Đang tải danh sách kho…" : `${filtered.length} kho`}</p>
          <div className="flex gap-2">
            <Button variant="outline" className={`${buttonClass} gap-2`} disabled={loading || busy} onClick={() => {setError(null); setLoading(true); setRetry(value => value + 1);}}><RefreshCw className="size-4" />Tải lại</Button>
            <Button className={`${buttonClass} gap-2 bg-[#0A3268] text-white hover:bg-blue-800`} disabled={loading || busy || !data} onClick={() => edit("new")}><Plus className="size-4" />Thêm kho</Button>
          </div>
        </div>
        <Problem error={error} />
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_260px]">
          <div className="relative"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true" /><input aria-label="Tìm kho" className={`${authoringFieldClass} pl-9`} placeholder="Tìm theo tên kho" value={filters.q} onChange={event => setFilters({...filters, q: event.target.value, page: 1})} /></div>
          <select aria-label="Lọc chuyên ngành của kho" className={authoringFieldClass} value={filters.specialty} onChange={event => setFilters({...filters, specialty: event.target.value, page: 1})}><option value="">Tất cả chuyên ngành</option>{data?.specialties.map(item => <option key={item.code} value={item.code}>{item.name}</option>)}</select>
        </div>
        <div className="overflow-x-auto border border-slate-200">
          <table className="w-full min-w-[620px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500"><tr><th className="px-4 py-3 font-medium">Tên kho</th><th className="px-4 py-3 font-medium">Chuyên ngành</th><th className="px-4 py-3 font-medium">Chủ đề / Bộ môn</th><th className="px-4 py-3 text-right font-medium">Thao tác</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? <tr><td colSpan={4} className="p-8 text-center text-slate-500" role="status">Đang tải kho…</td></tr> : rows.length === 0 ? <tr><td colSpan={4} className="p-8 text-center text-slate-500">{error ? "Chưa tải được danh sách. Hãy thử tải lại." : data?.banks.length ? "Không có kho phù hợp." : "Chưa có kho trạm. Thêm kho để bắt đầu."}</td></tr> : rows.map(bank => {
                const specialty = data?.specialties.find(item => item.code === bank.specialty_code);
                return <tr key={bank._id} className="hover:bg-slate-50/60">
                  <td className="max-w-80 break-words px-4 py-3 font-medium text-slate-900">{bank.title}</td>
                  <td className="px-4 py-3">{specialty ? <><span>{specialty.name}</span><span className="mt-0.5 block text-xs text-slate-500">{specialty.major_specialty}</span></> : <span className="text-amber-700">{bank.specialty_code ? "Chuyên ngành không còn trong danh mục" : "Chưa gán chuyên ngành"}</span>}</td>
                  <td className="max-w-52 break-words px-4 py-3 text-slate-600">{bank.subject || "—"}</td>
                  <td className="px-4 py-3"><div className="flex justify-end gap-1"><Button variant="outline" className={`${buttonClass} gap-1.5`} aria-label={`Sửa kho ${bank.title}`} disabled={busy} onClick={() => edit(bank)}><Pencil className="size-3.5" />Sửa</Button><Button variant="ghost" className={`${buttonClass} gap-1.5 text-rose-700 hover:bg-rose-50`} aria-label={`Xóa kho ${bank.title}`} disabled={busy} onClick={() => void remove(bank)}><Trash2 className="size-3.5" />{deleting === bank._id ? "Đang xóa…" : "Xóa"}</Button></div></td>
                </tr>;
              })}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>Trang {page} / {pages}</span><div className="flex gap-2"><Button variant="outline" className={buttonClass} disabled={page <= 1 || loading || busy} onClick={() => setFilters({...filters, page: page - 1})}>Trang trước</Button><Button variant="outline" className={buttonClass} disabled={page >= pages || loading || busy} onClick={() => setFilters({...filters, page: page + 1})}>Trang sau</Button></div>
        </div>
      </div>}
    </DialogContent>
  </Dialog>;
}

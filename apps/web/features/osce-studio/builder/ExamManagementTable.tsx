"use client";
import React, { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useConfirmDialog } from "@/components/common/ConfirmDialog";
import { deleteExam, fetchExams, setExamStatus } from "../services/studio.api";
import type { CatalogStation, ExamPage, OsceExam, SpecialtyItem, StationBankItem } from "../types/studio.types";
import { Field, fieldClass, Problem } from "./StationAuthoringFields";
import { ExamEditor } from "./ExamEditor";

export function ExamManagementTable({banks, specialties, onDirtyChange, onPreview3D}: {
  banks: StationBankItem[]; specialties: SpecialtyItem[]; onDirtyChange: (dirty: boolean) => void;
  onPreview3D: (item: CatalogStation) => void;
}) {
  const {confirm, confirmationDialog} = useConfirmDialog();
  const [filters, setFilters] = useState({specialty_code: "", status: "", q: "", page: 1});
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState<{key: string; data?: ExamPage; error?: unknown} | null>(null);
  const [editing, setEditing] = useState<OsceExam | "new" | null>(null);
  const [error, setError] = useState<unknown>(null); const [busy, setBusy] = useState(false);
  const requestKey = JSON.stringify({filters, refresh});
  useEffect(() => {
    let live = true;
    fetchExams(JSON.parse(requestKey).filters).then(data => {if (live) setResult({key: requestKey, data});})
      .catch(error => {if (live) setResult({key: requestKey, error});});
    return () => {live = false;};
  }, [requestKey]);
  async function action(exam: OsceExam, remove: boolean) {
    if (remove && !(await confirm({"title": "Xác nhận xóa đề", "description": "Xóa đề này? Các trạm nguồn và lượt thi đã có được giữ.", "confirmLabel": "Xóa đề", "destructive": true}))) return;
    setBusy(true); setError(null);
    try {if (remove) await deleteExam(exam); else await setExamStatus(exam, exam.status === "ACTIVE" ? "INACTIVE" : "ACTIVE");}
    catch (error) {setError(error);} finally {setBusy(false); setRefresh(value => value + 1);}
  }
  if (editing) return <ExamEditor initial={editing === "new" ? null : editing} banks={banks} specialties={specialties} onDirtyChange={onDirtyChange} onSaved={() => setRefresh(value => value + 1)} onCancel={() => {setEditing(null); setRefresh(value => value + 1);}} onPreview3D={onPreview3D} />;
  const settled = result?.key === requestKey; const data = settled ? result.data : undefined;
  return <section className="space-y-4">{confirmationDialog}<div className="flex items-center justify-between gap-3"><h2 className="text-xl font-semibold">Đề OSCE</h2><Button onClick={() => setEditing("new")}>Tạo đề nhiều trạm</Button></div>
    <div className="grid gap-3 sm:grid-cols-3"><Field label="Tìm đề"><input className={fieldClass} value={filters.q} onChange={e => setFilters({...filters, q: e.target.value, page: 1})} /></Field>
      <Field label="Chuyên ngành"><select className={fieldClass} value={filters.specialty_code} onChange={e => setFilters({...filters, specialty_code: e.target.value, page: 1})}><option value="">Tất cả chuyên ngành</option>{specialties.map(s => <option key={s.code} value={s.code}>{s.name}</option>)}</select></Field>
      <Field label="Trạng thái đề"><select className={fieldClass} value={filters.status} onChange={e => setFilters({...filters, status: e.target.value, page: 1})}><option value="">Tất cả trạng thái</option><option value="ACTIVE">Đang hoạt động</option><option value="INACTIVE">Chưa kích hoạt / Tạm dừng</option></select></Field>
    </div>
    <Problem error={error} />
    {!settled ? <p role="status">Đang tải đề…</p> : result.error ? <><Problem error={result.error} /><Button variant="outline" onClick={() => setRefresh(value => value + 1)}>Tải lại danh sách đề</Button></> : <>
      <p className="text-sm">{data?.total || 0} đề · Trang {filters.page}</p>
      {data?.items.length === 0 && <p className="text-sm">Chưa có đề phù hợp. Tạo đề và thêm các vị trí trạm từ kho.</p>}
      {data?.items.map(exam => <article key={exam.id} className="space-y-2 border p-4"><h3 className="font-semibold">{exam.draft.title || "Nháp chưa đặt tên"}</h3>
        <p className="text-sm">{exam.code} · Nháp: {exam.draft.specialty_code || "Chưa chọn chuyên ngành"}, {exam.draft.positions.length} vị trí · Phiên bản sửa {exam.edit_version}</p>
        <p className="text-sm">{exam.status === "ACTIVE" ? "Đang hoạt động" : "Chưa kích hoạt / Tạm dừng"} · {exam.published ? `Bản phát hành ${exam.published_revision}: ${exam.published.title} (${exam.published.specialty_code}, ${exam.published.positions.length} trạm)` : "Chưa có bản phát hành"}</p>
        <p className={`text-sm ${exam.availability?.valid ? "text-emerald-800" : "text-amber-800"}`}>{exam.availability ? exam.availability.valid ? "Bản phát hành đủ nguồn tại thời điểm tải" : `Bản phát hành chưa đủ nguồn: ${exam.availability.issues.map(i => i.message_vi).join("; ")}` : "Cần kiểm tra và phát hành trước khi sử dụng"}</p>
        <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy} onClick={() => {setError(null); setEditing(exam);}}>Sửa đề</Button><Button variant="outline" disabled={busy || !exam.published} onClick={() => void action(exam, false)}>{exam.status === "ACTIVE" ? "Tạm dừng đề" : "Kích hoạt đề"}</Button><Button variant="outline" disabled={busy} onClick={() => void action(exam, true)}>Xóa đề</Button></div>
      </article>)}
      <div className="flex gap-2"><Button variant="outline" disabled={filters.page <= 1} onClick={() => setFilters({...filters, page: filters.page - 1})}>Trang trước</Button><Button variant="outline" disabled={!data || filters.page * data.page_size >= data.total} onClick={() => setFilters({...filters, page: filters.page + 1})}>Trang sau</Button></div>
    </>}
  </section>;
}

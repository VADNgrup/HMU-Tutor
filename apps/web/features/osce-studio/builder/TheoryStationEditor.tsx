"use client";

import React, { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { saveSourceStation, setSourceStatus, sourceId, StudioError } from "../services/studio.api";
import type { QuestionDraft, SourceStation } from "../types/studio.types";
import { authoringClass, AuthoringProps, MediaField, newQuestion, Problem, QuestionFields, sectionClass, StationActions, StationHeader, useStationForm } from "./StationAuthoringFields";

export function TheoryStationEditor(props: AuthoringProps) {
  const [questions, setQuestions] = useState<QuestionDraft[]>([]);
  const loaded = useCallback((row: SourceStation) => setQuestions(row.theory_questions || []), []);
  const form = useStationForm(props, "THEORY", loaded);
  async function save(activate: boolean) {
    if (form.saving) return; let id = form.id;
    form.setSaving(true); form.setError(null); form.setNotice("");
    try {
      const station = await saveSourceStation("THEORY", id, {...form.commonPayload(), theory_questions: questions});
      id = sourceId(station); form.setId(id); setQuestions(station.theory_questions || []); form.setDirty(false);
      form.setStatus(station.status); form.setNotice("Đã lưu nội dung trạm.");
      if (activate) {await setSourceStatus({station_id: id, station_type: "THEORY"}, true); form.setStatus("ACTIVE"); form.setNotice("Đã lưu và kích hoạt trạm.");}
      props.onSaved();
    } catch (error) {form.setError(error); if (!id && error instanceof StudioError && error.uncertain) form.setUncertain(true);}
    finally {form.setSaving(false);}
  }
  function change(index: number, question: QuestionDraft) { setQuestions(rows => rows.map((row, i) => i === index ? question : row)); form.setDirty(true); }
  function move(index: number, delta: number) {
    setQuestions(rows => {const result = [...rows]; [result[index], result[index + delta]] = [result[index + delta], result[index]]; return result;}); form.setDirty(true);
  }
  if (form.loading) return <p>Đang tải trạm lý thuyết…</p>;
  if (props.stationId && !form.detail) return <div className="space-y-3"><Problem error={form.error} /><Button onClick={form.retryLoad}>Tải lại nội dung</Button><Button variant="outline" onClick={props.onCancel}>Quay lại kho</Button></div>;
  return <form className={authoringClass} onSubmit={event => event.preventDefault()} onChangeCapture={() => form.setDirty(true)}>
    <h2 className="text-lg font-semibold text-slate-900">{props.readOnly ? "Nội dung trạm lý thuyết" : "Soạn trạm lý thuyết"}</h2>
    <StationActions form={form} props={props} save={save} maximum={questions.reduce((sum, question) => sum + question.score, 0)} />
    <fieldset disabled={props.readOnly || form.saving || form.uploading} className="min-w-0 space-y-5">
      <StationHeader form={form} props={props} />
      {questions.map((question, index) => <details key={question._id} open className={sectionClass}>
        <summary className="cursor-pointer font-semibold text-sm text-[#0A3268]">Câu {index + 1} · {question.score} điểm</summary>
        {!props.readOnly && <div className="flex flex-wrap justify-end gap-2 border-b border-slate-100 pb-3"><Button type="button" variant="outline" disabled={index === 0} onClick={() => move(index, -1)}>Lên</Button><Button type="button" variant="outline" disabled={index === questions.length - 1} onClick={() => move(index, 1)}>Xuống</Button><Button type="button" variant="ghost" className="text-red-700 hover:bg-red-50" onClick={() => {setQuestions(rows => rows.filter((_, i) => i !== index)); form.setDirty(true);}}>Xóa câu</Button></div>}
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_280px]">
          <QuestionFields question={question} onChange={row => change(index, row)} />
          <MediaField label={`Ảnh câu ${index + 1}`} mediaType="IMAGE" value={question.media_asset_id} onBusyChange={form.setUploading} onChange={id => change(index, {...question, media_asset_id: id})} />
        </div>
      </details>)}
      {!props.readOnly && <Button type="button" variant="outline" onClick={() => {setQuestions(rows => [...rows, newQuestion()]); form.setDirty(true);}}>Thêm câu hỏi</Button>}
    </fieldset>
  </form>;
}

"use client";

import React, { useCallback, useId, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { saveSourceStation, setSourceStatus, sourceId, StudioError } from "../services/studio.api";
import type { QuestionDraft, SourceStation } from "../types/studio.types";
import { authoringClass, AuthoringProps, MediaField, newQuestion, NumberInput, Problem, QuestionFields, StationActions, StationHeader, useStationForm } from "./StationAuthoringFields";

function TheoryQuestionCard({question, index, count, readOnly, uploading, onChange, onMove, onRemove}: {
  question: QuestionDraft; index: number; count: number; readOnly?: boolean;
  uploading: (busy: boolean) => void; onChange: (question: QuestionDraft) => void;
  onMove: (delta: number) => void; onRemove: () => void;
}) {
  const [expanded, setExpanded] = useState(true);
  const contentId = useId();
  const scoreId = useId();
  return <section className="min-w-0 overflow-hidden rounded-none border border-slate-200">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-4 py-3">
      <button type="button" aria-expanded={expanded} aria-controls={contentId} className="flex min-h-8 items-center gap-2 text-sm font-semibold text-[#0A3268] outline-none focus-visible:ring-2 focus-visible:ring-blue-500" onClick={() => setExpanded(value => !value)}>
        <ChevronDown aria-hidden="true" className={`size-4 transition-transform ${expanded ? "" : "-rotate-90"}`} />Câu {index + 1}
      </button>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 text-sm text-slate-600"><label htmlFor={scoreId}>Điểm</label><NumberInput id={scoreId} aria-label={`Điểm câu ${index + 1}`} min="0.01" step="any" className="h-8 w-20 min-w-0 rounded-none border border-slate-200 bg-white px-2 py-1 text-center text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50" value={question.score} onValueChange={score => onChange({...question, score})} /></div>
        {!readOnly && <div className="flex items-center gap-1 border-l border-slate-200 pl-3">
          <Button type="button" variant="ghost" size="icon-sm" aria-label={`Đưa câu ${index + 1} lên`} title="Đưa câu lên" disabled={index === 0} onClick={() => onMove(-1)}><ArrowUp aria-hidden="true" /></Button>
          <Button type="button" variant="ghost" size="icon-sm" aria-label={`Đưa câu ${index + 1} xuống`} title="Đưa câu xuống" disabled={index === count - 1} onClick={() => onMove(1)}><ArrowDown aria-hidden="true" /></Button>
          <Button type="button" variant="ghost" size="sm" className="ml-1 text-red-700 hover:bg-red-50" onClick={onRemove}><Trash2 aria-hidden="true" />Xóa câu</Button>
        </div>}
      </div>
    </div>
    <div id={contentId} hidden={!expanded} className="p-4 sm:p-5">
      <div className="space-y-4">
        <QuestionFields question={question} onChange={onChange} layout="theory" />
        <MediaField label={`Ảnh câu ${index + 1}`} layout="inline" mediaType="IMAGE" value={question.media_asset_id} onBusyChange={uploading} onChange={id => onChange({...question, media_asset_id: id})} />
      </div>
    </div>
  </section>;
}

export function TheoryStationEditor(props: AuthoringProps) {
  const [questions, setQuestions] = useState<QuestionDraft[]>([]);
  const loaded = useCallback((row: SourceStation) => setQuestions(row.theory_questions || []), []);
  const form = useStationForm(props, "THEORY", loaded);
  async function save(activate: boolean) {
    if (form.saving) return; let id = form.id;
    form.setSaving(true); form.setError(null); form.setNotice("");
    try {
      if (questions.some(question => !Number.isFinite(question.score) || question.score <= 0)) throw new Error("Nhập điểm hợp lệ lớn hơn 0 cho từng câu hỏi.");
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
  return <form className={authoringClass} onSubmit={event => event.preventDefault()} onChangeCapture={event => {if (event.currentTarget.contains(event.target as Node)) form.setDirty(true);}}>
    <h2 className="text-lg font-semibold text-slate-900">{props.readOnly ? "Nội dung trạm lý thuyết" : "Soạn trạm lý thuyết"}</h2>
    <StationActions form={form} props={props} save={save} maximum={questions.reduce((sum, question) => sum + question.score, 0)} />
    <fieldset disabled={props.readOnly || form.saving || form.uploading} className="min-w-0 space-y-5">
      <StationHeader form={form} props={props} />
      {questions.map((question, index) => <TheoryQuestionCard key={question._id} question={question} index={index} count={questions.length} readOnly={props.readOnly} uploading={form.setUploading}
        onChange={row => change(index, row)} onMove={delta => move(index, delta)} onRemove={() => {setQuestions(rows => rows.filter((_, i) => i !== index)); form.setDirty(true);}} />)}
      {!props.readOnly && <Button type="button" variant="outline" onClick={() => {setQuestions(rows => [...rows, newQuestion()]); form.setDirty(true);}}>Thêm câu hỏi</Button>}
    </fieldset>
  </form>;
}

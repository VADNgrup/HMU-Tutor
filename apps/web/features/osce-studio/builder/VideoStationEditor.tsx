"use client";

import React, { useCallback, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { saveSourceStation, setSourceStatus, sourceId, StudioError } from "../services/studio.api";
import type { QuestionDraft, SourceStation } from "../types/studio.types";
import { AuthoringProps, durationSeconds, durationText, Field, fieldClass, MediaField, newQuestion, Problem, QuestionFields, StationFooter, StationHeader, useStationForm } from "./StationAuthoringFields";

export function VideoStationEditor(props: AuthoringProps) {
  const [videoId, setVideoId] = useState<string | null>(null); const [url, setUrl] = useState("");
  const [instruction, setInstruction] = useState(""); const [questions, setQuestions] = useState<QuestionDraft[]>([]);
  const [timestampEdits, setTimestampEdits] = useState<Record<string, string>>({});
  const [ready, setReady] = useState(false); const [review, setReview] = useState(false);
  const player = useRef<HTMLVideoElement>(null);
  const loaded = useCallback((row: SourceStation) => {setVideoId(row.video_asset_id || null); setInstruction(row.instruction || ""); setQuestions(row.checkpoints || []);}, []);
  const form = useStationForm(props, "VIDEO_CHECKPOINT", loaded);
  async function save(activate: boolean) {
    if (form.saving) return; let id = form.id; form.setSaving(true); form.setError(null); form.setNotice("");
    try {
      if (!videoId) throw new Error("Chọn hoặc tải video trước khi lưu.");
      if (review) throw new Error("Bạn đã đổi video. Kiểm tra các mốc và xác nhận đã rà lại trước khi lưu.");
      const checkpoints = [...questions].sort((a, b) => (a.timestamp_seconds || 0) - (b.timestamp_seconds || 0)).map(row => ({
        _id: row._id, timestamp_seconds: durationSeconds(timestampEdits[row._id] ?? durationText(row.timestamp_seconds || 0), true), question_content: row.question_content, question_type: "SHORT_ANSWER",
        accepted_answers: row.accepted_answers, score: row.score, explanation: row.explanation, time_limit_seconds: row.time_limit_seconds || null,
      })).sort((a, b) => a.timestamp_seconds - b.timestamp_seconds);
      const duration = player.current?.duration;
      if (duration && Number.isFinite(duration) && checkpoints.some(row => row.timestamp_seconds > duration)) throw new Error("Có checkpoint vượt quá thời lượng video.");
      const station = await saveSourceStation("VIDEO_CHECKPOINT", id, {...form.commonPayload(), instruction, video_asset_id: videoId, checkpoints});
      id = sourceId(station); form.setId(id); setQuestions(station.checkpoints || []); setTimestampEdits({}); form.setStatus(station.status); form.setDirty(false); form.setNotice("Đã lưu video và checkpoint.");
      if (activate) {await setSourceStatus({station_id: id, station_type: "VIDEO_CHECKPOINT"}, true); form.setStatus("ACTIVE"); form.setNotice("Đã lưu và kích hoạt trạm video.");}
      props.onSaved();
    } catch (error) {form.setError(error); if (!id && error instanceof StudioError && error.uncertain) form.setUncertain(true);}
    finally {form.setSaving(false);}
  }
  function change(index: number, row: QuestionDraft) {setQuestions(rows => rows.map((value, i) => i === index ? row : value)); form.setDirty(true);}
  if (form.loading) return <p>Đang tải trạm video…</p>;
  if (props.stationId && !form.detail) return <div className="space-y-3"><Problem error={form.error} /><Button onClick={form.retryLoad}>Tải lại nội dung</Button><Button variant="outline" onClick={props.onCancel}>Quay lại kho</Button></div>;
  return <form className="space-y-5 border bg-white p-5" onSubmit={event => event.preventDefault()} onChangeCapture={() => form.setDirty(true)}>
    <h2 className="font-semibold">{props.readOnly ? "Nội dung trạm video" : "Soạn trạm video checkpoint"}</h2>
    <fieldset disabled={props.readOnly || form.saving || form.uploading} className="space-y-5">
      <StationHeader form={form} props={props} />
      <Field label="Hướng dẫn thí sinh"><textarea className={fieldClass} value={instruction} onChange={e => setInstruction(e.target.value)} /></Field>
      <div className="grid gap-5 lg:grid-cols-2"><div className="space-y-3">
        <MediaField label="Video" mediaType="VIDEO" value={videoId} onUrl={setUrl} onBusyChange={form.setUploading} onChange={id => {if (id === videoId) return; setVideoId(id); setReady(false); setUrl(""); setReview(questions.length > 0); form.setDirty(true);}} />
        {url && <video ref={player} src={url} controls className="w-full bg-slate-900" onLoadedMetadata={() => setReady(true)} onError={() => {setReady(false); form.setError(new Error("Không tải được video. Kiểm tra tài nguyên hoặc thử mở lại."));}} />}
        {review && <label className="block text-sm text-amber-800"><input type="checkbox" onChange={e => setReview(!e.target.checked)} /> Tôi đã rà lại các mốc sau khi đổi video</label>}
        {!props.readOnly && <Button type="button" variant="outline" disabled={!ready} onClick={() => {setQuestions(rows => [...rows, {...newQuestion(), timestamp_seconds: Math.floor(player.current?.currentTime || 0), time_limit_seconds: null}]); form.setDirty(true);}}>Thêm câu hỏi tại thời điểm này</Button>}
      </div><div className="space-y-3">
        {questions.map((question, index) => <details key={question._id} open className="space-y-3 border p-3">
          <summary className="cursor-pointer text-sm font-medium">Checkpoint {index + 1} · {durationText(question.timestamp_seconds || 0)} · {question.score} điểm</summary>
          <Field label="Mốc video (phút:giây)"><input className={fieldClass} value={timestampEdits[question._id] ?? durationText(question.timestamp_seconds || 0)} onChange={e => setTimestampEdits(values => ({...values, [question._id]: e.target.value}))} /></Field>
          <Field label="Giới hạn trả lời (giây, bỏ trống nếu không dùng)"><input type="number" min="1" className={fieldClass} value={question.time_limit_seconds ?? ""} onChange={e => change(index, {...question, time_limit_seconds: e.target.value ? Number(e.target.value) : null})} /></Field>
          <QuestionFields question={question} onChange={row => change(index, row)} />
          <Button type="button" variant="outline" onClick={() => {setQuestions(rows => rows.filter((_, i) => i !== index)); form.setDirty(true);}}>Xóa checkpoint</Button>
        </details>)}
        {!props.readOnly && questions.length === 0 && <p className="text-sm text-slate-500">Tải video, dừng tại mốc cần hỏi rồi thêm checkpoint.</p>}
      </div></div>
    </fieldset>
    <StationFooter form={form} props={props} save={save} maximum={questions.reduce((sum, row) => sum + row.score, 0)} />
  </form>;
}

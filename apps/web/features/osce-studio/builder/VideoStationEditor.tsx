"use client";

import React, { useCallback, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { saveSourceStation, setSourceStatus, sourceId, StudioError } from "../services/studio.api";
import type { QuestionDraft, SourceStation } from "../types/studio.types";
import { authoringClass, AuthoringProps, durationSeconds, durationText, Field, authoringFieldClass as fieldClass, MediaField, newQuestion, NumberInput, Problem, QuestionFields, sectionClass, StationActions, StationHeader, useStationForm } from "./StationAuthoringFields";

export function VideoStationEditor(props: AuthoringProps) {
  const [videoId, setVideoId] = useState<string | null>(null); const [url, setUrl] = useState("");
  const [instruction, setInstruction] = useState(""); const [questions, setQuestions] = useState<QuestionDraft[]>([]);
  const [timestampEdits, setTimestampEdits] = useState<Record<string, string>>({});
  const [activeId, setActiveId] = useState<string | null>(null);
  const [videoDuration, setVideoDuration] = useState<number | null>(null);
  const [ready, setReady] = useState(false); const [review, setReview] = useState<"none" | "pending" | "confirmed">("none");
  const player = useRef<HTMLVideoElement>(null);
  const loaded = useCallback((row: SourceStation) => {setVideoId(row.video_asset_id || null); setInstruction(row.instruction || ""); setQuestions(row.checkpoints || []); setActiveId(row.checkpoints?.[0]?._id || null);}, []);
  const form = useStationForm(props, "VIDEO_CHECKPOINT", loaded);
  async function save(activate: boolean) {
    if (form.saving) return; let id = form.id; form.setSaving(true); form.setError(null); form.setNotice("");
    try {
      if (questions.some(row => !Number.isFinite(row.score) || row.score <= 0 || (row.time_limit_seconds != null && (!Number.isInteger(row.time_limit_seconds) || row.time_limit_seconds <= 0)))) throw new Error("Nhập điểm và giới hạn trả lời hợp lệ cho từng mốc câu hỏi.");
      if (!videoId) throw new Error("Chọn hoặc tải video trước khi lưu.");
      if (videoDuration === null || videoDuration <= 0) throw new Error("Chưa đọc được thời lượng video. Hãy mở lại hoặc chọn video có thời lượng hợp lệ.");
      if (activate && questions.some(row => !row.time_limit_seconds || row.time_limit_seconds <= 0)) throw new Error("Nhập thời gian trả lời cho từng mốc câu hỏi trước khi kích hoạt.");
      if (review === "pending") throw new Error("Bạn đã đổi video. Kiểm tra các mốc và xác nhận đã rà lại trước khi lưu.");
      const checkpoints = [...questions].sort((a, b) => (a.timestamp_seconds || 0) - (b.timestamp_seconds || 0)).map(row => ({
        _id: row._id, timestamp_seconds: durationSeconds(timestampEdits[row._id] ?? durationText(row.timestamp_seconds || 0), true), question_content: row.question_content, question_type: "SHORT_ANSWER",
        accepted_answers: row.accepted_answers, score: row.score, explanation: row.explanation, time_limit_seconds: row.time_limit_seconds || null,
      })).sort((a, b) => a.timestamp_seconds - b.timestamp_seconds);
      const duration = player.current?.duration;
      if (duration && Number.isFinite(duration) && checkpoints.some(row => row.timestamp_seconds > duration)) throw new Error("Có mốc câu hỏi vượt quá thời lượng video.");
      const station = await saveSourceStation("VIDEO_CHECKPOINT", id, {...form.commonPayload(), time_limit: totalTime, video_duration_seconds: videoDuration, instruction, video_asset_id: videoId, checkpoints});
      id = sourceId(station); form.setId(id); setQuestions(station.checkpoints || []); setTimestampEdits({}); setReview("none"); form.setStatus(station.status); form.setDirty(false); form.setNotice("Đã lưu video và mốc câu hỏi.");
      if (activate) {await setSourceStatus({station_id: id, station_type: "VIDEO_CHECKPOINT"}, true); form.setStatus("ACTIVE"); form.setNotice("Đã lưu và kích hoạt trạm video.");}
      props.onSaved();
    } catch (error) {form.setError(error); if (!id && error instanceof StudioError && error.uncertain) form.setUncertain(true);}
    finally {form.setSaving(false);}
  }
  function change(row: QuestionDraft) {setQuestions(rows => rows.map(value => value._id === row._id ? row : value)); form.setDirty(true);}
  function timestamp(question: QuestionDraft) {return timestampEdits[question._id] ?? durationText(question.timestamp_seconds || 0);}
  function timestampProblem(question: QuestionDraft) {
    try {
      const seconds = durationSeconds(timestamp(question), true);
      return videoDuration !== null && seconds > videoDuration ? "Mốc câu hỏi vượt quá thời lượng video." : "";
    } catch {return "Nhập mốc theo phút:giây, ví dụ 00:30.";}
  }
  function select(question: QuestionDraft) {
    setActiveId(question._id);
    if (ready && player.current && !timestampProblem(question)) {
      player.current.pause(); player.current.currentTime = durationSeconds(timestamp(question), true);
    }
  }
  const ordered = [...questions].sort((a, b) => (a.timestamp_seconds || 0) - (b.timestamp_seconds || 0));
  const active = questions.find(question => question._id === activeId) || ordered[0];
  const disabled = props.readOnly || form.saving || form.uploading;
  const totalTime = Math.ceil(videoDuration || 0) + questions.reduce((sum, row) => sum + (row.time_limit_seconds || 0), 0);
  if (form.loading) return <p>Đang tải trạm video…</p>;
  if (props.stationId && !form.detail) return <div className="space-y-3"><Problem error={form.error} /><Button onClick={form.retryLoad}>Tải lại nội dung</Button><Button variant="outline" onClick={props.onCancel}>Quay lại kho</Button></div>;
  return <form className={authoringClass} onSubmit={event => event.preventDefault()} onChangeCapture={event => {if (event.currentTarget.contains(event.target as Node)) form.setDirty(true);}}>
    <h2 className="text-lg font-semibold text-slate-900">{props.readOnly ? "Nội dung trạm video" : "Soạn trạm video"}</h2>
    <StationActions form={form} props={props} save={save} maximum={questions.reduce((sum, row) => sum + row.score, 0)} />
    <fieldset disabled={disabled} className="min-w-0 space-y-4">
      <StationHeader form={form} props={props} computedTime={videoDuration === null ? "Chưa đọc được video" : durationText(totalTime)} />
      <p className="text-xs text-slate-500">Thời lượng trạm tự tính bằng thời lượng video cộng thời gian trả lời các câu. Mỗi câu cần có thời gian trước khi kích hoạt.</p>
      <Field label="Hướng dẫn thí sinh"><textarea className={fieldClass} value={instruction} onChange={e => setInstruction(e.target.value)} /></Field>
    </fieldset>
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <section aria-label="Video và danh sách mốc câu hỏi" className="min-w-0 space-y-4">
        <fieldset disabled={disabled} className="min-w-0">
          <MediaField label="Video" mediaType="VIDEO" value={videoId} onUrl={setUrl} onBusyChange={form.setUploading} onChange={id => {if (id === videoId) return; setVideoId(id); setReady(false); setVideoDuration(null); setUrl(""); setReview(questions.length > 0 ? "pending" : "none"); form.setDirty(true);}} />
        </fieldset>
        <div className="aspect-video overflow-hidden rounded-none bg-slate-900">
          {url ? <video ref={player} src={url} controls preload="metadata" className="h-full w-full object-contain" onDurationChange={event => {const duration = event.currentTarget.duration; setVideoDuration(Number.isFinite(duration) && duration > 0 ? duration : null);}} onLoadedMetadata={() => {setReady(true); setVideoDuration(Number.isFinite(player.current?.duration) && player.current!.duration > 0 ? player.current!.duration : null);}} onError={() => {setReady(false); setVideoDuration(null); form.setError(new Error("Không tải được video. Kiểm tra tài nguyên hoặc thử mở lại."));}} /> : <p className="flex h-full items-center justify-center px-4 text-center text-sm text-slate-300">Chọn hoặc tải video để đặt mốc câu hỏi.</p>}
        </div>
        {url && ready && videoDuration === null && <p role="alert" className="border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Không đọc được thời lượng video. Hãy mở lại hoặc chọn tệp video có metadata thời lượng hợp lệ để lưu trạm.</p>}
        <div className={sectionClass}>
          <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold">Mốc câu hỏi <span className="font-normal text-slate-500">({questions.length})</span></h3>
            {!props.readOnly && <Button type="button" variant="outline" className="h-auto min-h-9 whitespace-normal text-left" disabled={!ready || disabled} onClick={() => {
              player.current?.pause();
              const question = {...newQuestion(), timestamp_seconds: Math.floor(player.current?.currentTime || 0), time_limit_seconds: null};
              setQuestions(rows => [...rows, question]); setActiveId(question._id); form.setDirty(true);
            }}>Thêm câu hỏi tại thời điểm này</Button>}
          </div>
          {review !== "none" && <label className="flex items-start gap-2 rounded-none border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800"><input className="mt-1" type="checkbox" disabled={disabled} checked={review === "confirmed"} onChange={e => setReview(e.target.checked ? "confirmed" : "pending")} /> Tôi đã rà lại các mốc sau khi đổi video</label>}
          <div className="max-h-[420px] space-y-2 overflow-y-auto">
            {ordered.map((question, index) => <button type="button" key={question._id} aria-pressed={active?._id === question._id} disabled={form.saving || form.uploading} onClick={() => select(question)} className={`grid w-full grid-cols-[60px_minmax(0,1fr)_auto] items-center gap-3 rounded-none border p-3 text-left text-sm transition-colors ${active?._id === question._id ? "border-blue-300 bg-blue-50 text-[#0A3268]" : "border-slate-200 hover:bg-slate-50"}`}>
              <span title={timestamp(question)} className={`truncate font-mono text-xs ${timestampProblem(question) ? "text-red-700" : ""}`}>{timestamp(question)}</span>
              <span className="min-w-0"><span className="block text-xs text-slate-500">Mốc {index + 1}</span><span className="line-clamp-2 break-words font-medium">{question.question_content || "Câu hỏi chưa nhập nội dung"}</span></span>
              <span className="text-xs">{question.score} đ</span>
            </button>)}
          </div>
          {!questions.length && <p className="text-sm text-slate-500">Dừng video tại thời điểm cần hỏi rồi thêm câu hỏi.</p>}
        </div>
      </section>
      <section aria-label="Nội dung mốc câu hỏi" className={sectionClass}>
        {active ? <>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3"><h3 className="min-w-0 break-all font-semibold">Mốc {ordered.findIndex(row => row._id === active._id) + 1} · {timestamp(active)}</h3>
            {!props.readOnly && <Button type="button" variant="ghost" className="text-red-700 hover:bg-red-50" disabled={disabled} onClick={() => {
              const remaining = ordered.filter(row => row._id !== active._id); const index = ordered.findIndex(row => row._id === active._id);
              setQuestions(remaining); setActiveId(remaining[Math.min(index, remaining.length - 1)]?._id || null);
              setTimestampEdits(values => {const next = {...values}; delete next[active._id]; return next;}); form.setDirty(true);
            }}>Xóa mốc câu hỏi</Button>}
          </div>
          <fieldset disabled={disabled} className="min-w-0 space-y-4" key={active._id}>
            <div className="grid items-start gap-3 sm:grid-cols-2">
              <div className="space-y-1"><Field label="Mốc video (phút:giây)"><input className={fieldClass} aria-invalid={Boolean(timestampProblem(active))} value={timestamp(active)} onChange={e => setTimestampEdits(values => ({...values, [active._id]: e.target.value}))} onBlur={() => {if (!timestampProblem(active)) change({...active, timestamp_seconds: durationSeconds(timestamp(active), true)});}} /></Field>
                {timestampProblem(active) && <p role="alert" className="text-xs text-red-700">{timestampProblem(active)}</p>}
              </div>
              <div className="space-y-1"><Field label="Giới hạn trả lời (giây)"><NumberInput min="1" step="1" required={false} value={active.time_limit_seconds} onValueChange={value => change({...active, time_limit_seconds: Number.isFinite(value) ? value : null})} /></Field><p className="text-xs text-slate-500">Bắt buộc trước khi kích hoạt trạm.</p></div>
            </div>
            <QuestionFields question={active} onChange={change} />
          </fieldset>
        </> : <p className="py-10 text-center text-sm text-slate-500">Chọn một mốc câu hỏi để chỉnh sửa nội dung và đáp án.</p>}
      </section>
    </div>
  </form>;
}

"use client";

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Clock, Loader2, Maximize2, Play, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { closeVideoCheckpoint, fetchCurrentStation, openVideoCheckpoint, OsceError, saveStationDraft } from "../services/osce.api";
import type { CurrentStationData, VideoProgressResponse } from "../types/osce.types";

export interface TimedVideoHandle {flush: () => Promise<void>}
interface Props {data: CurrentStationData; sessionId: string; ready: boolean; busy: boolean; onStart: () => Promise<void>;
  onComplete: () => void; onReload: () => void; onAnswers: (answers: Record<string, string>) => void}
const instant = (value: string) => Date.parse(/(Z|[+-]\d\d:\d\d)$/i.test(value) ? value : `${value}Z`);
const clock = (seconds: number) => `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${Math.floor(seconds % 60).toString().padStart(2, "0")}`;

export const TimedVideoStation = forwardRef<TimedVideoHandle, Props>(function TimedVideoStation({data, sessionId, ready, busy, onStart, onComplete, onReload, onAnswers}, ref) {
  const [progress, setProgress] = useState(data.video_progress!);
  const initialAnswer = Object.values(data.video_progress!.checkpoints).find(row => row.status === "OPEN")?.answer_text || "";
  const [answer, setAnswer] = useState(initialAnswer);
  const [working, setWorking] = useState(false); const [error, setError] = useState("");
  const [gesture, setGesture] = useState(false); const [mediaError, setMediaError] = useState(false);
  const [mediaRetry, setMediaRetry] = useState(0); const [muted, setMuted] = useState(false);
  const [now, setNow] = useState(Date.now()); const [position, setPosition] = useState(progress.position_seconds);
  const player = useRef<HTMLVideoElement>(null);
  const state = useRef(progress); const text = useRef(initialAnswer); const live = useRef(false);
  const offset = useRef(data.server_time ? instant(data.server_time) - Date.now() : 0);
  const operation = useRef(false); const expiredFailure = useRef(false); const completed = useRef(false);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const loaded = useRef(false); const starting = useRef(false); const allowedPosition = useRef(progress.position_seconds);
  const lastPlayback = useRef(performance.now()); const lastSave = useRef(""); const seekRestore = useRef(false);
  const nextOpenAt = useRef(0);
  const checkpoint = data.checkpoints?.find(cp => progress.checkpoints[cp.id]?.status === "OPEN");
  const remaining = checkpoint ? Math.max(0, Math.ceil((instant(progress.checkpoints[checkpoint.id].deadline_at) - now - offset.current) / 1000)) : 0;

  const apply = useCallback((response: Partial<VideoProgressResponse>) => {
    if (!live.current || !response.video_progress || response.video_progress.revision < state.current.revision) return;
    const next = response.video_progress; const previousOpen = Object.keys(state.current.checkpoints).find(id => state.current.checkpoints[id].status === "OPEN");
    const nextOpen = Object.keys(next.checkpoints).find(id => next.checkpoints[id].status === "OPEN");
    state.current = next; setProgress(next);
    if (response.server_time) offset.current = instant(response.server_time) - Date.now();
    if (nextOpen !== previousOpen) {text.current = nextOpen ? next.checkpoints[nextOpen].answer_text : ""; setAnswer(text.current);}
    onAnswers(Object.fromEntries(Object.entries(next.checkpoints).map(([id, row]) => [id, row.status === "OPEN" ? text.current : row.answer_text])));
  }, [onAnswers]);
  const enqueue = useCallback(<T,>(work: () => Promise<T>): Promise<T> => {
    const next = queue.current.catch(() => {}).then(work); queue.current = next; return next;
  }, []);
  const save = useCallback(async () => {
    const current = state.current;
    const id = Object.keys(current.checkpoints).find(key => current.checkpoints[key].status === "OPEN");
    const signature = JSON.stringify([id, text.current, Math.floor(allowedPosition.current)]);
    if (signature === lastSave.current || !ready) return;
    const body = {attempt_id: data.attempt_id, answers: id ? [{question_id: id, answer_text: text.current}] : [], video_position_seconds: allowedPosition.current};
    await enqueue(async () => {const response = await saveStationDraft(sessionId, body); lastSave.current = signature; apply(response);});
  }, [ready, data.attempt_id, sessionId, enqueue, apply]);
  useImperativeHandle(ref, () => ({flush: save}), [save]);

  const play = useCallback(() => {
    if (!live.current || !player.current || !loaded.current || busy || completed.current || operation.current || Object.values(state.current.checkpoints).some(row => row.status === "OPEN")) return;
    void player.current.play().then(() => {if (live.current) setGesture(false);}).catch(() => {if (live.current) setGesture(true);});
  }, [busy]);
  useEffect(() => {
    live.current = true; const element = player.current;
    return () => {live.current = false; element?.pause();};
  }, []);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!ready || busy) return;
    let count = 0;
    const timer = setInterval(() => {
      count++;
      if (!expiredFailure.current && (Object.values(state.current.checkpoints).some(row => row.status === "OPEN") || count % 10 === 0)) void save().then(() => {if (live.current) setError(value => value.startsWith("Chưa lưu được tiến độ.") ? "" : value);}).catch(() => {if (live.current) setError("Chưa lưu được tiến độ. Nội dung đang nhập vẫn được giữ trên màn hình.");});
    }, 500);
    const flush = () => {void save().catch(() => {});};
    window.addEventListener("pagehide", flush);
    return () => {clearInterval(timer); window.removeEventListener("pagehide", flush);};
  }, [ready, busy, save]);
  useEffect(() => {if (ready && !checkpoint && !error && !mediaError) play();}, [ready, checkpoint, error, mediaError, play]);

  async function sync() {
    if (operation.current) return;
    operation.current = true; setWorking(true);
    try {
      const current = await fetchCurrentStation(sessionId);
      if (!live.current) return;
      if (current.attempt_id !== data.attempt_id || !current.video_progress) {onReload(); return;}
      apply({video_progress: current.video_progress, server_time: current.server_time}); setError(""); expiredFailure.current = false;
    } catch {if (live.current) setError("Chưa đồng bộ được tiến độ. Hãy kiểm tra kết nối và thử lại.");}
    finally {operation.current = false; if (live.current) setWorking(false);}
  }
  async function close(action: "SUBMIT" | "SKIP" | "TIMEOUT") {
    const id = Object.keys(state.current.checkpoints).find(key => state.current.checkpoints[key].status === "OPEN");
    if (!id || operation.current || busy) return;
    operation.current = true; setWorking(true); setError("");
    try {
      const captured = text.current;
      if (action !== "TIMEOUT") await save();
      const response = await enqueue(() => closeVideoCheckpoint(sessionId, data.attempt_id, id, action, captured));
      apply(response); expiredFailure.current = false;
    } catch {expiredFailure.current = true; if (live.current) setError("Chưa xác nhận được việc chốt câu hỏi. Đồng bộ lại để tiếp tục.");}
    finally {operation.current = false; if (live.current) {setWorking(false); advance();}}
  }
  useEffect(() => {
    if (checkpoint && remaining === 0 && !working && !error && !expiredFailure.current) void close("TIMEOUT");
    // The server owns the deadline; the interval merely triggers its settlement.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkpoint?.id, remaining, working, error]);

  function advance() {
    const element = player.current;
    if (!element || !ready || !live.current || operation.current || busy || completed.current || Date.now() < nextOpenAt.current) return;
    const next = data.checkpoints?.find(cp => !state.current.checkpoints[cp.id] || state.current.checkpoints[cp.id].status === "OPEN");
    if (next && state.current.checkpoints[next.id]?.status === "OPEN") return;
    if (next && element.currentTime + 0.03 >= next.timestamp_seconds) {void open(next.id); return;}
    if (!next && (element.ended || element.currentTime >= (data.video_duration_seconds || element.duration) - 0.03)) {
      completed.current = true; element.pause(); void save().catch(() => {}).then(() => {if (live.current) onComplete();}); return;
    }
    play();
  }
  async function open(id: string) {
    if (operation.current || busy) return;
    player.current?.pause(); operation.current = true; setWorking(true); setError("");
    try {apply(await enqueue(() => openVideoCheckpoint(sessionId, data.attempt_id, id)));}
    catch (error) {
      if (error instanceof OsceError && error.code === "VIDEO_CHECKPOINT_EARLY") {
        nextOpenAt.current = Date.now() + 250;
        setTimeout(() => {if (live.current) advance();}, 250);
      } else if (live.current) setError("Chưa mở được câu hỏi. Đồng bộ lại để tiếp tục.");
    } finally {operation.current = false; if (live.current) setWorking(false);}
  }
  useEffect(() => {
    if (ready && !working && !checkpoint && !error) advance();
    // Playback advances only after a server state change, not each input keystroke.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, working, checkpoint?.id, error]);

  return <div className="space-y-3">
    {data.instruction && <p className="border border-slate-200 bg-white p-3 text-xs leading-6 text-slate-600">{data.instruction}</p>}
    {error && <div className="flex flex-wrap items-center gap-3 border border-amber-200 bg-amber-50 p-3"><p role="alert" className="text-sm text-amber-900">{error}</p><Button variant="outline" disabled={working} onClick={() => void sync()}>Đồng bộ lại tiến độ</Button></div>}
    <div className="relative flex aspect-video min-h-[420px] w-full items-center justify-center overflow-hidden border border-slate-300 bg-black shadow-md sm:min-h-0">
      <video key={mediaRetry} ref={player} src={data.video_url} muted={muted} playsInline preload="auto" disablePictureInPicture disableRemotePlayback className="size-full object-contain"
        onLoadedMetadata={event => {loaded.current = true; const target = state.current.position_seconds; seekRestore.current = Math.abs(event.currentTarget.currentTime - target) > 0.05; if (seekRestore.current) event.currentTarget.currentTime = target; allowedPosition.current = target; lastPlayback.current = performance.now(); setMediaError(false); play();}}
        onPlay={() => {if (!ready) {player.current?.pause(); if (!starting.current) {starting.current = true; void onStart().finally(() => {starting.current = false;});}}}}
        onPause={() => {if (live.current && ready && !operation.current && !busy && !error && !gesture && !mediaError && !player.current?.ended && !Object.values(state.current.checkpoints).some(row => row.status === "OPEN")) play();}}
        onError={() => {loaded.current = false; setMediaError(true);}}
        onRateChange={event => {if (event.currentTarget.playbackRate !== 1) event.currentTarget.playbackRate = 1;}}
        onSeeking={event => {if (seekRestore.current) return; if (Math.abs(event.currentTarget.currentTime - allowedPosition.current) > 0.25) {seekRestore.current = true; event.currentTarget.currentTime = allowedPosition.current;}}}
        onSeeked={() => {seekRestore.current = false; lastPlayback.current = performance.now();}}
        onTimeUpdate={event => {
          if (seekRestore.current || !ready) return;
          const element = event.currentTarget; const elapsed = (performance.now() - lastPlayback.current) / 1000;
          if (element.currentTime > allowedPosition.current + elapsed + 0.4) {seekRestore.current = true; element.currentTime = allowedPosition.current; return;}
          allowedPosition.current = element.currentTime; lastPlayback.current = performance.now(); setPosition(element.currentTime); advance();
        }} onEnded={advance} />
      {mediaError && <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-slate-950/90 p-5 text-center text-white"><p role="alert">Không tải được video.</p><Button variant="outline" className="text-slate-900" onClick={() => {setMediaError(false); loaded.current = false; seekRestore.current = false; setMediaRetry(value => value + 1);}}>Tải lại video</Button></div>}
      {gesture && !checkpoint && !mediaError && <Button className="absolute z-10 bg-white text-slate-900" onClick={() => {setGesture(false); play();}}><Play className="size-4" />{ready ? "Tiếp tục video" : "Bắt đầu video"}</Button>}
      <div className="absolute inset-x-0 bottom-0 space-y-2 bg-linear-to-t from-black/90 to-transparent p-4 text-white"><progress aria-label="Tiến độ video" className="h-1 w-full accent-blue-500" max={data.video_duration_seconds || 1} value={position} /><div className="flex items-center justify-between text-xs"><span className="font-mono">{clock(position)} / {clock(data.video_duration_seconds || 0)}</span><div className="flex gap-4"><button type="button" aria-label={muted ? "Bật âm thanh" : "Tắt âm thanh"} onClick={() => {if (player.current) player.current.muted = !muted; setMuted(value => !value);}}>{muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}</button><button type="button" aria-label="Toàn màn hình" onClick={() => void player.current?.parentElement?.requestFullscreen?.().catch(() => {})}><Maximize2 className="size-4" /></button></div></div></div>
      {working && !checkpoint && <div role="status" className="absolute inset-0 z-10 flex items-center justify-center gap-2 bg-slate-950/75 text-sm text-white"><Loader2 className="size-5 animate-spin" />Đang đồng bộ câu hỏi…</div>}
      {checkpoint && <div className="absolute inset-0 z-20 flex items-center justify-center overflow-y-auto bg-slate-900/80 p-3 sm:p-6"><div className="my-auto w-full max-w-xl space-y-4 border border-amber-200 bg-white p-4 shadow-xl sm:p-6"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs font-bold uppercase text-amber-700">Câu hỏi tại {clock(checkpoint.timestamp_seconds)}</p><span aria-label="Thời gian trả lời còn lại" className={`flex items-center gap-1 font-mono text-sm font-bold ${remaining < 10 ? "text-red-700" : "text-slate-700"}`}><Clock className="size-4" />{clock(remaining)}</span></div><label htmlFor={`answer-${checkpoint.id}`} className="block text-sm font-bold leading-6 text-slate-900">Checkpoint {clock(checkpoint.timestamp_seconds)}: {checkpoint.question_content}</label><textarea id={`answer-${checkpoint.id}`} rows={4} disabled={remaining === 0 || working || busy} className="w-full resize-none border border-slate-300 p-3 text-sm" value={answer} onChange={event => {text.current = event.target.value; setAnswer(event.target.value); onAnswers({...Object.fromEntries(Object.entries(state.current.checkpoints).map(([id, row]) => [id, row.answer_text])), [checkpoint.id]: event.target.value});}} /><div className="flex flex-wrap gap-2"><Button disabled={!answer.trim() || remaining === 0 || working || busy} className="rounded-none bg-[#0A3268] text-white" onClick={() => void close("SUBMIT")}>Nộp câu trả lời</Button><Button variant="outline" className="rounded-none" disabled={remaining === 0 || working || busy} onClick={() => void close("SKIP")}>Bỏ qua câu hỏi</Button></div>{remaining === 0 && <p role="status" className="text-sm text-amber-800">Đã hết thời gian trả lời. Đang chốt nội dung đã lưu.</p>}{error && <Button variant="outline" disabled={working} onClick={() => void sync()}>Đồng bộ lại tiến độ</Button>}</div></div>}
    </div>
  </div>;
});

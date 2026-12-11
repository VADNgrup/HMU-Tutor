"use client";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useConfirmDialog } from "@/components/common/ConfirmDialog";
import { AlertCircle, ArrowRight, CheckCircle2, Clock, Loader2, LogOut, Maximize2, Pause, Play, Send, Volume2, VolumeX } from "lucide-react";
import { fetchCurrentStation, fetchOsceSession, fetchOsceResult, startStationTimer, submitStation, finishOsceSession,
  saveStationDraft, cancelOsceSession, getWebSocketToken, fetchQuestionMedia, OsceError } from "../services/osce.api";
import type { CurrentStationData, OsceEvaluationResult, SessionMetadata, Submission } from "../types/osce.types";
import { SandboxedSimulationHost, type SandboxedSimulationHostHandle } from "../3d_simulation/components/SandboxedSimulationHost";
import type { ExamTemplateConfig } from "@/features/osce-studio";
import { TimedVideoStation, type TimedVideoHandle } from "./TimedVideoStation";

const TemplateStationPlayer = dynamic(() => import("@/features/osce-studio").then(mod => mod.TemplateStationPlayer), {ssr: false});
const inputClass = "w-full resize-none border border-slate-300 bg-white p-3 text-sm leading-relaxed text-slate-900 focus:border-[#0A3268] focus:outline-none";
const labels = {THEORY: "Lý thuyết", PATIENT_INTERVIEW: "Phỏng vấn bệnh nhân", VIDEO_CHECKPOINT: "Video checkpoint", CLINICAL_3D: "Trực quan 2D/3D"};
const messageOf = (error: unknown) => error instanceof Error ? error.message : "Không thực hiện được thao tác. Hãy thử lại.";
function remaining(deadline: string | null | undefined, fallback: number) {
  if (!deadline) return fallback;
  const date = Date.parse(/(Z|[+-]\d\d:\d\d)$/i.test(deadline) ? deadline : `${deadline}Z`);
  return Number.isFinite(date) ? Math.max(0, Math.ceil((date - Date.now()) / 1000)) : fallback;
}
const clock = (seconds: number) => `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${Math.floor(seconds % 60).toString().padStart(2, "0")}`;
type RoomState = {phase: "loading" | "loading_result" | "preparing" | "finalizing" | "active" | "complete" | "cancelled" | "error";
  meta?: SessionMetadata; station?: CurrentStationData; result?: OsceEvaluationResult; error?: string};

export function OsceExamRoomContent({sessionId}: {sessionId: string}) {
  const [state, setState] = useState<RoomState>({phase: "loading"}); const [refresh, setRefresh] = useState(0);
  const reload = useCallback(() => {setState({phase: "loading"}); setRefresh(value => value + 1);}, []);
  useEffect(() => {
    let live = true; let timer: ReturnType<typeof setTimeout> | undefined;
    const controller = new AbortController();
    async function load() {
      try {
        const meta = await fetchOsceSession(sessionId, controller.signal);
        if (!live) return;
        if (meta.initialization_state === "FAILED") throw new Error("Không chuẩn bị được lượt thi. Quay về sảnh để kiểm tra lại.");
        if (meta.initialization_state === "PREPARING") {setState({phase: "preparing", meta}); timer = setTimeout(() => void load(), 2000); return;}
        if (meta.status === "CANCELLED") {setState({phase: "cancelled", meta}); return;}
        if (meta.status === "FINALIZING" || meta.status === "COMPLETED") {
          setState({phase: meta.status === "COMPLETED" ? "loading_result" : "finalizing", meta});
          try {
            const result = await fetchOsceResult(sessionId, controller.signal);
            if (live) setState({phase: "complete", meta, result});
          } catch (error) {
            if (error instanceof OsceError && error.status === 409) {if (live) timer = setTimeout(() => void load(), 1500);}
            else throw error;
          }
          return;
        }
        const station = await fetchCurrentStation(sessionId, controller.signal);
        if (!live) return;
        if (["COMPLETED", "FINALIZING", "CANCELLED"].includes(station.session_status || "")) {timer = setTimeout(() => void load(), 0); return;}
        setState({phase: "active", meta, station});
      } catch (error) {if (live) setState({phase: "error", error: messageOf(error)});}
    }
    void load(); return () => {live = false; controller.abort(); if (timer) clearTimeout(timer);};
  }, [sessionId, refresh]);
  const back = state.meta?.purpose === "PREVIEW" ? "/quan-tri/tram-osce" : "/chay-tram";
  const wide = state.phase === "active" && state.station?.station_type === "CLINICAL_3D";
  const report = state.phase === "complete" || state.phase === "loading_result";
  const loadingMessage = {
    loading: "Đang tải lượt thi…",
    loading_result: "Đang tải kết quả…",
    preparing: "Đang chuẩn bị đầy đủ các trạm…",
    finalizing: "Đã nộp bài. Đang chấm và tổng hợp kết quả…",
  };
  return <div className="flex min-h-screen flex-col bg-slate-50 antialiased">
    <header className="flex min-h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:px-6"><div className="flex items-center gap-2.5"><span className="flex size-6 shrink-0 items-center justify-center bg-[#0A3268] text-xs font-bold text-white">H</span><h1 className="text-xs font-bold text-slate-900 sm:text-sm">{report ? "HMU OSCE · Báo cáo kết quả lượng giá" : "HMU OSCE · Phòng thi chạy trạm"}</h1></div><Link href={back} className="shrink-0 text-xs font-semibold text-slate-600 hover:text-slate-900">{state.meta?.purpose === "PREVIEW" ? "Về OSCE Studio" : "Về sảnh ôn luyện"}</Link></header>
    <main className={`mx-auto flex w-full flex-1 flex-col gap-4 p-3 sm:p-6 ${wide ? "max-w-[1680px]" : "max-w-[1440px]"}`}>
      {state.meta?.purpose === "PREVIEW" && <p role="status" className="border border-amber-200 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-900">Chạy thử đề · {state.meta.exam?.source === "DRAFT" ? "Bản nháp" : "Bản phát hành"} · Không tính vào lịch sử ôn luyện</p>}
      {state.meta?.exam && state.phase !== "complete" && <p className="text-xs text-slate-500">{state.meta.exam.title} · {state.meta.exam.specialty_code}</p>}
      {state.phase === "active" && state.station && <StationAttemptRoom key={state.station.attempt_id} sessionId={sessionId} data={state.station} onChanged={reload} />}
      {state.phase === "complete" && state.result && <Results result={state.result} />}
      {state.phase in loadingMessage && <section className="flex min-h-80 flex-col items-center justify-center gap-4 border border-slate-200 bg-white p-6 text-center"><Loader2 className="size-8 animate-spin text-[#0A3268]" aria-hidden="true" /><p role="status" className="text-sm font-semibold text-slate-800">{loadingMessage[state.phase as keyof typeof loadingMessage]}</p>{(state.phase === "preparing" || state.phase === "finalizing") && <p className="text-xs text-slate-500">Bạn có thể tải lại trang hoặc quay lại sau để xem trạng thái.</p>}</section>}
      {state.phase === "cancelled" && <p role="status" className="border border-slate-200 bg-white p-6 text-sm text-slate-700">Phiên ôn luyện đã hủy.</p>}
      {state.phase === "error" && <section className="space-y-3 border border-red-200 bg-white p-6"><p role="alert" className="text-sm text-red-800">{state.error}</p><Button variant="outline" onClick={reload}>Tải lại trạng thái phiên</Button></section>}
    </main>
  </div>;
}

function StationAttemptRoom({sessionId, data, onChanged}: {sessionId: string; data: CurrentStationData; onChanged: () => void}) {
  const {confirm, confirmationDialog} = useConfirmDialog();
  const chatEnd = useRef<HTMLDivElement>(null);
  const [selectedQuestion, setSelectedQuestion] = useState(0);
  const timedVideo = data.station_type === "VIDEO_CHECKPOINT" && Boolean(data.video_progress);
  const timedPlayer = useRef<TimedVideoHandle>(null);
  const [videoDuration, setVideoDuration] = useState(0);
  const [videoTime, setVideoTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [answers, setAnswers] = useState<Record<string, string>>(data.draft_answers || {});
  const [telemetry, setTelemetry] = useState<object | null>(null);
  const telemetryRef = useRef<object | null>(null); const sim = useRef<SandboxedSimulationHostHandle>(null);
  const video = useRef<HTMLVideoElement>(null); const socket = useRef<WebSocket | null>(null);
  const live = useRef(true); const busyRef = useRef(false); const timerRequest = useRef(false); const timeoutSent = useRef(false);
  const [busy, setBusy] = useState(false); const [error, setError] = useState(""); const [draftError, setDraftError] = useState("");
  const [deadline, setDeadline] = useState(data.deadline_at);
  const [ready, setReady] = useState((data.station_type !== "CLINICAL_3D" && !timedVideo) || Boolean(data.timer_started));
  const [timerError, setTimerError] = useState(""); const [timeLeft, setTimeLeft] = useState(() => remaining(data.deadline_at, data.time_limit_seconds));
  const [checkpoint, setCheckpoint] = useState<string | null>(null); const [done, setDone] = useState<string[]>([]);
  const [videoError, setVideoError] = useState(false); const [videoRetry, setVideoRetry] = useState(0);
  const [messages, setMessages] = useState<{sender: "AI" | "USER"; text: string}[]>([]);
  const [chatInput, setChatInput] = useState(""); const [chatError, setChatError] = useState(""); const [streaming, setStreaming] = useState(false);
  const [connected, setConnected] = useState(false); const [chatRetry, setChatRetry] = useState(0);
  const saveQueue = useRef<Promise<unknown>>(Promise.resolve());
  useEffect(() => {chatEnd.current?.scrollIntoView({block: "nearest"});}, [messages, streaming]);
  useEffect(() => {
    live.current = true;
    const player = sim.current; const element = video.current;
    return () => {
      live.current = false; socket.current?.close(); element?.pause();
      // React StrictMode immediately sets the same mounted instance up again.
      queueMicrotask(() => {if (!live.current) {player?.dispose(); if (element) {element.removeAttribute("src"); element.load();}}});
    };
  }, []);
  const startTimer = useCallback(async () => {
    if (ready || timerRequest.current || !live.current) return;
    timerRequest.current = true; setTimerError("");
    try {
      const result = await startStationTimer(sessionId, data.attempt_id);
      if (!live.current) return;
      if (result.attempt_id !== data.attempt_id || !result.timer_started || !result.deadline_at) throw new Error("Máy chủ chưa xác nhận bắt đầu đồng hồ.");
      setDeadline(result.deadline_at); setTimeLeft(remaining(result.deadline_at, result.time_limit)); setReady(true);
    } catch (error) {if (live.current) setTimerError(messageOf(error));}
    finally {timerRequest.current = false;}
  }, [ready, sessionId, data.attempt_id]);
  const updateTelemetry = useCallback((value: object) => {if (live.current) {telemetryRef.current = value; setTelemetry(value);}}, []);
  useEffect(() => {
    if (!ready) return;
    const timer = setInterval(() => setTimeLeft(value => deadline ? remaining(deadline, data.time_limit_seconds) : Math.max(0, value - 1)), 1000);
    return () => clearInterval(timer);
  }, [ready, deadline, data.time_limit_seconds]);
  const payload = useCallback((): Submission => ({attempt_id: data.attempt_id,
    answers: Object.entries(answers).map(([question_id, answer_text]) => ({question_id, answer_text})),
    ...(data.station_type === "CLINICAL_3D" ? {telemetry: telemetryRef.current} : {})}), [answers, data.attempt_id, data.station_type]);
  useEffect(() => {
    if (timedVideo || busy || (!Object.keys(answers).length && !telemetry)) return;
    const timer = setTimeout(() => {
      const body = payload();
      saveQueue.current = saveQueue.current.catch(() => {}).then(() => live.current && !busyRef.current ? saveStationDraft(sessionId, body) : undefined)
        .then(() => {if (live.current) setDraftError("");}).catch(() => {if (live.current) setDraftError("Chưa lưu được bản nháp. Nội dung đang nhập vẫn được giữ trên màn hình.");});
    }, 750);
    return () => clearTimeout(timer);
  }, [answers, telemetry, busy, payload, sessionId, timedVideo]);
  const perform = useCallback(async (mode: "next" | "finish" | "cancel") => {
    if (busyRef.current || !live.current) return;
    busyRef.current = true; setBusy(true); setError("");
    try {
      await saveQueue.current.catch(() => {});
      if (timedVideo && mode !== "cancel") await timedPlayer.current?.flush();
      if (!live.current) return;
      if (mode === "cancel") await cancelOsceSession(sessionId);
      else {
        const final = data.station_type === "CLINICAL_3D" && sim.current ? await sim.current.requestFinalTelemetry() : telemetryRef.current;
        if (!live.current) return;
        const body = {...payload(), ...(data.station_type === "CLINICAL_3D" ? {telemetry: final} : {})};
        if (mode === "finish") {await saveStationDraft(sessionId, body); await finishOsceSession(sessionId);}
        else await submitStation(sessionId, body);
      }
      if (live.current) onChanged();
    } catch (error) {if (live.current) setError(messageOf(error));}
    finally {busyRef.current = false; if (live.current) setBusy(false);}
  }, [sessionId, data.station_type, payload, onChanged, timedVideo]);
  useEffect(() => {
    if (ready && timeLeft === 0 && !timeoutSent.current) {timeoutSent.current = true; void perform("next");}
  }, [ready, timeLeft, perform]);
  useEffect(() => {
    if (data.station_type !== "PATIENT_INTERVIEW") return;
    let active = true; let ws: WebSocket | undefined;
    getWebSocketToken().then(token => {
      if (!active) return;
      const base = process.env.NEXT_PUBLIC_OSCE_WS_URL || `${location.protocol === "https:" ? "wss:" : "ws:"}//${location.hostname}:8001`;
      ws = new WebSocket(`${base}/sessions/${sessionId}/current-station/chat?token=${encodeURIComponent(token)}&enable_voice=false&attempt_id=${data.attempt_id}`);
      socket.current = ws;
      ws.onopen = () => {if (active) {setConnected(true); setChatError("");}};
      ws.onmessage = event => {
        if (!active) return;
        try {
          const value = JSON.parse(event.data);
          if (value.event === "history") setMessages((value.messages || []).map((m: {sender: string; text?: string}) => ({sender: m.sender === "STUDENT" ? "USER" : "AI", text: m.text || ""})));
          if (value.event === "reply_start") setStreaming(true);
          if (value.event === "reply_end") {setMessages(rows => [...rows, {sender: "AI", text: value.message?.text || ""}]); setStreaming(false);}
          if (value.event === "reply_error" || value.event === "error") {setStreaming(false); setChatError(typeof value.detail === "string" ? value.detail : "Không nhận được phản hồi.");}
        } catch {setChatError("Phản hồi hội thoại không hợp lệ."); setStreaming(false);}
      };
      ws.onerror = () => {if (active) setChatError("Không kết nối được người bệnh ảo. Hãy kết nối lại.");};
      ws.onclose = () => {if (active) {setConnected(false); setStreaming(false);}};
    }).catch(error => {if (active) setChatError(messageOf(error));});
    return () => {active = false; if (ws) {ws.onmessage = null; ws.onopen = null; ws.onerror = null; ws.onclose = null; ws.close();} if (socket.current === ws) socket.current = null;};
  }, [sessionId, data.attempt_id, data.station_type, chatRetry]);
  const currentCheckpoint = data.checkpoints?.find(cp => cp.id === checkpoint);
  const theoryQuestion = data.theory_questions?.[selectedQuestion];
  async function requestAction(mode: "next" | "finish" | "cancel") {
    if (busyRef.current) return;
    if (timedVideo && mode !== "cancel") {
      const accepted = await confirm({title: mode === "finish" ? "Nộp bài sớm" : "Nộp trạm video sớm", description: "Các mốc chưa trả lời sẽ không được tính điểm. Những câu đã trả lời vẫn được chấm. Bạn có muốn nộp sớm?", confirmLabel: "Xác nhận nộp sớm", cancelLabel: "Tiếp tục làm bài", destructive: true});
      if (accepted) void perform(mode);
      return;
    }
    if (mode === "next" && data.station_index < data.total_stations) {void perform(mode); return;}
    const accepted = await confirm(mode === "cancel"
      ? {title: "Xác nhận hủy lượt thi", description: "Lượt thi sẽ bị hủy. Bạn có muốn rời phòng thi?", confirmLabel: "Hủy lượt thi", cancelLabel: "Ở lại làm tiếp", destructive: true}
      : mode === "finish"
        ? {title: "Xác nhận nộp bài sớm", description: `Bạn đang ở trạm ${data.station_index}/${data.total_stations}. Các trạm chưa làm được ghi nhận chưa thực hiện và vẫn tính vào điểm tối đa.`, confirmLabel: "Xác nhận nộp bài sớm", cancelLabel: "Làm bài tiếp", destructive: true}
        : {title: "Xác nhận nộp bài thi", description: "Bạn đang ở trạm cuối cùng. Nộp bài để kết thúc lượt thi và tổng hợp kết quả?", confirmLabel: "Xác nhận nộp bài", cancelLabel: "Xem lại bài"});
    if (accepted) void perform(mode);
  }
  function sendChat(event: FormEvent) {
    event.preventDefault();
    if (!chatInput.trim() || !connected || streaming || busy || socket.current?.readyState !== WebSocket.OPEN) return;
    const text = chatInput.trim();
    socket.current.send(JSON.stringify({type: "text", text}));
    setMessages(rows => [...rows, {sender: "USER", text}]); setChatInput(""); setStreaming(true);
  }
  return <section className="flex flex-1 flex-col gap-4" aria-label={`Trạm ${data.station_index}`}>
    {confirmationDialog}
    <div className="flex flex-col justify-between gap-3 border border-slate-200 bg-white px-4 py-3 shadow-xs sm:flex-row sm:items-center">
      <div className="min-w-0 space-y-1"><div className="flex flex-wrap items-center gap-2"><span className="border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-700">Trạm {data.station_index} / {data.total_stations}</span><span className="bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">{labels[data.station_type]}</span></div><h2 className="text-base font-bold text-slate-900 sm:text-lg">{data.title}</h2></div>
      <div className="flex shrink-0 flex-wrap items-center gap-2 sm:gap-3">
        <div className="flex items-center gap-2 border border-slate-200 bg-slate-50 px-3 py-2"><Clock className={`size-4 ${ready && timeLeft < 60 ? "text-red-600" : "text-blue-700"}`} aria-hidden="true" /><span aria-label="Thời gian còn lại" className={`font-mono text-sm font-bold ${ready && timeLeft < 60 ? "text-red-600" : "text-slate-800"}`}>{ready ? clock(timeLeft) : "Chờ bắt đầu tính giờ"}</span></div>
        {data.station_index < data.total_stations && <Button variant="outline" className="rounded-none text-xs" disabled={busy} onClick={() => void requestAction("finish")}>Nộp bài sớm</Button>}
        <Button className={`rounded-none px-4 text-xs font-bold text-white ${data.station_index === data.total_stations ? "bg-emerald-700 hover:bg-emerald-800" : "bg-[#0A3268] hover:bg-blue-800"}`} disabled={busy || !ready} onClick={() => void requestAction("next")}>{busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : data.station_index === data.total_stations ? <CheckCircle2 className="size-3.5" aria-hidden="true" /> : <ArrowRight className="size-3.5" aria-hidden="true" />}{data.station_index < data.total_stations ? "Chuyển trạm tiếp theo" : "Nộp bài thi"}</Button>
        <Button variant="ghost" className="text-xs text-slate-500" disabled={busy} onClick={() => void requestAction("cancel")}><LogOut className="size-3.5" aria-hidden="true" />Hủy lượt thi</Button>
      </div>
    </div>
    {data.exam?.instruction?.trim() && <details open={data.station_index === 1} className="border border-slate-200 bg-white px-4 py-3 text-sm">
      <summary className="cursor-pointer font-semibold text-[#0A3268]">Hướng dẫn chung</summary>
      <p className="mt-3 whitespace-pre-wrap leading-relaxed text-slate-600">{data.exam.instruction}</p>
    </details>}
    {error && <div className="space-y-2 border border-red-200 bg-red-50 p-3"><p role="alert" className="text-sm text-red-800">{error}</p><Button variant="outline" onClick={onChanged}>Tải lại trạng thái trạm</Button></div>}
    {draftError && <p role="status" className="text-xs text-amber-800">{draftError}</p>}
    {timerError && <div className="space-y-2 border border-red-200 bg-red-50 p-3"><p role="alert">Chưa bắt đầu tính giờ: {timerError}</p><Button variant="outline" onClick={() => void startTimer()}>Thử bắt đầu tính giờ lại</Button></div>}
    <fieldset disabled={busy} className="min-w-0 flex-1 space-y-4">
      {data.station_type === "PATIENT_INTERVIEW" && <div className="grid flex-1 grid-cols-1 gap-4 md:grid-cols-12">
        <div className="space-y-4 md:col-span-4">
          {data.instruction && <div className="space-y-2 border border-amber-200 bg-amber-50/60 p-4 text-sm"><h3 className="flex items-center gap-1.5 font-bold text-amber-900"><AlertCircle className="size-4 text-amber-700" aria-hidden="true" />Hướng dẫn trạm thi</h3><p className="whitespace-pre-wrap leading-relaxed text-amber-800">{data.instruction}</p></div>}
          {data.patient_profile && <div className="space-y-3 border border-slate-200 bg-white p-4 text-sm">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2"><h3 className="font-bold text-slate-900">Hồ sơ người bệnh ảo</h3><span className={`border px-2 py-0.5 text-[10px] font-bold ${connected ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-slate-200 bg-slate-50 text-slate-500"}`}>{connected ? "Trực tuyến" : "Chưa kết nối"}</span></div>
            {(data.patient_profile.avt_id || data.patient_profile.avatar_url) && <QuestionMedia key={data.patient_profile.avt_id || data.patient_profile.avatar_url} assetId={data.patient_profile.avt_id} url={data.patient_profile.avatar_url} portrait />}
            <div className="space-y-1"><p className="text-sm font-bold text-slate-900">{data.patient_profile.name}</p><p className="text-slate-500">{data.patient_profile.age} tuổi · {data.patient_profile.gender === "MALE" ? "Nam" : data.patient_profile.gender === "FEMALE" ? "Nữ" : "Khác"}{data.patient_profile.patient_group ? ` · ${data.patient_profile.patient_group}` : ""}</p>{data.patient_profile.description && <p className="pt-2 leading-relaxed text-slate-600"><strong>Mô tả bệnh cảnh: </strong>{data.patient_profile.description}</p>}</div>
          </div>}
        </div>
        <div className="flex h-[520px] min-w-0 flex-col border border-slate-200 bg-white md:col-span-8 md:h-[calc(100dvh-240px)] md:min-h-[560px] md:max-h-[800px]"><div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 p-3"><span className="text-xs font-bold text-slate-800">Hội thoại khám bệnh với người bệnh ảo</span></div>
          <div role="log" aria-label="Hội thoại với người bệnh" className="flex-1 space-y-3 overflow-y-auto p-4">
            {messages.length === 0 && <div className="py-10 text-center text-xs text-slate-400">{connected ? "Bắt đầu đặt câu hỏi cho người bệnh…" : "Đang kết nối người bệnh ảo…"}</div>}
            {messages.map((message, index) => <div key={index} className={`flex items-start gap-2.5 ${message.sender === "USER" ? "justify-end" : "justify-start"}`}>{message.sender === "AI" && <div className="flex size-7 shrink-0 items-center justify-center bg-teal-600 text-xs font-bold text-white" aria-label="Người bệnh">BN</div>}<div className={`max-w-[80%] whitespace-pre-wrap break-words p-3 text-sm leading-relaxed ${message.sender === "USER" ? "bg-[#0A3268] text-white" : "bg-slate-100 text-slate-800"}`}><span className="sr-only">{message.sender === "USER" ? "Bạn: " : "Người bệnh: "}</span>{message.text}</div></div>)}
            {streaming && <p role="status" className="flex items-center gap-2 text-xs text-slate-400"><Loader2 className="size-3.5 animate-spin" aria-hidden="true" />Người bệnh đang trả lời…</p>}
            <div ref={chatEnd} />
          </div>
          {chatError && <p role="alert" className="mx-3 mb-2 border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800">{chatError}</p>}
          {!connected && <Button variant="outline" className="mx-3 mb-2 self-start text-xs" onClick={() => {setConnected(false); setChatRetry(value => value + 1);}}>Kết nối lại hội thoại</Button>}
          <form onSubmit={sendChat} className="flex items-center gap-2 border-t border-slate-200 p-3"><input aria-label="Câu hỏi cho người bệnh" placeholder="Nhập câu hỏi khám bệnh cho người bệnh…" className="h-10 min-w-0 flex-1 border border-slate-300 px-3 text-xs outline-none focus:border-[#0A3268]" value={chatInput} onChange={event => setChatInput(event.target.value)} /><Button type="submit" aria-label="Gửi câu hỏi" disabled={!connected || streaming || !chatInput.trim()} className="h-10 rounded-none bg-[#0A3268] px-4 text-xs font-bold text-white hover:bg-blue-800"><Send className="size-3.5" aria-hidden="true" />Gửi</Button></form>
        </div>
      </div>}
      {data.station_type === "THEORY" && <div className="grid flex-1 grid-cols-1 gap-4 md:grid-cols-12"><aside className="space-y-3 border border-slate-200 bg-white p-4 md:col-span-4"><h3 className="border-b border-slate-100 pb-2 text-xs font-bold uppercase tracking-wide text-slate-900">Danh sách câu hỏi trạm thi ({data.theory_questions?.length || 0})</h3><div className="space-y-2">{data.theory_questions?.map((question, index) => <button type="button" key={question.id} onClick={() => setSelectedQuestion(index)} aria-current={selectedQuestion === index ? "step" : undefined} className={`flex w-full items-center justify-between gap-2 border p-2.5 text-left text-xs font-semibold ${selectedQuestion === index ? "border-blue-600 bg-blue-50 text-blue-900" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`}><span className="truncate">Câu {index + 1}: {question.question_content}</span><span className={`shrink-0 px-1.5 py-0.5 text-[10px] ${answers[question.id]?.trim() ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-400"}`}>{answers[question.id]?.trim() ? "Đã ghi nhận" : "Chưa trả lời"}</span></button>)}</div>{data.instruction && <p className="border-t border-slate-100 pt-3 text-xs leading-6 text-slate-500">{data.instruction}</p>}</aside><article className="flex min-w-0 flex-col gap-4 border border-slate-200 bg-white p-5 md:col-span-8">{theoryQuestion ? <><div className="space-y-1"><span className="text-xs font-bold uppercase text-blue-700">Câu hỏi {selectedQuestion + 1} / {data.theory_questions!.length}</span><p className="text-sm font-bold leading-relaxed text-slate-900">{theoryQuestion.question_content}</p></div>{(theoryQuestion.media_url || theoryQuestion.media_asset_id) && <QuestionMedia key={theoryQuestion.id} url={theoryQuestion.media_url} assetId={theoryQuestion.media_asset_id} />}<div className="flex-1 space-y-2"><label className="text-xs font-semibold text-slate-600" htmlFor={`answer-${theoryQuestion.id}`}>Câu trả lời tự luận của bạn:</label><textarea id={`answer-${theoryQuestion.id}`} aria-label={theoryQuestion.question_content} rows={8} placeholder="Nhập lập luận và câu trả lời chuyên môn…" className={inputClass} value={answers[theoryQuestion.id] || ""} onChange={event => setAnswers(rows => ({...rows, [theoryQuestion.id]: event.target.value}))} /></div><div className="flex items-center justify-between border-t border-slate-100 pt-3"><Button variant="outline" className="rounded-none text-xs" disabled={selectedQuestion === 0} onClick={() => setSelectedQuestion(value => Math.max(0, value - 1))}>Câu trước</Button><Button className="rounded-none bg-[#0A3268] text-xs text-white hover:bg-blue-800" disabled={selectedQuestion >= (data.theory_questions?.length || 0) - 1} onClick={() => setSelectedQuestion(value => value + 1)}>Câu tiếp theo</Button></div></> : <p className="py-10 text-center text-xs text-slate-400">Không có câu hỏi lý thuyết.</p>}</article></div>}
      {timedVideo && <TimedVideoStation ref={timedPlayer} data={data} sessionId={sessionId} ready={ready} busy={busy} onStart={startTimer} onComplete={() => void perform("next")} onReload={onChanged} onAnswers={setAnswers} />}
      {data.station_type === "VIDEO_CHECKPOINT" && !timedVideo && <div className="space-y-3">{data.instruction && <p className="border border-slate-200 bg-white p-3 text-xs leading-6 text-slate-600">{data.instruction}</p>}<div className="relative flex aspect-video min-h-[420px] w-full items-center justify-center overflow-hidden border border-slate-300 bg-black shadow-md sm:min-h-0">
        <video key={videoRetry} ref={video} src={data.video_url} playsInline className="size-full object-contain" onError={() => setVideoError(true)} onLoadedMetadata={event => setVideoDuration(Number.isFinite(event.currentTarget.duration) ? event.currentTarget.duration : 0)} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onTimeUpdate={event => {setVideoTime(event.currentTarget.currentTime); if (checkpoint) return; const cp = data.checkpoints?.find(item => event.currentTarget.currentTime >= item.timestamp_seconds && !done.includes(item.id)); if (cp) {event.currentTarget.pause(); setCheckpoint(cp.id);}}} />
        {(videoError || !data.video_url) && <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-slate-900/95 p-6 text-center"><AlertCircle className="size-8 text-amber-400" aria-hidden="true" /><p role="alert" className="text-sm font-bold text-white">Chưa tải được video.</p><Button variant="outline" onClick={() => {setVideoError(false); setVideoRetry(value => value + 1);}}>Tải lại video</Button></div>}
        <div className="absolute inset-x-0 bottom-0 space-y-2 bg-linear-to-t from-black/90 to-transparent p-4 text-white"><div className="relative"><input type="range" aria-label="Vị trí phát video" className="w-full accent-blue-500" min={0} max={videoDuration || 1} step={0.1} value={Math.min(videoTime, videoDuration || 1)} disabled={!videoDuration || Boolean(checkpoint)} onChange={event => {if (video.current) video.current.currentTime = Number(event.target.value);}} />{videoDuration > 0 && data.checkpoints?.map(cp => <span key={cp.id} title={`Checkpoint ${clock(cp.timestamp_seconds)}`} className={`pointer-events-none absolute top-1/2 size-2 -translate-y-1/2 border border-white ${done.includes(cp.id) ? "bg-emerald-500" : "bg-amber-400"}`} style={{left: `${Math.min(100, 100 * cp.timestamp_seconds / videoDuration)}%`}} />)}</div><div className="flex items-center justify-between gap-3 text-xs"><div className="flex items-center gap-3"><button type="button" aria-label={playing ? "Tạm dừng video" : "Phát video"} disabled={Boolean(checkpoint)} onClick={() => {if (!video.current) return; if (playing) video.current.pause(); else void video.current.play().catch(() => setVideoError(true));}}>{playing ? <Pause className="size-4" /> : <Play className="size-4" />}</button><button type="button" aria-label={muted ? "Bật âm thanh" : "Tắt âm thanh"} onClick={() => {if (video.current) {video.current.muted = !muted; setMuted(!muted);}}}>{muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}</button><span className="font-mono">{clock(videoTime)} / {videoDuration ? clock(videoDuration) : "—"}</span></div><button type="button" aria-label="Toàn màn hình" onClick={() => void video.current?.parentElement?.requestFullscreen?.().catch(() => {})}><Maximize2 className="size-4" /></button></div></div>
        {currentCheckpoint && <div className="absolute inset-0 z-20 flex items-center justify-center overflow-y-auto bg-slate-900/80 p-3 sm:p-6"><div className="my-auto w-full max-w-xl space-y-4 border border-amber-200 bg-white p-4 shadow-xl sm:p-6"><p className="text-xs font-bold uppercase text-amber-700">Câu hỏi tại checkpoint {clock(currentCheckpoint.timestamp_seconds)}</p><label className="block text-sm font-bold leading-6 text-slate-900" htmlFor={`answer-${currentCheckpoint.id}`}>Checkpoint {clock(currentCheckpoint.timestamp_seconds)}: {currentCheckpoint.question_content}</label><textarea rows={4} id={`answer-${currentCheckpoint.id}`} className={inputClass} value={answers[currentCheckpoint.id] || ""} onChange={event => setAnswers(rows => ({...rows, [currentCheckpoint.id]: event.target.value}))} /><Button className="h-auto whitespace-normal rounded-none bg-[#0A3268] px-4 py-2 text-xs text-white hover:bg-blue-800" disabled={!answers[currentCheckpoint.id]?.trim()} onClick={() => {setDone(rows => [...rows, currentCheckpoint.id]); setCheckpoint(null); void video.current?.play().catch(() => {});}}>Xác nhận đáp án và tiếp tục video</Button></div></div>}
      </div></div>}
      {data.station_type === "CLINICAL_3D" && data.clinical_3d && <div className="grid grid-cols-1 gap-4 lg:grid-cols-12"><div className="relative flex h-[65vh] min-h-[420px] flex-col overflow-hidden border border-slate-300 bg-slate-950 shadow-sm lg:col-span-8 lg:h-[calc(100vh-220px)] lg:min-h-[640px]">{data.clinical_3d.runtime_mode === "DECLARATIVE_TEMPLATE" && data.clinical_3d.template_config ? <TemplateStationPlayer config={data.clinical_3d.template_config as unknown as ExamTemplateConfig} onTelemetryChange={updateTelemetry} onReady={startTimer} /> : <SandboxedSimulationHost ref={sim} bundleUrl={data.clinical_3d.bundle_url} stationCode={data.clinical_3d.station_code} sessionId={sessionId} stationId={data.clinical_3d.id} timeLimitSeconds={data.time_limit_seconds} onSimulationReady={startTimer} onTelemetryUpdate={updateTelemetry} />}{!ready && !timerError && <div role="status" className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 border border-slate-200 bg-white/90 p-6 text-center"><Loader2 className="size-8 animate-spin text-[#0A3268]" aria-hidden="true" /><p className="text-sm font-semibold text-slate-800">Đang chuẩn bị không gian trạm thi…</p><p className="text-xs text-slate-500">Thời gian làm bài bắt đầu sau khi trạm sẵn sàng và máy chủ xác nhận.</p></div>}</div><aside className="flex min-w-0 flex-col border border-slate-200 bg-white lg:col-span-4 lg:max-h-[max(640px,calc(100vh-220px))]"><div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3"><span className="text-xs font-bold text-slate-900">Bệnh cảnh &amp; Biện luận lâm sàng</span></div><div className="flex-1 space-y-4 overflow-y-auto p-4">{(data.instruction || data.clinical_3d.instruction) && <div className="space-y-1.5 border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-900"><h3 className="flex items-center gap-1.5 font-bold"><AlertCircle className="size-4 shrink-0" aria-hidden="true" />Thông tin bệnh nhân &amp; Chỉ dẫn trạm thi</h3><p className="whitespace-pre-wrap leading-relaxed">{data.instruction || data.clinical_3d.instruction}</p></div>}<h3 className="border-b border-slate-200 pb-1.5 text-xs font-bold uppercase tracking-wide text-slate-900">Danh sách câu hỏi lượng giá ({data.clinical_3d.reasoning_questions.length})</h3>{data.clinical_3d.reasoning_questions.map((question, index) => <div key={question.id} className="space-y-2 border border-slate-200 bg-slate-50/60 p-3"><label htmlFor={`answer-${question.id}`} className="block text-xs font-bold leading-relaxed text-slate-900"><span className="mr-1.5 text-blue-700">Câu {index + 1}:</span>{question.question_content}<span className="ml-1.5 text-[11px] font-semibold text-slate-500">({question.max_score}đ)</span></label><textarea id={`answer-${question.id}`} rows={4} placeholder="Nhập nhận định và lập luận chuyên môn…" className={inputClass} value={answers[question.id] || ""} onChange={event => setAnswers(rows => ({...rows, [question.id]: event.target.value}))} /></div>)}{data.clinical_3d.reasoning_questions.length === 0 && <p className="text-xs text-slate-500">Trạm này không có câu hỏi biện luận bổ sung.</p>}</div></aside></div>}
    </fieldset>
  </section>;
}

function QuestionMedia({url, assetId, portrait = false}: {url?: string; assetId?: string | null; portrait?: boolean}) {
  const [source, setSource] = useState(url || ""); const [error, setError] = useState(false); const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (url || !assetId) return;
    let active = true; const controller = new AbortController();
    fetchQuestionMedia(assetId, controller.signal).then(value => {if (active) {setSource(value); setError(false);}}).catch(() => {if (active) setError(true);});
    return () => {active = false; controller.abort();};
  }, [url, assetId, retry]);
  return error ? <div><p role="alert">{portrait ? "Chưa tải được ảnh bệnh nhân." : "Chưa tải được hình minh họa."}</p><Button variant="outline" onClick={() => {setError(false); setSource(url || ""); setRetry(value => value + 1);}}>Tải lại hình</Button></div> : source ? <Image src={source} alt={portrait ? "Ảnh bệnh nhân" : "Hình minh họa câu hỏi"} width={portrait ? 120 : 800} height={portrait ? 120 : 500} unoptimized className={portrait ? "size-28 border border-slate-200 bg-slate-50 object-contain" : "max-h-80 w-auto object-contain"} onError={() => setError(true)} /> : <p role="status">{portrait ? "Đang tải ảnh bệnh nhân…" : "Đang tải hình…"}</p>;
}

function Results({result}: {result: OsceEvaluationResult}) {
  const legacy = !result.mixed_exam;
  const passed = result.pass_status === "PASSED";
  const tone = legacy ? passed ? "border-t-emerald-600" : "border-t-rose-600" : "border-t-[#0A3268]";
  return <section className="w-full space-y-6">
    <div className={`space-y-6 border border-t-4 border-slate-200 ${tone} bg-white p-6 shadow-sm`}>
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="space-y-2"><span className={`border px-2.5 py-0.5 text-[11px] font-bold uppercase ${legacy ? passed ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-rose-200 bg-rose-50 text-rose-700" : "border-blue-200 bg-blue-50 text-blue-800"}`}>{legacy ? passed ? "Đạt theo ngưỡng hiển thị cũ" : "Chưa đạt theo ngưỡng hiển thị cũ" : "Đã hoàn thành"}</span><h2 className="text-xl font-bold text-slate-900">Kết quả ôn luyện</h2>{result.exam && <p className="text-xs text-slate-500">{result.exam.title}</p>}</div>
        <div className="flex shrink-0 items-center gap-6 border border-slate-200 bg-slate-50 p-4"><div className="text-center"><p className="text-xs font-medium text-slate-500">Tổng điểm</p><p className="text-2xl font-bold text-slate-900" data-testid="exam-total"><span className="sr-only">Tổng điểm: </span>{result.total_score} / {result.max_score}</p></div><div className="h-8 w-px bg-slate-200" /><div className="text-center"><p className="text-xs font-medium text-slate-500">Tỷ lệ</p><p className="text-2xl font-bold text-[#0A3268]">{result.max_score > 0 && Number.isFinite(result.percentage) ? `${result.percentage!.toFixed(1)}%` : "—"}</p></div></div>
      </div>
      <Link href={result.purpose === "PREVIEW" ? "/quan-tri/tram-osce" : "/chay-tram"} className="inline-flex items-center gap-2 bg-[#0A3268] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"><ArrowRight className="size-3.5" aria-hidden="true" />{result.purpose === "PREVIEW" ? "Về OSCE Studio" : "Về sảnh ôn luyện"}</Link>
    </div>
    <h3 className="text-sm font-bold text-slate-900">Chi tiết điểm số từng trạm thi ({result.station_results.length} trạm)</h3>
    {result.station_results.map(station => <article key={station.station_index} className="space-y-4 border border-slate-200 bg-white p-5">
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3"><div className="min-w-0 space-y-1"><p className="text-[11px] font-bold uppercase text-blue-700">Trạm {station.station_index} · {labels[station.station_type]}</p><h4 className="text-sm font-bold text-slate-900">{station.title}</h4>{station.attempt_status === "SKIPPED" && <p className="text-xs text-amber-800">Chưa thực hiện · Vẫn tính trong điểm tối đa của bài</p>}</div><p className="shrink-0 text-base font-bold text-slate-900">{station.score} <span className="text-xs font-normal text-slate-500">/ {station.max_score}đ</span></p></div>
      {station.feedback && <div className="space-y-1 border border-blue-200 bg-blue-50/60 p-4 text-sm text-blue-900"><p className="font-bold">Nhận xét:</p><p className="whitespace-pre-wrap leading-relaxed">{station.feedback}</p></div>}
      {Boolean(station.checkpoints?.length) && <div className="space-y-3"><p className="text-xs font-bold uppercase tracking-wide text-slate-700">Danh sách tiêu chí / câu hỏi lượng giá:</p>{station.checkpoints!.map((item, index) => <div key={index} className={`space-y-1.5 border p-4 text-sm ${item.is_correct ? "border-emerald-200 bg-emerald-50/30" : "border-slate-200 bg-slate-50/50"}`}><div className="flex items-start justify-between gap-3"><p className="font-bold text-slate-800">{item.timestamp && `[${item.timestamp}] `}{item.question}</p><p className="shrink-0 font-bold text-slate-700">+{item.score}đ</p></div><p className="whitespace-pre-wrap text-slate-600"><strong>Câu trả lời: </strong>{item.user_answer}</p>{item.correct_answer && <p className="whitespace-pre-wrap text-slate-600"><strong>Đáp án chấp nhận: </strong>{item.correct_answer}</p>}{item.explanation && <p className="whitespace-pre-wrap leading-relaxed text-slate-600"><strong>Nhận xét: </strong>{item.explanation}</p>}</div>)}</div>}
    </article>)}
  </section>;
}

"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { fetchCurrentStation, fetchOsceSession, fetchOsceResult, startStationTimer, submitStation, finishOsceSession,
  saveStationDraft, cancelOsceSession, getWebSocketToken, fetchQuestionMedia, OsceError } from "../services/osce.api";
import type { CurrentStationData, OsceEvaluationResult, SessionMetadata, Submission } from "../types/osce.types";
import { SandboxedSimulationHost, type SandboxedSimulationHostHandle } from "../3d_simulation/components/SandboxedSimulationHost";
import type { ExamTemplateConfig } from "@/features/osce-studio";

const TemplateStationPlayer = dynamic(() => import("@/features/osce-studio").then(mod => mod.TemplateStationPlayer), {ssr: false});
const inputClass = "w-full border border-slate-300 bg-white p-3 text-sm focus:border-blue-700 focus:outline-none";
const labels = {THEORY: "Lý thuyết", PATIENT_INTERVIEW: "Phỏng vấn bệnh nhân", VIDEO_CHECKPOINT: "Video checkpoint", CLINICAL_3D: "Trực quan 2D/3D"};
const messageOf = (error: unknown) => error instanceof Error ? error.message : "Không thực hiện được thao tác. Hãy thử lại.";
function remaining(deadline: string | null | undefined, fallback: number) {
  if (!deadline) return fallback;
  const date = Date.parse(/(Z|[+-]\d\d:\d\d)$/i.test(deadline) ? deadline : `${deadline}Z`);
  return Number.isFinite(date) ? Math.max(0, Math.ceil((date - Date.now()) / 1000)) : fallback;
}
const clock = (seconds: number) => `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${Math.floor(seconds % 60).toString().padStart(2, "0")}`;
type RoomState = {phase: "loading" | "preparing" | "finalizing" | "active" | "complete" | "cancelled" | "error";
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
          setState({phase: "finalizing", meta});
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
  return <main className="mx-auto min-h-screen w-full max-w-[1500px] space-y-4 bg-slate-50 p-4 sm:p-6">
    <header className="flex flex-wrap items-center justify-between gap-3 border bg-white p-4"><h1 className="font-bold text-slate-900">HMU OSCE · Ôn luyện chạy trạm</h1><Link href={back} className="text-sm text-blue-800">{state.meta?.purpose === "PREVIEW" ? "Về OSCE Studio" : "Về sảnh ôn luyện"}</Link></header>
    {state.meta?.purpose === "PREVIEW" && <p role="status" className="border border-amber-300 bg-amber-50 p-3 text-sm font-semibold">Chạy thử đề · {state.meta.exam?.source === "DRAFT" ? "Bản nháp" : "Bản phát hành"} · Không tính vào lịch sử ôn luyện</p>}
    {state.meta?.exam && <p className="text-sm text-slate-600">{state.meta.exam.title} · {state.meta.exam.specialty_code}</p>}
    {state.phase === "active" && state.station && <StationAttemptRoom key={state.station.attempt_id} sessionId={sessionId} data={state.station} onChanged={reload} />}
    {state.phase === "complete" && state.result && <Results result={state.result} />}
    {["loading", "preparing", "finalizing"].includes(state.phase) && <section className="space-y-3 border bg-white p-6"><p role="status">{state.phase === "loading" ? "Đang tải lượt thi…" : state.phase === "preparing" ? "Đang chuẩn bị đầy đủ các trạm…" : "Đã nộp bài. Đang chấm và tổng hợp kết quả…"}</p><p className="text-sm text-slate-500">Bạn có thể tải lại trang hoặc quay lại sau để xem trạng thái.</p></section>}
    {state.phase === "cancelled" && <p role="status" className="border bg-white p-6">Phiên ôn luyện đã hủy.</p>}
    {state.phase === "error" && <section className="space-y-3 border bg-white p-6"><p role="alert" className="text-red-800">{state.error}</p><Button variant="outline" onClick={reload}>Tải lại trạng thái phiên</Button></section>}
  </main>;
}

function StationAttemptRoom({sessionId, data, onChanged}: {sessionId: string; data: CurrentStationData; onChanged: () => void}) {
  const [answers, setAnswers] = useState<Record<string, string>>(data.draft_answers || {});
  const [telemetry, setTelemetry] = useState<object | null>(null);
  const telemetryRef = useRef<object | null>(null); const sim = useRef<SandboxedSimulationHostHandle>(null);
  const video = useRef<HTMLVideoElement>(null); const socket = useRef<WebSocket | null>(null);
  const live = useRef(true); const busyRef = useRef(false); const timerRequest = useRef(false); const timeoutSent = useRef(false);
  const [busy, setBusy] = useState(false); const [error, setError] = useState(""); const [draftError, setDraftError] = useState("");
  const [deadline, setDeadline] = useState(data.deadline_at);
  const [ready, setReady] = useState(data.station_type !== "CLINICAL_3D" || Boolean(data.timer_started));
  const [timerError, setTimerError] = useState(""); const [timeLeft, setTimeLeft] = useState(() => remaining(data.deadline_at, data.time_limit_seconds));
  const [checkpoint, setCheckpoint] = useState<string | null>(null); const [done, setDone] = useState<string[]>([]);
  const [videoError, setVideoError] = useState(false); const [videoRetry, setVideoRetry] = useState(0);
  const [messages, setMessages] = useState<{sender: "AI" | "USER"; text: string}[]>([]);
  const [chatInput, setChatInput] = useState(""); const [chatError, setChatError] = useState(""); const [streaming, setStreaming] = useState(false);
  const [connected, setConnected] = useState(false); const [chatRetry, setChatRetry] = useState(0);
  const saveQueue = useRef<Promise<unknown>>(Promise.resolve());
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
    if (busy || (!Object.keys(answers).length && !telemetry)) return;
    const timer = setTimeout(() => {
      const body = payload();
      saveQueue.current = saveQueue.current.catch(() => {}).then(() => live.current && !busyRef.current ? saveStationDraft(sessionId, body) : undefined)
        .then(() => {if (live.current) setDraftError("");}).catch(() => {if (live.current) setDraftError("Chưa lưu được bản nháp. Nội dung đang nhập vẫn được giữ trên màn hình.");});
    }, 750);
    return () => clearTimeout(timer);
  }, [answers, telemetry, busy, payload, sessionId]);
  const perform = useCallback(async (mode: "next" | "finish" | "cancel") => {
    if (busyRef.current || !live.current) return;
    busyRef.current = true; setBusy(true); setError("");
    try {
      await saveQueue.current.catch(() => {});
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
  }, [sessionId, data.station_type, payload, onChanged]);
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
  return <section className="space-y-4" aria-label={`Trạm ${data.station_index}`}>
    <div className="flex flex-wrap items-center justify-between gap-3 border bg-white p-4"><div><p className="text-sm text-blue-800">Trạm {data.station_index} / {data.total_stations} · {labels[data.station_type]}</p><h2 className="text-xl font-bold">{data.title}</h2></div>
      <div className="flex flex-wrap items-center gap-2"><span aria-label="Thời gian còn lại" className="border p-2 font-mono">{ready ? clock(timeLeft) : "Chờ bắt đầu tính giờ"}</span>
        <Button disabled={busy || !ready} onClick={() => {if (data.station_index < data.total_stations || window.confirm("Nộp bài thi và xem kết quả?")) void perform("next");}}>{data.station_index < data.total_stations ? "Chuyển trạm tiếp theo" : "Nộp bài thi"}</Button>
        {data.station_index < data.total_stations && <Button variant="outline" disabled={busy} onClick={() => {if (window.confirm("Nộp bài sớm? Các trạm chưa làm sẽ được ghi nhận chưa thực hiện.")) void perform("finish");}}>Nộp bài sớm</Button>}
        <Button variant="outline" disabled={busy} onClick={() => {if (window.confirm("Hủy lượt ôn luyện này?")) void perform("cancel");}}>Hủy lượt thi</Button>
      </div>
    </div>
    {data.instruction && <p className="whitespace-pre-wrap border bg-amber-50 p-4 text-sm">{data.instruction}</p>}
    {error && <div className="space-y-2 border bg-red-50 p-3"><p role="alert">{error}</p><Button variant="outline" onClick={onChanged}>Tải lại trạng thái trạm</Button></div>}
    {draftError && <p role="status" className="text-sm text-amber-800">{draftError}</p>}
    {timerError && <div className="space-y-2 border border-red-200 bg-red-50 p-3"><p role="alert">Chưa bắt đầu tính giờ: {timerError}</p><Button variant="outline" onClick={() => void startTimer()}>Thử bắt đầu tính giờ lại</Button></div>}
    <fieldset disabled={busy} className="space-y-4">
      {data.station_type === "THEORY" && data.theory_questions?.map((q, index) => <article className="space-y-3 border bg-white p-4" key={q.id}>
        <label className="block font-semibold" htmlFor={`answer-${q.id}`}>Câu {index + 1}. {q.question_content}</label>
        {(q.media_url || q.media_asset_id) && <QuestionMedia url={q.media_url} assetId={q.media_asset_id} />}
        <textarea id={`answer-${q.id}`} className={inputClass} rows={4} value={answers[q.id] || ""} onChange={e => setAnswers(rows => ({...rows, [q.id]: e.target.value}))} />
      </article>)}
      {data.station_type === "PATIENT_INTERVIEW" && <div className="grid gap-4 md:grid-cols-[280px_1fr]">
        <aside className="space-y-2 border bg-white p-4"><h3 className="font-semibold">Thông tin người bệnh</h3><p>{data.patient_profile?.name}</p><p className="text-sm">{data.patient_profile?.age} tuổi · {data.patient_profile?.gender === "MALE" ? "Nam" : data.patient_profile?.gender === "FEMALE" ? "Nữ" : "Khác"}</p><p className="text-sm">{data.patient_profile?.description}</p></aside>
        <div className="space-y-3 border bg-white p-4"><div role="log" className="max-h-[420px] min-h-48 space-y-3 overflow-auto">{messages.map((m, i) => <p key={i} className={`p-3 text-sm ${m.sender === "USER" ? "bg-blue-50" : "bg-slate-100"}`}><strong>{m.sender === "USER" ? "Bạn" : "Người bệnh"}: </strong>{m.text}</p>)}{streaming && <p role="status">Người bệnh đang trả lời…</p>}</div>
          {chatError && <p role="alert" className="text-sm text-red-800">{chatError}</p>}
          {!connected && <Button variant="outline" onClick={() => {setConnected(false); setChatRetry(value => value + 1);}}>Kết nối lại hội thoại</Button>}
          <form className="flex gap-2" onSubmit={event => {event.preventDefault(); if (!chatInput.trim() || !connected || streaming || busy || socket.current?.readyState !== WebSocket.OPEN) return; const text = chatInput.trim(); socket.current.send(JSON.stringify({type: "text", text})); setMessages(rows => [...rows, {sender: "USER", text}]); setChatInput(""); setStreaming(true);}}>
            <input className={inputClass} aria-label="Câu hỏi cho người bệnh" value={chatInput} onChange={e => setChatInput(e.target.value)} /><Button type="submit" disabled={!connected || streaming || !chatInput.trim()}>Gửi câu hỏi</Button>
          </form>
        </div>
      </div>}
      {data.station_type === "VIDEO_CHECKPOINT" && <div className="space-y-3 border bg-white p-4">
        <video key={videoRetry} ref={video} src={data.video_url} controls playsInline className="max-h-[65vh] w-full bg-black" onError={() => setVideoError(true)} onTimeUpdate={event => {
          if (checkpoint) return; const cp = data.checkpoints?.find(item => event.currentTarget.currentTime >= item.timestamp_seconds && !done.includes(item.id));
          if (cp) {event.currentTarget.pause(); setCheckpoint(cp.id);}
        }} />
        {(videoError || !data.video_url) && <div><p role="alert">Chưa tải được video.</p><Button variant="outline" onClick={() => {setVideoError(false); setVideoRetry(value => value + 1);}}>Tải lại video</Button></div>}
        <p className="text-sm text-slate-500">Phát video để trả lời các câu hỏi tại mốc đã định.</p>
        {currentCheckpoint && <div className="space-y-3 border border-amber-300 bg-amber-50 p-4"><label className="block font-semibold" htmlFor={`answer-${currentCheckpoint.id}`}>Checkpoint {clock(currentCheckpoint.timestamp_seconds)}: {currentCheckpoint.question_content}</label><textarea rows={4} id={`answer-${currentCheckpoint.id}`} className={inputClass} value={answers[currentCheckpoint.id] || ""} onChange={e => setAnswers(rows => ({...rows, [currentCheckpoint.id]: e.target.value}))} /><Button disabled={!answers[currentCheckpoint.id]?.trim()} onClick={() => {setDone(rows => [...rows, currentCheckpoint.id]); setCheckpoint(null); void video.current?.play().catch(() => {});}}>Xác nhận đáp án và tiếp tục video</Button></div>}
      </div>}
      {data.station_type === "CLINICAL_3D" && data.clinical_3d && <div className="space-y-4">
        {data.clinical_3d.runtime_mode === "DECLARATIVE_TEMPLATE" && data.clinical_3d.template_config ? <TemplateStationPlayer config={data.clinical_3d.template_config as unknown as ExamTemplateConfig} onTelemetryChange={updateTelemetry} onReady={startTimer} /> : <div className="h-[65vh] min-h-[360px]"><SandboxedSimulationHost ref={sim} bundleUrl={data.clinical_3d.bundle_url} stationCode={data.clinical_3d.station_code} sessionId={sessionId} stationId={data.clinical_3d.id} timeLimitSeconds={data.time_limit_seconds} onSimulationReady={startTimer} onTelemetryUpdate={updateTelemetry} /></div>}
        {data.clinical_3d.reasoning_questions.map(q => <div key={q.id} className="space-y-2 border bg-white p-4"><label htmlFor={`answer-${q.id}`} className="block font-semibold">{q.question_content}</label><textarea id={`answer-${q.id}`} rows={3} className={inputClass} value={answers[q.id] || ""} onChange={e => setAnswers(rows => ({...rows, [q.id]: e.target.value}))} /></div>)}
      </div>}
    </fieldset>
  </section>;
}

function QuestionMedia({url, assetId}: {url?: string; assetId?: string | null}) {
  const [source, setSource] = useState(url || ""); const [error, setError] = useState(false); const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (url || !assetId) return;
    let active = true; const controller = new AbortController();
    fetchQuestionMedia(assetId, controller.signal).then(value => {if (active) {setSource(value); setError(false);}}).catch(() => {if (active) setError(true);});
    return () => {active = false; controller.abort();};
  }, [url, assetId, retry]);
  return error ? <div><p role="alert">Chưa tải được hình minh họa.</p><Button variant="outline" onClick={() => {setError(false); setRetry(value => value + 1);}}>Tải lại hình</Button></div> : source ? <Image src={source} alt="Hình minh họa câu hỏi" width={800} height={500} unoptimized className="max-h-80 w-auto object-contain" onError={() => setError(true)} /> : <p role="status">Đang tải hình…</p>;
}

function Results({result}: {result: OsceEvaluationResult}) {
  return <section className="space-y-4"><div className="space-y-3 border bg-white p-6"><h2 className="text-2xl font-bold">Kết quả ôn luyện</h2>
    <p className="text-lg" data-testid="exam-total">Tổng điểm: <strong>{result.total_score} / {result.max_score}</strong></p><p>Tỷ lệ: {(result.percentage || 0).toFixed(1)}%</p>
    {!result.mixed_exam && <p>{result.pass_status === "PASSED" ? "Đạt theo ngưỡng hiển thị cũ" : "Chưa đạt theo ngưỡng hiển thị cũ"}</p>}
  </div>{result.station_results.map(station => <article key={station.station_index} className="space-y-3 border bg-white p-4"><h3 className="font-bold">Trạm {station.station_index}: {station.title}</h3><p className="text-sm">{labels[station.station_type]} · {station.attempt_status === "SKIPPED" ? "Chưa thực hiện" : "Đã hoàn tất"}</p><p>Điểm: {station.score} / {station.max_score}</p>{station.feedback && <p className="text-sm">{station.feedback}</p>}
    {station.checkpoints?.map((item, i) => <div key={i} className="space-y-1 border-t pt-3 text-sm"><p className="font-semibold">{item.timestamp && `[${item.timestamp}] `}{item.question}</p><p>Câu trả lời: {item.user_answer}</p>{item.correct_answer && <p>Đáp án chấp nhận: {item.correct_answer}</p>}<p>Điểm: {item.score}</p>{item.explanation && <p>{item.explanation}</p>}</div>)}
  </article>)}</section>;
}

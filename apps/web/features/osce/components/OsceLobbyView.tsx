"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, ChevronLeft, ChevronRight, ClipboardCheck, History, LoaderCircle, RefreshCw, Stethoscope } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fetchOsceEntry, fetchOsceHistory, OsceError, startOsceSession } from "../services/osce.api";
import type { OsceEntry, OsceHistoryItem, OsceHistoryPage, OsceStationType } from "../types/osce.types";

const reasons: Record<string, string> = {
  SPECIALTY_NOT_ASSIGNED: "Tài khoản chưa được gán chuyên ngành. Vui lòng liên hệ quản trị viên.",
  SPECIALTY_NOT_FOUND: "Chuyên ngành tài khoản chưa có trong danh mục. Vui lòng liên hệ quản trị viên.",
  NO_EXAM_AVAILABLE: "Chưa có đề đủ nguồn cho chuyên ngành của bạn. Vui lòng thử lại sau.",
  SESSION_PREPARING: "Đang chuẩn bị các trạm cho lượt luyện tập. Trang sẽ tự cập nhật khi sẵn sàng.",
  SESSION_FINALIZING: "Lượt trước đang được chấm. Bạn có thể mở lại để xem tiến độ.",
};
const stationLabels: Record<OsceStationType, string> = {THEORY: "Lý thuyết", PATIENT_INTERVIEW: "Phỏng vấn", VIDEO_CHECKPOINT: "Video", CLINICAL_3D: "2D/3D"};

function historyDate(value: string | null) {
  if (!value) return "—";
  const date = new Date(/(Z|[+-]\d\d:\d\d)$/i.test(value) ? value : `${value}Z`);
  if (!Number.isFinite(date.getTime())) return "—";
  return `${date.toLocaleDateString("vi-VN", {day: "2-digit", month: "2-digit", year: "numeric"})} · ${date.toLocaleTimeString("vi-VN", {hour: "2-digit", minute: "2-digit"})}`;
}

function historyScore(item: OsceHistoryItem) {
  if (typeof item.total_score !== "number" || !Number.isFinite(item.total_score)) return "—";
  const score = item.total_score.toLocaleString("vi-VN", {maximumFractionDigits: 2});
  return Number.isFinite(item.max_total_score) && item.max_total_score > 0
    ? `${score} / ${item.max_total_score.toLocaleString("vi-VN", {maximumFractionDigits: 2})}` : `${score} điểm`;
}

function historyDuration(value: number | null | undefined) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return "—";
  const seconds = Math.floor(value);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds % 3600 / 60);
  return [hours ? `${hours} giờ` : "", minutes ? `${minutes} phút` : "", seconds % 60 || !seconds ? `${seconds % 60} giây` : ""].filter(Boolean).join(" ");
}

function CompletedHistory({refreshKey}: {refreshKey: number}) {
  const [page, setPage] = useState(1);
  const [retry, setRetry] = useState(0);
  const [state, setState] = useState<{key: string; data?: OsceHistoryPage; error?: string}>({key: ""});
  const requestKey = `${page}:${refreshKey}:${retry}`;
  const loading = state.key !== requestKey;
  const data = loading ? undefined : state.data;
  const error = loading ? undefined : state.error;
  const totalPages = Math.max(1, Math.ceil((data?.total_records || 0) / 5));
  useEffect(() => {
    let live = true;
    const controller = new AbortController();
    fetchOsceHistory(page, controller.signal).then(data => {
      if (!live) return;
      const lastPage = Math.max(1, Math.ceil(data.total_records / 5));
      if (page > lastPage) {setPage(lastPage); return;}
      setState({key: requestKey, data});
    }).catch(error => {
      if (live) setState({key: requestKey, error: error instanceof OsceError && error.status === 401 ? "Vui lòng đăng nhập để xem lịch sử ôn luyện." : "Không tải được lịch sử ôn luyện. Hãy thử lại."});
    });
    return () => {live = false; controller.abort();};
  }, [page, requestKey]);
  return <section aria-labelledby="osce-history-heading" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
    <div className="flex items-center justify-between gap-4 border-b border-slate-100 px-5 py-5 sm:px-8">
      <div className="flex items-center gap-3">
        <History className="size-5 shrink-0 text-blue-700" aria-hidden="true" />
        <h2 id="osce-history-heading" className="text-lg font-semibold text-slate-900">Lịch sử ôn luyện</h2>
        {Boolean(data?.total_records) && <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">{data!.total_records} bài</span>}
      </div>
      <Button variant="ghost" aria-label="Làm mới lịch sử" disabled={loading} onClick={() => setRetry(value => value + 1)} className="shrink-0 text-slate-600"><RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" /><span className="hidden sm:inline">Làm mới</span></Button>
    </div>
    {loading && <div role="status" className="space-y-6 px-5 py-7 sm:px-8"><span className="sr-only">Đang tải lịch sử ôn luyện…</span>{[0, 1, 2].map(index => <div key={index} aria-hidden="true" className="flex animate-pulse items-center gap-5"><div className="space-y-2.5"><div className="h-4 w-48 rounded bg-slate-100" /><div className="h-3 w-32 rounded bg-slate-100" /></div><div className="ml-auto h-8 w-24 rounded bg-slate-100" /></div>)}</div>}
    {error && <div className="space-y-3 px-5 py-8 sm:px-8"><p role="alert" className="text-sm text-red-800">{error}</p><Button variant="outline" onClick={() => setRetry(value => value + 1)}>Thử lại lịch sử</Button></div>}
    {data && data.total_records === 0 && <div className="flex flex-col items-center gap-3 px-5 py-12 text-center sm:px-8">
      <div className="rounded-2xl bg-slate-50 p-4"><ClipboardCheck className="size-7 text-slate-400" aria-hidden="true" /></div>
      <p className="font-medium text-slate-800">Chưa có bài ôn luyện hoàn thành</p>
      <p className="max-w-sm text-sm leading-6 text-slate-500">Kết quả sẽ xuất hiện tại đây sau khi bạn hoàn thành bài và hệ thống chấm xong.</p>
    </div>}
    {data && data.total_records > 0 && <>
      <div aria-hidden="true" className="hidden grid-cols-[180px_minmax(0,1fr)_65px_120px_100px_135px] gap-5 border-b border-slate-100 bg-slate-50/70 px-8 py-3 text-xs font-medium text-slate-500 lg:grid"><span>Hoàn thành lúc</span><span>Các loại trạm</span><span>Số trạm</span><span>Thời gian làm</span><span>Điểm</span><span /></div>
      <ul className="divide-y divide-slate-100" aria-label="Các bài ôn luyện đã hoàn thành">
        {data.data.map(item => <li key={item.id} className="grid grid-cols-2 items-center gap-x-5 gap-y-4 px-5 py-5 transition-colors hover:bg-slate-50/60 sm:px-8 lg:grid-cols-[180px_minmax(0,1fr)_65px_120px_100px_135px]">
          <dl className="col-span-2 grid grid-cols-3 gap-x-5 gap-y-4 lg:contents">
            <div className="col-span-3 space-y-1 lg:col-span-1"><dt className="text-xs text-slate-500 lg:sr-only">Hoàn thành lúc</dt><dd className="text-sm font-semibold leading-6 tabular-nums text-slate-900">{historyDate(item.finished_at)}</dd></div>
            <div className="col-span-3 min-w-0 space-y-1.5 lg:col-span-1"><dt className="text-xs text-slate-500 lg:sr-only">Các loại trạm</dt><dd className="flex flex-wrap gap-1.5">{item.station_types.length > 0 ? item.station_types.map(kind => <span key={kind} className="rounded-md bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-800">{stationLabels[kind]}</span>) : <span className="text-sm text-slate-500">—</span>}</dd></div>
            <div className="space-y-1"><dt className="text-xs text-slate-500 lg:sr-only">Số trạm</dt><dd className="text-sm tabular-nums text-slate-700">{item.station_count}</dd></div>
            <div className="space-y-1"><dt className="text-xs text-slate-500 lg:sr-only">Thời gian làm</dt><dd className="text-sm tabular-nums text-slate-700">{historyDuration(item.duration_seconds)}</dd></div>
            <div className="space-y-1"><dt className="text-xs text-slate-500 lg:sr-only">Điểm</dt><dd className="text-sm font-semibold tabular-nums text-blue-900">{historyScore(item)}</dd></div>
          </dl>
          <Link href={`/chay-tram/${item.id}`} className="col-span-2 inline-flex min-h-10 items-center justify-center gap-2 justify-self-end rounded-lg border border-slate-200 px-3 text-sm font-medium text-blue-700 transition-colors hover:border-blue-200 hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 lg:col-span-1">Xem kết quả<ArrowRight className="size-4" aria-hidden="true" /></Link>
        </li>)}
      </ul>
      {totalPages > 1 && <nav aria-label="Phân trang lịch sử ôn luyện" className="flex items-center justify-between gap-3 border-t border-slate-100 px-5 py-4 sm:px-8"><p className="text-xs text-slate-500 sm:text-sm">Trang {page} / {totalPages}</p><div className="flex gap-2"><Button variant="outline" aria-label="Trang lịch sử trước" disabled={page === 1} onClick={() => setPage(value => value - 1)}><ChevronLeft className="size-4" aria-hidden="true" /><span className="hidden sm:inline">Trang trước</span></Button><Button variant="outline" aria-label="Trang lịch sử sau" disabled={page === totalPages} onClick={() => setPage(value => value + 1)}><span className="hidden sm:inline">Trang sau</span><ChevronRight className="size-4" aria-hidden="true" /></Button></div></nav>}
    </>}
  </section>;
}

export function OsceLobbyView() {
  const router = useRouter();
  const [entry, setEntry] = useState<OsceEntry | null>(null);
  const [error, setError] = useState(""); const [starting, setStarting] = useState(false);
  const [refresh, setRefresh] = useState(0); const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let live = true; let timer: ReturnType<typeof setTimeout> | undefined;
    const controller = new AbortController();
    async function load() {
      try {
        const data = await fetchOsceEntry(controller.signal);
        if (!live) return;
        setEntry(data); setError(""); setLoaded(true);
        if (data.reason === "SESSION_PREPARING") timer = setTimeout(() => void load(), 2000);
      } catch (error) {
        if (live) {setLoaded(true); setError(error instanceof OsceError && error.status === 401 ? "Vui lòng đăng nhập để ôn luyện OSCE." : error instanceof Error ? error.message : "Không tải được trạng thái luyện tập.");}
      }
    }
    void load(); return () => {live = false; controller.abort(); if (timer) clearTimeout(timer);};
  }, [refresh]);
  async function start() {
    if (starting || !entry) return;
    if (entry.current_session?.initialization_state === "READY") {router.push(`/chay-tram/${entry.current_session.session_id}`); return;}
    setStarting(true); setError("");
    try {
      const session = await startOsceSession();
      if (session.initialization_state === "READY") router.push(`/chay-tram/${session.session_id}`);
      else setRefresh(value => value + 1);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Chưa xác nhận được lượt thi. Kiểm tra lại trạng thái trước khi bắt đầu tiếp.");
      // Do not automatically POST again after a lost response.
      setEntry(null);
    } finally {setStarting(false);}
  }
  const current = entry?.current_session;
  const blocked = starting || !loaded || !entry || Boolean(error) || current?.initialization_state === "PREPARING" || (!current && !entry.can_start);
  const waiting = entry?.reason === "SESSION_PREPARING" || entry?.reason === "SESSION_FINALIZING";
  return <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6 sm:py-10 lg:py-12">
    <section aria-labelledby="osce-lobby-heading" className="grid overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="space-y-6 bg-linear-to-br from-blue-50/70 via-white to-white p-6 sm:p-8">
        <div className="flex items-center gap-4"><div className="rounded-xl bg-blue-600 p-3 text-white"><Stethoscope className="size-6" aria-hidden="true" /></div><h1 id="osce-lobby-heading" className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Ôn luyện OSCE</h1></div>
        <p className="max-w-lg text-sm leading-7 text-slate-600 sm:text-base">Bắt đầu một bài ôn luyện được chọn tự động theo chuyên ngành của bạn.</p>
        {entry?.specialty && <div className="space-y-1.5"><p className="text-xs font-medium text-slate-500">Chuyên ngành của bạn</p><p className="text-base font-semibold text-blue-950">{entry.specialty.name}<span className="ml-2 text-sm font-normal text-slate-500">· {entry.specialty.major_specialty}</span></p></div>}
      </div>
      <div className="flex flex-col justify-center gap-4 border-t border-slate-200/80 bg-slate-50/60 p-6 sm:p-8 lg:border-t-0 lg:border-l">
        <p className="text-sm font-semibold text-slate-800">{current ? "Lượt ôn luyện đang mở" : entry?.can_start ? "Sẵn sàng ôn luyện" : "Trạng thái ôn luyện"}</p>
        {!loaded && <p role="status" className="flex items-center gap-2 text-sm text-slate-500"><LoaderCircle className="size-4 animate-spin" aria-hidden="true" />Đang kiểm tra lượt luyện tập…</p>}
        {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm leading-6 text-red-800">{error}</p>}
        {loaded && entry?.reason && <p role="status" className={`rounded-lg border p-3 text-sm leading-6 ${waiting ? "border-blue-100 bg-blue-50 text-blue-900" : "border-amber-200/70 bg-amber-50/70 text-amber-950"}`}>{reasons[entry.reason] || "Chưa thể bắt đầu lượt mới."}</p>}
        <Button className="h-12 w-full gap-2 rounded-xl bg-blue-600 text-sm font-semibold text-white hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-500 disabled:opacity-100" onClick={() => void start()} disabled={blocked}>
          {starting ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : !blocked ? <ArrowRight className="size-4" aria-hidden="true" /> : null}
          {starting ? "Đang chuẩn bị…" : current?.status === "FINALIZING" ? "Xem tiến độ chấm" : current ? "Tiếp tục ôn luyện" : "Bắt đầu ôn luyện"}
        </Button>
        <Button variant="ghost" className="h-auto self-center py-1 text-xs text-slate-600 hover:text-blue-700" disabled={starting || !loaded} onClick={() => {setLoaded(false); setRefresh(value => value + 1);}}><RefreshCw className="size-3.5" aria-hidden="true" />Kiểm tra lại trạng thái</Button>
      </div>
    </section>
    <CompletedHistory refreshKey={refresh} />
  </div>;
}

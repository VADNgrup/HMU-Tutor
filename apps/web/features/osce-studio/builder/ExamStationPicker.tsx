"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import { AlertCircle, ArrowLeft, Box, Check, Clock3, FileText, Film, ImageOff, Loader2, Play, RefreshCw, Search, Stethoscope } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { fetchMediaDetail, fetchStationCatalog, fetchStationContent, studioRequest } from "../services/studio.api";
import { STATION_LABELS, type CatalogPage, type CatalogStation, type ExamPosition, type StationBankItem, type StationContentPreview, type StationKind } from "../types/studio.types";
import { durationText } from "./StationAuthoringFields";

export const stationKey = (item: Pick<CatalogStation, "station_type" | "station_id">) => `${item.station_type}:${item.station_id}`;
const iconFor = {THEORY: FileText, PATIENT_INTERVIEW: Stethoscope, VIDEO_CHECKPOINT: Film, CLINICAL_3D: Box};
const inputClass = "h-9 w-full min-w-0 rounded-md border border-slate-200 bg-white px-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";
const mediaContext = createContext<Map<string, Promise<string>> | null>(null);

export function StationMediaProvider({children}: {children: ReactNode}) {
  const [cache] = useState(() => new Map<string, Promise<string>>());
  return <mediaContext.Provider value={cache}>{children}</mediaContext.Provider>;
}

/** Metadata stays local to this editor. Source content is loaded only on inspection. */
export function useExamStationMetadata(positions: ExamPosition[]) {
  const cache = useRef<Record<string, CatalogStation | null>>({});
  const [items, setItems] = useState<Record<string, CatalogStation | null>>({});
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const refsKey = JSON.stringify([...new Map(positions.filter(p => p.selection_mode === "FIXED" && p.station_type && p.station_id)
    .map(p => [`${p.station_type}:${p.station_id}`, {station_type: p.station_type!, station_id: p.station_id!}])).values()]);
  useEffect(() => {
    const refs: Pick<CatalogStation, "station_type" | "station_id">[] = JSON.parse(refsKey);
    const missing = refs.filter(ref => !(stationKey(ref) in cache.current));
    if (!missing.length) return;
    let live = true;
    const controller = new AbortController();
    // Defer one tick so StrictMode's immediate setup/cleanup does not send
    // the same metadata batch twice in development.
    const timer = setTimeout(() => {
      const batches: Promise<CatalogPage>[] = [];
      for (const kind of Object.keys(iconFor) as StationKind[]) {
        const ids = missing.filter(ref => ref.station_type === kind).map(ref => ref.station_id);
        for (let start = 0; start < ids.length; start += 50) {
          batches.push(fetchStationCatalog({station_type: kind, station_ids: ids.slice(start, start + 50), page_size: 50}, controller.signal));
        }
      }
      Promise.all(batches).then(pages => {
        if (!live) return;
        const found = Object.fromEntries(pages.flatMap(page => page.items).map(item => [stationKey(item), item]));
        for (const ref of missing) cache.current[stationKey(ref)] = found[stationKey(ref)] || null;
        setItems({...cache.current}); setError(false);
      }).catch(() => {if (live) setError(true);});
    }, 0);
    return () => {live = false; clearTimeout(timer); controller.abort();};
  }, [refsKey, retry]);
  const remember = useCallback((rows: CatalogStation[]) => {
    for (const item of rows) cache.current[stationKey(item)] = item;
    setItems({...cache.current});
  }, []);
  const refresh = useCallback(() => {cache.current = {}; setItems({}); setError(false); setRetry(value => value + 1);}, []);
  return {items, error, remember, refresh};
}

function StationImage({item, large = false}: {item: CatalogStation; large?: boolean}) {
  const cache = useContext(mediaContext);
  const target = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [url, setUrl] = useState("");
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const id = item.preview_asset_id;
  useEffect(() => {
    const observer = new IntersectionObserver(entries => {if (entries.some(e => e.isIntersecting)) {setVisible(true); observer.disconnect();}});
    if (target.current) observer.observe(target.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!id || !visible) return;
    let live = true;
    let promise = cache?.get(id);
    if (!promise) {promise = fetchMediaDetail(id).then(asset => asset.preview_url); cache?.set(id, promise);}
    promise.then(value => {if (live) {setUrl(value); setFailed(false);}}).catch(() => {if (live) setFailed(true); cache?.delete(id);});
    return () => {live = false;};
  }, [id, visible, retry, cache]);
  const Icon = failed ? ImageOff : iconFor[item.station_type];
  return <div ref={target} className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-md border border-slate-100 bg-slate-50 ${large ? "h-36 w-full" : "size-16"}`}>
    {url && !failed ? <Image src={url} alt={`Minh họa ${item.title}`} unoptimized fill sizes={large ? "500px" : "64px"} className="object-contain" onError={() => {setFailed(true); if (id) cache?.delete(id);}} /> : <Icon className={`${large ? "size-9" : "size-6"} text-slate-400`} aria-hidden="true" />}
    {failed && <button type="button" aria-label="Tải lại ảnh minh họa" title="Tải lại ảnh minh họa" className="absolute right-1 bottom-1 rounded bg-white p-1 text-slate-600 shadow-sm" onClick={event => {event.stopPropagation(); setUrl(""); setFailed(false); setRetry(value => value + 1);}}><RefreshCw className="size-3" aria-hidden="true" /></button>}
  </div>;
}

function taskSummary(item: CatalogStation) {
  if (item.station_type === "THEORY") return `${item.summary.question_count || 0} câu hỏi`;
  if (item.station_type === "PATIENT_INTERVIEW") return `${item.summary.rubric_count || 0} tiêu chí đánh giá`;
  if (item.station_type === "VIDEO_CHECKPOINT") return `${item.summary.checkpoint_count || 0} mốc dừng`;
  return ({sequence: "Sắp xếp quy trình", "hotspot-sequence": "Xác định mốc giải phẫu", "image-region": "Xác định vùng trên ảnh", "audio-count": "Nghe và đếm"}[item.summary.interaction_type || ""] || "Mô phỏng tương tác");
}

export function StationSummaryCard({item, children, timeOverride}: {item: CatalogStation; children?: ReactNode; timeOverride?: number | null}) {
  return <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-4" data-testid="attached-station">
    <div className="flex items-start gap-3"><StationImage key={item.preview_asset_id || item.station_id} item={item} /><div className="min-w-0 flex-1 space-y-1.5"><span className="text-[11px] font-medium text-blue-700">{STATION_LABELS[item.station_type]}</span><h4 className="break-words text-sm font-semibold text-slate-900">{item.title}</h4><p className="line-clamp-2 text-xs leading-5 text-slate-600">{item.preview_text || "Chưa có mô tả nội dung. Xem nội dung trạm để kiểm tra."}</p></div></div>
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600"><span className="inline-flex items-center gap-1"><Clock3 className="size-3.5" aria-hidden="true" />{durationText(timeOverride || item.time_limit)}</span><span>{item.max_score ?? "—"} điểm</span><span>{taskSummary(item)}</span></div>
    <p className="text-xs text-slate-500">{item.bank_title}</p>
    {!item.ready_for_exam && <p className="text-xs leading-5 text-amber-800">{item.issues.map(issue => issue.message_vi).join(" ")}</p>}
    {children && <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">{children}</div>}
  </div>;
}

function LazyQuestionImage({assetId}: {assetId: string}) {
  const [url, setUrl] = useState(""); const [error, setError] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  function load() {
    request.current?.abort(); const controller = new AbortController(); request.current = controller;
    setError(false);
    studioRequest<{view_url: string}>(`media/assets/${assetId}/view-url`, "GET", undefined, controller.signal)
      .then(asset => {if (!controller.signal.aborted) setUrl(asset.view_url);}).catch(() => {if (!controller.signal.aborted) setError(true);});
  }
  return <div className="space-y-2">{url ? <Image src={url} width={640} height={360} alt="Hình đính kèm câu hỏi" unoptimized className="max-h-64 w-full object-contain" onError={() => {setUrl(""); setError(true);}} /> : <Button size="sm" variant="outline" onClick={load}>{error ? "Tải lại hình câu hỏi" : "Xem hình câu hỏi"}</Button>}</div>;
}

function LazyVideo({assetId}: {assetId: string}) {
  const [url, setUrl] = useState(""); const [error, setError] = useState(false);
  const request = useRef<AbortController | null>(null); const player = useRef<HTMLVideoElement>(null);
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {const video = player.current; return () => {if (video) {video.pause(); video.removeAttribute("src"); video.load();}};}, [url]);
  async function load() {
    request.current?.abort(); const controller = new AbortController(); request.current = controller;
    setError(false);
    try {const asset = await studioRequest<{view_url: string}>(`media/assets/${assetId}/view-url`, "GET", undefined, controller.signal); if (!controller.signal.aborted) setUrl(asset.view_url);}
    catch {if (!controller.signal.aborted) setError(true);}
  }
  return url ? <video ref={player} src={url} controls preload="none" className="max-h-72 w-full bg-black" onError={() => {setUrl(""); setError(true);}} /> : <Button variant="outline" onClick={() => void load()}><Play className="size-4" aria-hidden="true" />{error ? "Tải lại video" : "Xem video"}</Button>;
}

function Answers({children}: {children: ReactNode}) {
  return <details className="rounded border border-slate-200 bg-slate-50 p-3 text-xs"><summary className="cursor-pointer font-medium text-slate-600">Đáp án và hướng dẫn chấm</summary><div className="mt-2 space-y-2 whitespace-pre-wrap leading-5 text-slate-600">{children}</div></details>;
}

function ContentPreview({item, onReady, onPreview3D}: {item: CatalogStation; onReady: (key: string) => void; onPreview3D: (item: CatalogStation) => void}) {
  const [content, setContent] = useState<StationContentPreview | null>(null);
  const [failed, setFailed] = useState(false); const [retry, setRetry] = useState(0);
  const kind = item.station_type; const id = item.station_id;
  useEffect(() => {
    let live = true; const controller = new AbortController();
    const timer = setTimeout(() => {
      fetchStationContent({station_type: kind, station_id: id}, controller.signal).then(value => {if (live) {setContent(value); setFailed(false); onReady(`${kind}:${id}`);}}).catch(() => {if (live) setFailed(true);});
    }, 0);
    return () => {live = false; clearTimeout(timer); controller.abort();};
  }, [kind, id, retry, onReady]);
  if (failed) return <div className="space-y-3 rounded-md border border-amber-200 bg-amber-50 p-4"><p role="alert" className="text-sm text-amber-900">Chưa tải được nội dung trạm. Lựa chọn trong đề vẫn được giữ.</p><Button variant="outline" onClick={() => {setFailed(false); setRetry(value => value + 1);}}>Thử tải lại nội dung</Button></div>;
  if (!content) return <p role="status" className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="size-4 animate-spin" aria-hidden="true" />Đang tải nội dung trạm…</p>;
  return <div className="space-y-5" data-testid="station-content-preview">
    {item.preview_asset_id && <StationImage key={item.preview_asset_id} item={item} large />}
    {content.instruction && <div className="space-y-1.5"><h4 className="text-xs font-semibold uppercase text-slate-500">Hướng dẫn trạm</h4><p className="whitespace-pre-wrap text-sm leading-6 text-slate-700">{content.instruction}</p></div>}
    {content.patient && <div className="space-y-2 rounded-md bg-slate-50 p-3"><h4 className="text-sm font-semibold text-slate-900">Bệnh cảnh</h4><p className="text-sm text-slate-700">{content.patient.name} · {content.patient.age} tuổi · {content.patient.gender === "MALE" ? "Nam" : content.patient.gender === "FEMALE" ? "Nữ" : "Khác"}</p>{content.patient.description && <p className="whitespace-pre-wrap text-sm leading-6 text-slate-600">{content.patient.description}</p>}</div>}
    {content.opening_message && <div className="space-y-1.5"><h4 className="text-xs font-semibold uppercase text-slate-500">Lời mở đầu của bệnh nhân</h4><p className="whitespace-pre-wrap text-sm leading-6 text-slate-700">{content.opening_message}</p></div>}
    {content.video_asset_id && <LazyVideo key={content.video_asset_id} assetId={content.video_asset_id} />}
    {content.practice && <div className="space-y-3"><h4 className="text-sm font-semibold text-slate-900">Nội dung thực hành · {taskSummary(item)}</h4>{content.practice.prompt && <p className="whitespace-pre-wrap text-sm leading-6 text-slate-700">{content.practice.prompt}</p>}<ul className="list-disc space-y-1 pl-5 text-sm text-slate-600">{content.practice.activities.map((label, index) => <li key={index}>{label}</li>)}</ul>{(content.practice.answers.length > 0 || content.practice.explanation) && <Answers><p>{content.practice.answers.join(" → ")}</p>{content.practice.explanation && <p>{content.practice.explanation}</p>}</Answers>}<Button variant="outline" onClick={() => onPreview3D(item)}><Play className="size-4" aria-hidden="true" />Mở mô phỏng</Button></div>}
    {content.questions.length > 0 && <div className="space-y-3"><h4 className="text-sm font-semibold text-slate-900">{item.station_type === "VIDEO_CHECKPOINT" ? "Các mốc dừng và câu hỏi" : "Câu hỏi đánh giá"}</h4>{content.questions.map((question, index) => <article key={index} className="space-y-3 rounded-md border border-slate-200 p-3"><div className="flex items-start justify-between gap-3"><h5 className="whitespace-pre-wrap text-sm font-medium leading-6 text-slate-800">{question.timestamp_seconds !== null ? `${durationText(question.timestamp_seconds)} · ` : `Câu ${index + 1}. `}{question.question_content}</h5><span className="shrink-0 text-xs text-slate-500">{question.score} điểm</span></div>{question.media_asset_id && <LazyQuestionImage key={question.media_asset_id} assetId={question.media_asset_id} />}{(question.accepted_answers.length > 0 || question.explanation) && <Answers>{question.accepted_answers.map((answer, i) => <p key={i}>{answer}</p>)}{question.explanation && <p>{question.explanation}</p>}</Answers>}</article>)}</div>}
    {content.criteria.length > 0 && <div className="space-y-3"><h4 className="text-sm font-semibold text-slate-900">Tiêu chí đánh giá</h4>{content.criteria.map((criterion, index) => <article key={index} className="space-y-2 rounded-md border border-slate-200 p-3"><h5 className="text-sm font-medium text-slate-800">{criterion.title}</h5>{criterion.description && <p className="whitespace-pre-wrap text-sm leading-6 text-slate-600">{criterion.description}</p>}<Answers>{criterion.levels.map((level, i) => <p key={i}><strong>{level.min_score}–{level.max_score} điểm: </strong>{level.description}</p>)}</Answers></article>)}</div>}
    {!content.instruction && !content.patient && !content.practice && !content.questions.length && !content.criteria.length && <p className="text-sm text-slate-500">Trạm chưa có nội dung để xem.</p>}
  </div>;
}

interface PickerProps {
  position: ExamPosition; positionIndex: number; specialty: string; specialtyName: string;
  banks: StationBankItem[]; positions: ExamPosition[]; initialItem?: CatalogStation | null;
  onClose: () => void; onSelect: (item: CatalogStation) => void; onPreview3D: (item: CatalogStation) => void;
}

export function ExamStationPicker({position, positionIndex, specialty, specialtyName, banks, positions, initialItem, onClose, onSelect, onPreview3D}: PickerProps) {
  const random = position.selection_mode === "RANDOM";
  const [filters, setFilters] = useState({q: "", bank_id: "", status: "", page: 1});
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<{key: string; data?: CatalogPage; error?: boolean} | null>(null);
  const [active, setActive] = useState<CatalogStation | null>(initialItem || null);
  const [readyKey, setReadyKey] = useState(""); const [retry, setRetry] = useState(0);
  const [mobileDetail, setMobileDetail] = useState(Boolean(initialItem));
  const notifyReady = useCallback((key: string) => setReadyKey(key), []);
  const requestKey = JSON.stringify({filters: {...filters, q: query}, specialty, type: position.station_type, bank_ids: random ? position.bank_ids : [], retry});
  useEffect(() => {const timer = setTimeout(() => setQuery(filters.q), 250); return () => clearTimeout(timer);}, [filters.q]);
  useEffect(() => {
    if (filters.q !== query) return;
    let live = true; const controller = new AbortController(); const state = JSON.parse(requestKey);
    fetchStationCatalog({...state.filters, specialty_code: state.specialty, station_type: state.type,
      ...(random ? {bank_id: undefined, bank_ids: state.bank_ids, eligible_only: true} : {})}, controller.signal)
      .then(data => {if (live) setResult({key: requestKey, data});})
      .catch(() => {if (live) setResult({key: requestKey, error: true});});
    return () => {live = false; controller.abort();};
  }, [requestKey, random, filters.q, query]);
  const settled = result?.key === requestKey && filters.q === query;
  const data = settled ? result?.data : undefined;
  const compatibleBanks = banks.filter(bank => bank.specialty_code === specialty);
  const duplicateAt = (item: CatalogStation) => positions.findIndex(p => p.id !== position.id && p.selection_mode === "FIXED" && p.station_type === item.station_type && p.station_id === item.station_id);
  const reason = (item: CatalogStation) => duplicateAt(item) >= 0 ? `Đã chọn cố định ở trạm ${duplicateAt(item) + 1}` : item.specialty_code !== specialty ? "Trạm không thuộc chuyên ngành của đề." : !item.ready_for_exam ? item.issues.map(issue => issue.message_vi).join(" ") : "";
  const chooseDisabled = !active || !settled || !data || Boolean(reason(active)) || readyKey !== stationKey(active);
  function inspect(item: CatalogStation) {
    if (!active || stationKey(active) !== stationKey(item)) setReadyKey("");
    setActive(item); setMobileDetail(true);
  }
  function filter(patch: Partial<typeof filters>) {setFilters(value => ({...value, ...patch, page: 1})); setActive(null); setReadyKey("");}
  return <Dialog open onOpenChange={open => {if (!open) onClose();}}><DialogContent className="flex h-[88dvh] max-h-[900px] w-[calc(100vw-24px)] max-w-[1280px] flex-col gap-0 overflow-hidden bg-white p-0 transition-none sm:max-w-[1280px]">
    <DialogHeader className="shrink-0 border-b border-slate-200 p-4 pr-12"><DialogTitle>{random ? "Xem nguồn trạm ngẫu nhiên" : "Chọn trạm cho đề"}</DialogTitle><DialogDescription>Trạm {positionIndex + 1} · {position.station_type ? STATION_LABELS[position.station_type] : "Chưa chọn loại"} · {specialtyName}</DialogDescription></DialogHeader>
    <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[42%_58%]">
      <div className={`${mobileDetail ? "hidden lg:flex" : "flex"} min-h-0 flex-col border-slate-200 lg:border-r`}>
        <div className="shrink-0 space-y-3 border-b border-slate-200 bg-slate-50/60 p-4"><label className="relative block"><span className="sr-only">Tìm trạm</span><Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true" /><input className={`${inputClass} pl-9`} placeholder="Tìm theo tên trạm" value={filters.q} onChange={event => filter({q: event.target.value})} /></label><div className="grid grid-cols-2 gap-2">{!random && <label><span className="sr-only">Lọc kho</span><select aria-label="Lọc kho" className={inputClass} value={filters.bank_id} onChange={event => filter({bank_id: event.target.value})}><option value="">Tất cả kho</option>{compatibleBanks.map(bank => <option key={bank._id} value={bank._id}>{bank.title}</option>)}</select></label>}<label className={random ? "col-span-2" : ""}><span className="sr-only">Lọc trạng thái</span><select aria-label="Lọc trạng thái" className={inputClass} value={filters.status} onChange={event => filter({status: event.target.value})}><option value="">Tất cả trạng thái</option><option value="ACTIVE">Đang hoạt động</option><option value="INACTIVE">Tạm dừng</option></select></label></div>{random && <p className="text-xs leading-5 text-slate-600">{position.bank_ids.map(id => banks.find(bank => bank._id === id)?.title || "Kho không còn tồn tại").join(" · ")}</p>}</div>
        <div className="min-h-0 flex-1 overflow-y-auto p-3" aria-label="Nguồn trạm">
          {!settled ? <p role="status" className="flex items-center gap-2 p-3 text-sm text-slate-500"><Loader2 className="size-4 animate-spin" aria-hidden="true" />Đang tải nguồn trạm…</p> : result?.error ? <div className="space-y-3 p-3"><p role="alert" className="text-sm text-amber-800">Chưa tải được danh sách trạm.</p><Button variant="outline" onClick={() => setRetry(value => value + 1)}>Tải lại nguồn</Button></div> : <><p className="px-2 pb-2 text-xs text-slate-500">{data?.total || 0} trạm {random ? "phù hợp trong nguồn" : "tìm thấy"}</p>{data?.items.length === 0 && <p className="p-3 text-sm text-slate-500">Không có trạm phù hợp bộ lọc.</p>}<ul className="space-y-2">{data?.items.map(item => <li key={stationKey(item)}><div role="button" tabIndex={0} aria-label={`Xem trạm ${item.title}`} aria-pressed={active ? stationKey(active) === stationKey(item) : false} className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-blue-600 ${active && stationKey(active) === stationKey(item) ? "border-blue-300 bg-blue-50/70" : "border-slate-200 hover:bg-slate-50"}`} onClick={() => inspect(item)} onKeyDown={event => {if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {event.preventDefault(); inspect(item);}}}><StationImage key={item.preview_asset_id || item.station_id} item={item} /><div className="min-w-0 flex-1 space-y-1.5"><h4 className="break-words text-sm font-semibold leading-5 text-slate-900">{item.title}</h4><p className="line-clamp-2 text-xs leading-5 text-slate-600">{item.preview_text || "Chưa có mô tả nội dung"}</p><p className="text-xs text-slate-500">{durationText(item.time_limit)} · {item.max_score ?? "—"} điểm · {taskSummary(item)}</p>{reason(item) ? <p className="text-xs leading-5 text-amber-800">{reason(item)}</p> : position.station_id === item.station_id && position.station_type === item.station_type ? <p className="inline-flex items-center gap-1 text-xs text-blue-700"><Check className="size-3" aria-hidden="true" />Đang gắn vào vị trí này</p> : null}</div></div></li>)}</ul></>}
        </div>
        {data && data.total > data.page_size && <nav aria-label="Phân trang nguồn trạm" className="flex shrink-0 items-center justify-between border-t border-slate-200 p-3 text-xs text-slate-500"><span>Trang {filters.page} / {Math.ceil(data.total / data.page_size)}</span><div className="flex gap-2"><Button size="sm" variant="outline" disabled={filters.page <= 1} onClick={() => {setFilters(value => ({...value, page: value.page - 1})); setActive(null); setReadyKey("");}}>Trang trước</Button><Button size="sm" variant="outline" disabled={filters.page * data.page_size >= data.total} onClick={() => {setFilters(value => ({...value, page: value.page + 1})); setActive(null); setReadyKey("");}}>Trang sau</Button></div></nav>}
      </div>
      <div className={`${mobileDetail ? "flex" : "hidden lg:flex"} min-h-0 flex-col`}>
        {active ? <><div className="shrink-0 space-y-2 border-b border-slate-200 p-4"><Button size="sm" variant="ghost" className="-ml-2 lg:hidden" onClick={() => setMobileDetail(false)}><ArrowLeft className="size-4" aria-hidden="true" />Quay lại danh sách</Button><h3 className="text-base font-semibold text-slate-900">{active.title}</h3><p className="text-xs leading-5 text-slate-500">{active.bank_title} · {durationText(active.time_limit)} · {active.max_score ?? "—"} điểm</p>{reason(active) && <p className="flex items-start gap-2 text-xs leading-5 text-amber-800"><AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />{reason(active)}</p>}</div><div className="min-h-0 flex-1 overflow-y-auto p-4"><ContentPreview key={stationKey(active)} item={active} onReady={notifyReady} onPreview3D={onPreview3D} /></div></> : <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center text-slate-400"><FileText className="size-10" aria-hidden="true" /><p className="text-sm">Chọn một trạm để đọc nội dung trước khi gắn vào đề.</p></div>}
        <div className="flex shrink-0 justify-end gap-2 border-t border-slate-200 bg-slate-50/50 p-3"><Button variant="outline" onClick={onClose}>Đóng</Button>{!random && <Button className="bg-[#0A3268] text-white hover:bg-blue-800" disabled={chooseDisabled} onClick={() => {if (active && !chooseDisabled) onSelect(active);}}>{active && position.station_id === active.station_id ? "Giữ trạm này" : "Chọn trạm này"}</Button>}</div>
      </div>
    </div>
  </DialogContent></Dialog>;
}

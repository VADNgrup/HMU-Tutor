"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { fetchOsceEntry, OsceError, startOsceSession } from "../services/osce.api";
import type { OsceEntry } from "../types/osce.types";

const reasons: Record<string, string> = {
  SPECIALTY_NOT_ASSIGNED: "Tài khoản chưa được gán chuyên ngành. Vui lòng liên hệ quản trị viên.",
  SPECIALTY_NOT_FOUND: "Chuyên ngành tài khoản chưa có trong danh mục. Vui lòng liên hệ quản trị viên.",
  NO_EXAM_AVAILABLE: "Chưa có đề đủ nguồn cho chuyên ngành của bạn. Vui lòng thử lại sau.",
  SESSION_PREPARING: "Đang chuẩn bị các trạm cho lượt luyện tập. Trang sẽ tự cập nhật khi sẵn sàng.",
  SESSION_FINALIZING: "Lượt trước đang được chấm. Bạn có thể mở lại để xem tiến độ.",
};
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
  return <main className="mx-auto max-w-2xl space-y-5 p-5 sm:py-12">
    <section className="space-y-5 border border-slate-200 bg-white p-6 shadow-sm">
      <h1 className="text-2xl font-bold text-slate-900">Ôn luyện OSCE</h1>
      <p className="text-sm text-slate-600">Hệ thống chọn một đề phù hợp chuyên ngành tài khoản. Đề có thể phối hợp phỏng vấn, lý thuyết, video và trạm trực quan 2D/3D.</p>
      {entry?.specialty && <p className="border bg-slate-50 p-3 text-sm">Chuyên ngành: <strong>{entry.specialty.name}</strong> · {entry.specialty.major_specialty}</p>}
      {!loaded && <p role="status">Đang kiểm tra lượt luyện tập…</p>}
      {error && <p role="alert" className="border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {entry?.reason && <p role="status" className="border bg-amber-50 p-3 text-sm">{reasons[entry.reason] || "Chưa thể bắt đầu lượt mới."}</p>}
      <Button className="w-full" onClick={() => void start()} disabled={starting || !entry || Boolean(error) || current?.initialization_state === "PREPARING" || (!current && !entry.can_start)}>
        {starting ? "Đang chuẩn bị…" : current?.status === "FINALIZING" ? "Xem tiến độ chấm" : current ? "Tiếp tục ôn luyện" : "Bắt đầu ôn luyện"}
      </Button>
      <Button variant="outline" disabled={starting} onClick={() => {setLoaded(false); setRefresh(value => value + 1);}}>Kiểm tra lại trạng thái</Button>
    </section>
  </main>;
}

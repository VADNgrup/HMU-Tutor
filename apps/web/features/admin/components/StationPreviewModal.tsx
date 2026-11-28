"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  X,
  RotateCcw,
  ShieldCheck,
  ExternalLink,
  Activity,
  CheckCircle2,
  Clock,
  Trash2,
  PanelRightClose,
  PanelRightOpen,
  Gauge,
  Layers,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  StationPreviewResponse,
  StationPreviewSocket,
  StationPreviewTool,
  fetchStationPreviewUrl,
} from "../services/osce-station-admin.api";

interface StationPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  previewUrl: string | null;
  stationTitle?: string;
  stationCode?: string;
  stationId?: string;
  previewData?: StationPreviewResponse | null;
}

interface SocketLiveState {
  dwellTime: number;
  isActive: boolean;
  hasInteracted: boolean;
  lastActiveMs: number;
}

interface InspectorLogItem {
  id: string;
  time: string;
  text: string;
  level: "info" | "success" | "active";
}

export function StationPreviewModal({
  isOpen,
  onClose,
  previewUrl: initialPreviewUrl,
  stationTitle: initialStationTitle = "Mô phỏng Trạm thi 3D",
  stationCode: initialStationCode,
  stationId,
  previewData: initialPreviewData,
}: StationPreviewModalProps) {
  const [iframeKey, setIframeKey] = useState(0);
  const [isSimReady, setIsSimReady] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [detailData, setDetailData] = useState<StationPreviewResponse | null>(
    initialPreviewData || null
  );
  const [socketStates, setSocketStates] = useState<Record<string, SocketLiveState>>({});
  const [telemetryMetrics, setTelemetryMetrics] = useState<Record<string, any>>({});
  const [eventLogs, setEventLogs] = useState<InspectorLogItem[]>([]);
  const [currentSocketId, setCurrentSocketId] = useState<string | null>(null);

  const iframeRef = useRef<HTMLIFrameElement>(null);
  const lastActiveTimestampRef = useRef<Record<string, number>>({});
  const lastLoggedDwellRef = useRef<Record<string, number>>({});

  const activeUrl = detailData?.preview_url || initialPreviewUrl;
  const activeTitle = detailData?.title || initialStationTitle;
  const activeCode = detailData?.station_code || initialStationCode;
  const activeSpecialty = detailData?.specialty;
  const activeTimeLimit = detailData?.time_limit || 300;
  const activeSockets: StationPreviewSocket[] = detailData?.sockets || [];
  const activeTools: StationPreviewTool[] = detailData?.tools || [];

  useEffect(() => {
    if (initialPreviewData) {
      setDetailData(initialPreviewData);
    } else if (stationId && isOpen) {
      fetchStationPreviewUrl(stationId)
        .then((res) => setDetailData(res))
        .catch(() => {});
    }
  }, [stationId, isOpen, initialPreviewData]);

  useEffect(() => {
    if (!isOpen) {
      setIsSimReady(false);
      setSocketStates({});
      setTelemetryMetrics({});
      setEventLogs([]);
      setCurrentSocketId(null);
      lastActiveTimestampRef.current = {};
      lastLoggedDwellRef.current = {};
    }
  }, [isOpen]);

  const addLog = useCallback((text: string, level: "info" | "success" | "active" = "info") => {
    const now = new Date();
    const timeStr = now.toTimeString().split(" ")[0];
    const newItem: InspectorLogItem = {
      id: `${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      time: timeStr,
      text,
      level,
    };
    setEventLogs((prev) => [newItem, ...prev.slice(0, 49)]);
  }, []);

  const handleReload = () => {
    setIsSimReady(false);
    setSocketStates({});
    setTelemetryMetrics({});
    setCurrentSocketId(null);
    lastActiveTimestampRef.current = {};
    lastLoggedDwellRef.current = {};
    setIframeKey((prev) => prev + 1);
    addLog("Đã tải lại trạm thi", "info");
  };

  const handleClearLogs = () => {
    setEventLogs([]);
  };

  const handleMessage = useCallback(
    (event: MessageEvent) => {
      const data = event.data;
      if (!data || typeof data !== "object" || !data.type) return;

      if (data.type === "SIMULATION_READY") {
        setIsSimReady(true);
        addLog("Mô hình 3D đã sẵn sàng", "success");
        if (iframeRef.current?.contentWindow) {
          iframeRef.current.contentWindow.postMessage(
            {
              type: "SIMULATION_INIT",
              payload: {
                session_id: "PREVIEW_MODE",
                station_id: stationId || detailData?.station_id || "preview",
                station_code: activeCode || "",
                time_limit_seconds: activeTimeLimit,
                mode: "preview",
              },
            },
            "*"
          );
        }
      } else if (data.type === "SIMULATION_TELEMETRY") {
        const payload = data.payload || {};
        const nowMs = Date.now();

        const newMetrics: Record<string, any> = {};
        if (payload.frequency_bpm !== undefined) newMetrics.frequency_bpm = payload.frequency_bpm;
        if (payload.cpr_rate !== undefined) newMetrics.cpr_rate = payload.cpr_rate;
        if (payload.depth_cm !== undefined) newMetrics.depth_cm = payload.depth_cm;
        if (payload.angle_deg !== undefined) newMetrics.angle_deg = payload.angle_deg;
        if (payload.distance_m !== undefined) newMetrics.distance_m = payload.distance_m;
        if (payload.cpr_count !== undefined) newMetrics.cpr_count = payload.cpr_count;
        if (payload.score !== undefined) newMetrics.score = payload.score;

        let detectedSocketId: string | null = null;

        if (Array.isArray(payload.details)) {
          setSocketStates((prev) => {
            const next = { ...prev };
            payload.details.forEach((item: any) => {
              const sId = item.socket_id;
              if (!sId) return;
              const prevDwell = next[sId]?.dwellTime || 0;
              const nextDwell = typeof item.dwell_time === "number" ? item.dwell_time : prevDwell;
              const isMoving = nextDwell > prevDwell || item.is_active;

              if (isMoving) {
                detectedSocketId = sId;
                lastActiveTimestampRef.current[sId] = nowMs;
              }

              next[sId] = {
                dwellTime: nextDwell,
                isActive: nowMs - (lastActiveTimestampRef.current[sId] || 0) < 1500,
                hasInteracted: true,
                lastActiveMs: lastActiveTimestampRef.current[sId] || nowMs,
              };

              const lastLogged = lastLoggedDwellRef.current[sId] || 0;
              if (nextDwell - lastLogged >= 2.0) {
                lastLoggedDwellRef.current[sId] = nextDwell;
                const socketLabel = activeSockets.find((s) => s.socket_id === sId)?.name || sId;
                addLog(`Tiếp xúc ${socketLabel}: ${nextDwell.toFixed(1)}s`, "active");
              }
            });
            return next;
          });
        }

        if (payload.socket_dwell_times && typeof payload.socket_dwell_times === "object") {
          setSocketStates((prev) => {
            const next = { ...prev };
            Object.entries(payload.socket_dwell_times).forEach(([sId, val]) => {
              const dwell = typeof val === "number" ? val : 0;
              const prevDwell = next[sId]?.dwellTime || 0;
              if (dwell > prevDwell) {
                detectedSocketId = sId;
                lastActiveTimestampRef.current[sId] = nowMs;
              }
              next[sId] = {
                dwellTime: dwell,
                isActive: nowMs - (lastActiveTimestampRef.current[sId] || 0) < 1500,
                hasInteracted: dwell > 0 || !!next[sId]?.hasInteracted,
                lastActiveMs: lastActiveTimestampRef.current[sId] || nowMs,
              };

              const lastLogged = lastLoggedDwellRef.current[sId] || 0;
              if (dwell - lastLogged >= 2.0) {
                lastLoggedDwellRef.current[sId] = dwell;
                const socketLabel = activeSockets.find((s) => s.socket_id === sId)?.name || sId;
                addLog(`Tiếp xúc ${socketLabel}: ${dwell.toFixed(1)}s`, "active");
              }
            });
            return next;
          });
        }

        if (Array.isArray(payload.events) && payload.events.length > 0) {
          const latestEvent = payload.events[payload.events.length - 1];
          if (latestEvent.socket_id) {
            detectedSocketId = latestEvent.socket_id;
            lastActiveTimestampRef.current[latestEvent.socket_id] = nowMs;
          }
          if (latestEvent.frequency_bpm !== undefined) newMetrics.frequency_bpm = latestEvent.frequency_bpm;
          if (latestEvent.depth_cm !== undefined) newMetrics.depth_cm = latestEvent.depth_cm;
          if (latestEvent.distance_m !== undefined) newMetrics.distance_m = latestEvent.distance_m;
          if (latestEvent.angle_deg !== undefined) newMetrics.angle_deg = latestEvent.angle_deg;
        }

        if (Object.keys(newMetrics).length > 0) {
          setTelemetryMetrics((prev) => ({ ...prev, ...newMetrics }));
          if (newMetrics.depth_cm !== undefined && newMetrics.frequency_bpm !== undefined) {
            const lastLog = eventLogs[0]?.text;
            const logMsg = `Ép tim: ${Number(newMetrics.depth_cm).toFixed(1)}cm | ${Math.round(newMetrics.frequency_bpm)} BPM`;
            if (lastLog !== logMsg) {
              addLog(logMsg, "active");
            }
          }
        }

        if (detectedSocketId) {
          setCurrentSocketId(detectedSocketId);
        }
      } else if (data.type === "SIMULATION_EXIT") {
        addLog("Đã kết thúc phiên xem trước", "info");
        onClose();
      }
    },
    [stationId, detailData, activeCode, activeTimeLimit, activeSockets, addLog, eventLogs, onClose]
  );

  useEffect(() => {
    window.addEventListener("message", handleMessage);
    return () => {
      window.removeEventListener("message", handleMessage);
    };
  }, [handleMessage]);

  useEffect(() => {
    const timer = setInterval(() => {
      const now = Date.now();
      setSocketStates((prev) => {
        let changed = false;
        const next = { ...prev };
        Object.keys(next).forEach((k) => {
          if (next[k].isActive && now - (lastActiveTimestampRef.current[k] || 0) >= 1500) {
            next[k] = { ...next[k], isActive: false };
            changed = true;
          }
        });
        return changed ? next : prev;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  if (!activeUrl) return null;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton={false}
        style={{ width: "96vw", maxWidth: "1600px", height: "92vh" }}
        className="max-w-[1600px] sm:max-w-none w-[96vw] h-[92vh] p-0 flex flex-col overflow-hidden rounded-2xl border-slate-200 bg-white shadow-2xl"
      >
        <DialogHeader className="px-6 py-3.5 border-b border-slate-200 bg-slate-50/90 flex flex-row items-center justify-between space-y-0 shrink-0">
          <div className="flex items-center gap-3 min-w-0 mr-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-600 shadow-xs">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <DialogTitle className="text-base font-bold text-slate-900 flex flex-wrap items-center gap-2">
                <span className="truncate">{activeTitle}</span>
                {activeCode && (
                  <Badge variant="outline" className="font-mono text-xs text-blue-700 bg-blue-50 border-blue-200 shrink-0">
                    {activeCode}
                  </Badge>
                )}
                {activeSpecialty && (
                  <Badge variant="secondary" className="text-xs text-slate-700 bg-slate-100 shrink-0">
                    {activeSpecialty}
                  </Badge>
                )}
              </DialogTitle>
              <p className="text-xs text-slate-500 mt-0.5">
                Chế độ xem trước và kiểm tra thao tác trạm thi.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs shadow-xs">
              <span
                className={`h-2 w-2 rounded-full ${
                  isSimReady ? "bg-emerald-500 animate-pulse" : "bg-amber-400"
                }`}
              />
              <span className="text-slate-600 font-medium">
                {isSimReady ? "Mô hình sẵn sàng" : "Đang tải mô hình..."}
              </span>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={handleReload}
              className="gap-1.5 h-9 text-slate-600 hover:text-slate-900 bg-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Tải lại</span>
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsSidebarOpen((prev) => !prev)}
              className="gap-1.5 h-9 text-slate-600 hover:text-slate-900 bg-white"
            >
              {isSidebarOpen ? (
                <>
                  <PanelRightClose className="h-4 w-4" />
                  <span className="hidden md:inline">Thu gọn bảng kiểm</span>
                </>
              ) : (
                <>
                  <PanelRightOpen className="h-4 w-4" />
                  <span className="hidden md:inline">Mở bảng kiểm</span>
                </>
              )}
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={() => window.open(activeUrl, "_blank")}
              className="gap-1.5 h-9 text-slate-600 hover:text-slate-900 bg-white"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Mở tab mới</span>
            </Button>

            <Button
              variant="ghost"
              size="sm"
              onClick={onClose}
              className="h-9 w-9 p-0 text-slate-500 hover:bg-slate-200/60"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </DialogHeader>

        <div className="relative flex-1 w-full h-full flex overflow-hidden bg-slate-950">
          <div className="relative flex-1 h-full min-w-0 overflow-hidden bg-slate-950">
            <iframe
              ref={iframeRef}
              key={iframeKey}
              src={activeUrl}
              className="w-full h-full border-0 block"
              sandbox="allow-scripts allow-same-origin allow-forms"
              allow="autoplay"
              title={activeTitle}
            />

            <div className="absolute bottom-4 left-4 z-10 hidden sm:flex items-center gap-2 pointer-events-none">
              <div className="px-3 py-1.5 rounded-xl bg-slate-900/70 backdrop-blur-md border border-slate-800 text-slate-300 text-[11px]">
                Chuột trái: Xoay mô hình • Cuộn chuột: Phóng to/Thu nhỏ • Click dụng cụ để thao tác
              </div>
            </div>
          </div>

          {isSidebarOpen && (
            <div className="w-[380px] lg:w-[420px] shrink-0 border-l border-slate-200 bg-white flex flex-col h-full overflow-hidden shadow-lg animate-in slide-in-from-right-6 duration-200">
              <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-blue-600" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                    Kiểm tra tương tác
                  </h3>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                      <Layers className="h-3.5 w-3.5 text-blue-500" />
                      <span>Mốc giải phẫu & Điểm thao tác</span>
                    </span>
                    <Badge variant="secondary" className="text-[10px] font-semibold text-slate-600">
                      {activeSockets.length} vị trí
                    </Badge>
                  </div>

                  {activeSockets.length === 0 ? (
                    <div className="text-center py-4 text-xs text-slate-400">
                      Chưa định nghĩa mốc giải phẫu trong trạm này
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {activeSockets.map((sock) => {
                        const st = socketStates[sock.socket_id];
                        const isActive = st?.isActive || currentSocketId === sock.socket_id;
                        const hasInteracted = st?.hasInteracted;
                        const dwell = st?.dwellTime || 0;
                        const reqDwell = sock.required_duration_seconds;

                        return (
                          <div
                            key={sock.socket_id}
                            className={`p-2.5 rounded-lg border transition-all ${
                              isActive
                                ? "bg-emerald-50/90 border-emerald-300 ring-2 ring-emerald-200/50"
                                : hasInteracted
                                ? "bg-blue-50/40 border-blue-200"
                                : "bg-white border-slate-200/80"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className={`h-2 w-2 rounded-full shrink-0 ${
                                      isActive
                                        ? "bg-emerald-500 animate-ping"
                                        : hasInteracted
                                        ? "bg-blue-500"
                                        : "bg-slate-300"
                                    }`}
                                  />
                                  <h4 className="text-xs font-semibold text-slate-900 truncate">
                                    {sock.name || sock.label || sock.socket_id}
                                  </h4>
                                </div>
                                <div className="mt-1 flex items-center gap-2">
                                  <span className="text-[10px] font-mono text-slate-400 truncate">
                                    {sock.socket_id}
                                  </span>
                                  {sock.tolerance_radius_m && (
                                    <span className="text-[10px] text-slate-400">
                                      r={(sock.tolerance_radius_m * 100).toFixed(0)}cm
                                    </span>
                                  )}
                                </div>
                              </div>

                              <div className="shrink-0 text-right">
                                {isActive ? (
                                  <Badge className="bg-emerald-600 hover:bg-emerald-600 text-white text-[10px] px-1.5 py-0">
                                    Đang chạm
                                  </Badge>
                                ) : hasInteracted ? (
                                  <Badge variant="outline" className="border-blue-200 text-blue-700 bg-blue-50 text-[10px] px-1.5 py-0">
                                    Đã nhận
                                  </Badge>
                                ) : (
                                  <span className="text-[11px] text-slate-400">Chờ</span>
                                )}
                              </div>
                            </div>

                            {dwell > 0 && (
                              <div className="mt-2 pt-2 border-t border-slate-200/60 flex items-center justify-between text-[11px]">
                                <span className="text-slate-500 flex items-center gap-1">
                                  <Clock className="h-3 w-3" />
                                  <span>Thời gian giữ:</span>
                                </span>
                                <span className="font-semibold font-mono text-slate-800">
                                  {dwell.toFixed(1)}s {reqDwell ? `/ ${reqDwell}s` : ""}
                                </span>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                      <Gauge className="h-3.5 w-3.5 text-indigo-500" />
                      <span>Thông số thao tác</span>
                    </span>
                    <Badge variant="outline" className="text-[10px] bg-white text-slate-600">
                      Thời gian thực
                    </Badge>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {telemetryMetrics.frequency_bpm !== undefined && (
                      <div className="p-2.5 rounded-lg bg-white border border-slate-200/80">
                        <span className="text-[10px] uppercase font-semibold text-slate-400 block">
                          Tần số (BPM)
                        </span>
                        <span className="text-lg font-bold font-mono text-indigo-600">
                          {Math.round(telemetryMetrics.frequency_bpm)}
                        </span>
                      </div>
                    )}

                    {telemetryMetrics.depth_cm !== undefined && (
                      <div className="p-2.5 rounded-lg bg-white border border-slate-200/80">
                        <span className="text-[10px] uppercase font-semibold text-slate-400 block">
                          Độ sâu lún (cm)
                        </span>
                        <span className="text-lg font-bold font-mono text-indigo-600">
                          {Number(telemetryMetrics.depth_cm).toFixed(1)}
                        </span>
                      </div>
                    )}

                    {telemetryMetrics.cpr_count !== undefined && (
                      <div className="p-2.5 rounded-lg bg-white border border-slate-200/80">
                        <span className="text-[10px] uppercase font-semibold text-slate-400 block">
                          Số lần ép
                        </span>
                        <span className="text-lg font-bold font-mono text-indigo-600">
                          {telemetryMetrics.cpr_count}
                        </span>
                      </div>
                    )}

                    {telemetryMetrics.angle_deg !== undefined && (
                      <div className="p-2.5 rounded-lg bg-white border border-slate-200/80">
                        <span className="text-[10px] uppercase font-semibold text-slate-400 block">
                          Góc đâm kim
                        </span>
                        <span className="text-lg font-bold font-mono text-indigo-600">
                          {Number(telemetryMetrics.angle_deg).toFixed(1)}°
                        </span>
                      </div>
                    )}

                    {telemetryMetrics.distance_m !== undefined && (
                      <div className="p-2.5 rounded-lg bg-white border border-slate-200/80">
                        <span className="text-[10px] uppercase font-semibold text-slate-400 block">
                          Khoảng cách (cm)
                        </span>
                        <span className="text-lg font-bold font-mono text-indigo-600">
                          {(Number(telemetryMetrics.distance_m) * 100).toFixed(1)}
                        </span>
                      </div>
                    )}

                    {activeTools.length > 0 && (
                      <div className="p-2.5 rounded-lg bg-white border border-slate-200/80 col-span-2">
                        <span className="text-[10px] uppercase font-semibold text-slate-400 block mb-1">
                          Dụng cụ hỗ trợ ({activeTools.length})
                        </span>
                        <div className="flex flex-wrap gap-1">
                          {activeTools.map((t) => (
                            <Badge key={t.tool_id} variant="secondary" className="text-[10px] bg-slate-100 text-slate-700">
                              {t.name || t.tool_id}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {Object.keys(telemetryMetrics).length === 0 && activeTools.length === 0 && (
                    <div className="text-center py-3 text-xs text-slate-400">
                      Đang lắng nghe tín hiệu từ mô hình 3D...
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-slate-500" />
                      <span>Nhật ký thao tác</span>
                    </span>
                    {eventLogs.length > 0 && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={handleClearLogs}
                        className="h-6 px-1.5 text-[11px] text-slate-500 hover:text-red-600 gap-1"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>Xóa log</span>
                      </Button>
                    )}
                  </div>

                  <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1 text-xs">
                    {eventLogs.length === 0 ? (
                      <div className="text-center py-4 text-xs text-slate-400">
                        Chưa có thao tác nào. Hãy rê chuột hoặc ấn vào mô hình bên trái để kiểm tra.
                      </div>
                    ) : (
                      eventLogs.map((log) => (
                        <div
                          key={log.id}
                          className="p-1.5 rounded bg-white border border-slate-100 flex items-start gap-2 text-[11px]"
                        >
                          <span className="font-mono text-slate-400 shrink-0">{log.time}</span>
                          <span
                            className={`flex-1 font-medium ${
                              log.level === "active"
                                ? "text-emerald-700"
                                : log.level === "success"
                                ? "text-blue-700"
                                : "text-slate-700"
                            }`}
                          >
                            {log.text}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

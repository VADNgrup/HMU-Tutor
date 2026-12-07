"use client";

import React, {
  forwardRef,
  useImperativeHandle,
  useRef,
  useState,
  useEffect,
  useCallback,
} from "react";
import { AlertCircle, RotateCcw, ShieldCheck, Box } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SimBridgeMessage, SimBridgeTelemetryPayload } from "../types/simulation.types";

export interface SandboxedSimulationHostHandle {
  requestFinalTelemetry: () => Promise<SimBridgeTelemetryPayload | null>;
  reload: () => void;
  dispose: () => void;
}

interface SandboxedSimulationHostProps {
  bundleUrl?: string | null;
  stationCode?: string;
  sessionId: string;
  stationId: string;
  timeLimitSeconds: number;
  prefetchBundleUrl?: string | null;
  onTelemetryUpdate?: (payload: SimBridgeTelemetryPayload) => void;
  onSimulationReady?: () => void;
  onExitRequest?: () => void;
}

export const SandboxedSimulationHost = forwardRef<
  SandboxedSimulationHostHandle,
  SandboxedSimulationHostProps
>(({
  bundleUrl,
  stationCode,
  sessionId,
  stationId,
  timeLimitSeconds,
  prefetchBundleUrl,
  onTelemetryUpdate,
  onSimulationReady,
  onExitRequest,
}, ref) => {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [iframeKey, setIframeKey] = useState(0);
  const [hasError, setHasError] = useState(false);
  const lastTelemetryRef = useRef<SimBridgeTelemetryPayload | null>(null);
  const readyNotifiedRef = useRef(false);
  const loadFallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingFinalPromiseRef = useRef<{
    resolve: (val: SimBridgeTelemetryPayload | null) => void;
    timer: ReturnType<typeof setTimeout>;
  } | null>(null);

  const clearFallbackTimer = useCallback(() => {
    if (loadFallbackTimerRef.current) {
      clearTimeout(loadFallbackTimerRef.current);
      loadFallbackTimerRef.current = null;
    }
  }, []);

  const clearFinalRequest = useCallback(() => {
    const pending = pendingFinalPromiseRef.current;
    if (pending) {
      clearTimeout(pending.timer);
      pendingFinalPromiseRef.current = null;
      pending.resolve(lastTelemetryRef.current);
    }
  }, []);

  const notifySimulationReady = useCallback(() => {
    clearFallbackTimer();
    if (readyNotifiedRef.current) return;
    readyNotifiedRef.current = true;
    if (iframeRef.current?.contentWindow) {
      iframeRef.current.contentWindow.postMessage(
        {
          type: "SIMULATION_INIT",
          payload: {
            session_id: sessionId,
            station_id: stationId,
            station_code: stationCode,
            time_limit_seconds: timeLimitSeconds,
          },
        },
        "*"
      );
    }
    if (onSimulationReady) {
      onSimulationReady();
    }
  }, [clearFallbackTimer, sessionId, stationId, stationCode, timeLimitSeconds, onSimulationReady]);

  const handleDispose = useCallback(() => {
    clearFallbackTimer();
    clearFinalRequest();
    if (iframeRef.current) {
      try {
        iframeRef.current.contentWindow?.postMessage({ type: "SIMULATION_DISPOSE" }, "*");
        iframeRef.current.src = "about:blank";
      } catch {}
    }
  }, [clearFallbackTimer, clearFinalRequest]);

  const handleReload = () => {
    handleDispose();
    readyNotifiedRef.current = false;
    setHasError(false);
    setIframeKey((prev) => prev + 1);
  };

  useEffect(() => {
    readyNotifiedRef.current = false;
    clearFallbackTimer();
  }, [bundleUrl, stationId, clearFallbackTimer]);

  useImperativeHandle(ref, () => ({
    requestFinalTelemetry: () => {
      return new Promise<SimBridgeTelemetryPayload | null>((resolve) => {
        clearFinalRequest();
        if (!iframeRef.current?.contentWindow) {
          resolve(lastTelemetryRef.current);
          return;
        }

        const timer = setTimeout(() => {
          pendingFinalPromiseRef.current = null;
          resolve(lastTelemetryRef.current);
        }, 1500);

        pendingFinalPromiseRef.current = { resolve, timer };

        iframeRef.current.contentWindow.postMessage(
          {
            type: "REQUEST_FINAL_TELEMETRY",
            payload: { timestamp_ms: Date.now() },
          },
          "*"
        );
      });
    },
    reload: handleReload,
    dispose: handleDispose,
  }));

  const handleMessage = useCallback(
    (event: MessageEvent<SimBridgeMessage>) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      const data = event.data;
      if (!data || typeof data !== "object" || !data.type) return;

      if (data.type === "SIMULATION_READY") {
        notifySimulationReady();
      } else if (data.type === "SIMULATION_TELEMETRY") {
        const payload = data.payload as SimBridgeTelemetryPayload;
        if (payload) {
          lastTelemetryRef.current = payload;
          if (onTelemetryUpdate) {
            onTelemetryUpdate(payload);
          }
        }
      } else if (data.type === "SIMULATION_FINAL_TELEMETRY") {
        const payload = data.payload as SimBridgeTelemetryPayload;
        if (payload) {
          lastTelemetryRef.current = payload;
        }
        if (pendingFinalPromiseRef.current) {
          clearTimeout(pendingFinalPromiseRef.current.timer);
          pendingFinalPromiseRef.current.resolve(lastTelemetryRef.current);
          pendingFinalPromiseRef.current = null;
        }
      } else if (data.type === "SIMULATION_EXIT") {
        if (onExitRequest) {
          onExitRequest();
        }
      }
    },
    [notifySimulationReady, onTelemetryUpdate, onExitRequest]
  );

  const handleIframeLoad = useCallback(() => {
    if (readyNotifiedRef.current) return;
    clearFallbackTimer();
    loadFallbackTimerRef.current = setTimeout(() => {
      notifySimulationReady();
    }, 2000);
  }, [clearFallbackTimer, notifySimulationReady]);

  useEffect(() => {
    window.addEventListener("message", handleMessage);
    return () => {
      window.removeEventListener("message", handleMessage);
    };
  }, [handleMessage]);

  useEffect(() => {
    const frame = iframeRef.current;
    return () => {
      clearFallbackTimer();
      clearFinalRequest();
      // Do not blank a live iframe during React StrictMode's effect replay.
      queueMicrotask(() => {
        if (frame && !frame.isConnected) frame.contentWindow?.postMessage({ type: "SIMULATION_DISPOSE" }, "*");
      });
    };
  }, [clearFallbackTimer, clearFinalRequest]);

  useEffect(() => {
    if (!prefetchBundleUrl) return;
    const link = document.createElement("link");
    link.rel = "prefetch";
    link.href = prefetchBundleUrl;
    link.as = "document";
    document.head.appendChild(link);
    return () => {
      try {
        if (document.head.contains(link)) {
          document.head.removeChild(link);
        }
      } catch {}
    };
  }, [prefetchBundleUrl]);

  if (!bundleUrl) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center bg-slate-950 p-6 text-center text-slate-400">
        <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-900 border border-slate-800 text-amber-500 shadow-md">
          <Box className="h-7 w-7" />
        </div>
        <p className="text-sm font-semibold text-slate-200">Không tìm thấy đường dẫn gói mô phỏng 3D</p>
        <p className="mt-1 text-xs text-slate-500 max-w-sm">
          Trạm thi chưa có gói phần mềm độc lập (bundle_url) trên hệ thống MinIO. Vui lòng liên hệ cán bộ coi thi.
        </p>
      </div>
    );
  }

  if (hasError) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center bg-slate-950 p-6 text-center text-slate-400">
        <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-red-950/50 border border-red-900/60 text-red-500 shadow-md">
          <AlertCircle className="h-7 w-7" />
        </div>
        <p className="text-sm font-semibold text-slate-200">Lỗi nạp khung mô phỏng 3D</p>
        <p className="mt-1 text-xs text-slate-500 max-w-sm">
          Không thể tải tài nguyên từ MinIO hoặc WebGL trên thiết bị gặp sự cố.
        </p>
        <Button
          variant="outline"
          size="sm"
          onClick={handleReload}
          className="mt-4 gap-2 border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800"
        >
          <RotateCcw className="h-4 w-4" />
          <span>Thử tải lại</span>
        </Button>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden bg-slate-950">
      <iframe
        key={iframeKey}
        ref={iframeRef}
        src={bundleUrl}
        className="h-full w-full border-0 select-none"
        sandbox="allow-scripts allow-same-origin allow-forms"
        allow="autoplay"
        onLoad={handleIframeLoad}
        onError={() => setHasError(true)}
      />

      <div className="absolute top-3 right-3 flex items-center gap-2 pointer-events-auto">
        <div className="flex items-center gap-1.5 rounded-lg bg-slate-900/80 px-2.5 py-1 text-[11px] font-mono text-slate-400 backdrop-blur-xs border border-slate-800">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
          <span>Môi trường cô lập</span>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={handleReload}
          className="h-7 w-7 p-0 rounded-lg border-slate-800 bg-slate-900/80 text-slate-400 hover:text-white backdrop-blur-xs"
          title="Tải lại mô phỏng"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
});

SandboxedSimulationHost.displayName = "SandboxedSimulationHost";

"use client";

import React, { useRef, useState } from "react";
import { Activity, RotateCcw, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface AudioCountInteractionProps {
  audioUrl?: string;
  durationSeconds?: number | null;
  countValue: string;
  locked?: boolean;
  onCountChange: (next: string) => void;
  onReady?: () => void;
}

export function AudioCountInteraction({
  audioUrl,
  durationSeconds,
  countValue,
  locked = false,
  onCountChange,
  onReady,
}: AudioCountInteractionProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const listenedRef = useRef(0);
  const lastTimeRef = useRef(0);

  const [playing, setPlaying] = useState(false);
  const [listenedSeconds, setListenedSeconds] = useState(0);
  const [audioCompleted, setAudioCompleted] = useState(false);
  const [tapPulse, setTapPulse] = useState(false);

  const targetDuration = durationSeconds && durationSeconds > 0 ? durationSeconds : 30;
  const numericCount = countValue.trim() === "" ? 0 : Math.max(0, Number(countValue) || 0);
  const estimatedBpm =
    numericCount > 0 && targetDuration > 0
      ? Math.round((numericCount / targetDuration) * 60)
      : 0;

  const handleTapBeat = () => {
    if (locked) return;
    onCountChange(String(numericCount + 1));
    setTapPulse(true);
    setTimeout(() => setTapPulse(false), 140);
  };

  const handleReplay = () => {
    const audio = audioRef.current;
    listenedRef.current = 0;
    lastTimeRef.current = 0;
    setListenedSeconds(0);
    setAudioCompleted(false);
    onCountChange("0");
    if (audio) {
      audio.currentTime = 0;
      void audio.play().catch(() => {});
    }
  };

  const progressPct = Math.min(100, Math.round((listenedSeconds / targetDuration) * 100));

  return (
    <div className="mx-auto max-w-xl space-y-5 py-6">
      <div className="border border-slate-200 bg-[#f4f6f2] p-5 space-y-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center bg-[#0A3268] text-white">
            <Volume2 className="h-5 w-5" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold text-slate-900">Nghe âm thanh lâm sàng</p>
            <p className="text-xs text-slate-600">
              Nghe trọn đoạn âm thanh ({targetDuration} giây) và nhấn đếm mỗi chu kỳ nghe được.
            </p>
          </div>
        </div>

        {audioUrl ? (
          <audio
            ref={audioRef}
            controls
            src={audioUrl}
            onCanPlay={onReady}
            onPlay={(e) => {
              lastTimeRef.current = e.currentTarget.currentTime;
              setPlaying(true);
            }}
            onPause={() => setPlaying(false)}
            onSeeking={(e) => {
              lastTimeRef.current = e.currentTarget.currentTime;
            }}
            onTimeUpdate={(e) => {
              const current = e.currentTarget.currentTime;
              const delta = current - lastTimeRef.current;
              if (delta > 0 && delta <= 1.25) {
                listenedRef.current += delta;
              }
              lastTimeRef.current = current;
              const sec = Math.floor(listenedRef.current);
              if (sec !== listenedSeconds) {
                setListenedSeconds(sec);
              }
            }}
            onEnded={() => {
              setPlaying(false);
              if (listenedRef.current >= targetDuration * 0.75) {
                setAudioCompleted(true);
              }
            }}
            className="w-full"
          />
        ) : (
          <div className="border border-dashed border-slate-300 bg-white p-4 text-center text-xs text-slate-500">
            Chưa có tệp âm thanh được gắn cho trạm này.
          </div>
        )}

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] text-slate-600">
            <span>
              {audioCompleted
                ? "Đã nghe hoàn tất đoạn âm thanh"
                : `Thời lượng đã nghe: ${listenedSeconds} / ${targetDuration} giây`}
            </span>
            <span className="font-semibold text-[#0A3268]">{progressPct}%</span>
          </div>
          <div className="h-1.5 w-full bg-slate-200 overflow-hidden">
            <div
              className="h-full bg-[#0A3268] transition-all"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          disabled={locked}
          onClick={handleTapBeat}
          className={`flex items-center justify-center gap-2 border px-4 py-4 text-sm font-bold transition-all cursor-pointer disabled:opacity-50 ${
            tapPulse
              ? "border-[#0A3268] bg-blue-700 text-white scale-[0.98]"
              : playing
              ? "border-[#0A3268] bg-[#0A3268] text-white hover:bg-blue-900"
              : "border-[#0A3268] bg-white text-[#0A3268] hover:bg-blue-50"
          }`}
        >
          <Activity className="h-5 w-5" />
          <span>Đếm một nhịp (+1)</span>
        </button>

        <div className="flex items-center justify-between border border-slate-200 bg-white px-4 py-3">
          <div>
            <p className="text-[11px] font-semibold uppercase text-slate-400">Số nhịp đã đếm</p>
            <p className="text-2xl font-bold text-slate-900">
              {numericCount}
              {estimatedBpm > 0 && (
                <span className="ml-2 text-xs font-semibold text-[#0A3268]">
                  ≈ {estimatedBpm} nhịp/phút
                </span>
              )}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={locked}
            onClick={handleReplay}
            className="rounded-none gap-1 text-xs cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Phát lại
          </Button>
        </div>
      </div>

      <div className="flex items-center gap-3 border border-slate-200 bg-white px-4 py-3">
        <label className="text-xs font-semibold text-slate-700 shrink-0">
          Hoặc nhập / chỉnh số nhịp trực tiếp:
        </label>
        <Input
          type="number"
          min={0}
          disabled={locked}
          value={countValue}
          onChange={(e) => onCountChange(e.target.value)}
          placeholder="0"
          className="h-9 max-w-[140px] rounded-none text-sm font-bold"
        />
      </div>
    </div>
  );
}

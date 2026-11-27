"use client";

import React, { useState } from "react";
import { Volume2, VolumeX, Clock, Send, AlertCircle, FileText } from "lucide-react";
import { Clinical3DQuestion } from "../types/simulation.types";

interface ClinicalReasoningPanelProps {
  stationTitle: string;
  specialty: string;
  timeRemainingSeconds: number;
  instruction?: string;
  questions: Clinical3DQuestion[];
  isAudioActive: boolean;
  onToggleAudio: () => void;
  onSubmit: (answers: Record<string, string>) => void;
  isSubmitting?: boolean;
}

export const ClinicalReasoningPanel: React.FC<ClinicalReasoningPanelProps> = ({
  stationTitle,
  specialty,
  timeRemainingSeconds,
  instruction,
  questions,
  isAudioActive,
  onToggleAudio,
  onSubmit,
  isSubmitting = false,
}) => {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(Math.max(0, seconds) / 60);
    const secs = Math.max(0, seconds) % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  const handleTextChange = (questionId: string, value: string) => {
    setAnswers((prev) => ({
      ...prev,
      [questionId]: value,
    }));
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setShowConfirmModal(true);
  };

  const handleConfirmSubmit = () => {
    setShowConfirmModal(false);
    onSubmit(answers);
  };

  return (
    <aside className="w-full lg:w-96 flex flex-col h-full bg-slate-900 border-l border-slate-800 text-white select-none">
      <div className="p-4 border-b border-slate-800 space-y-2 bg-slate-950/60">
        <div className="flex items-center justify-between">
          <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-blue-500/10 text-blue-400 border border-blue-500/20 rounded">
            {specialty || "Mô phỏng 3D"}
          </span>
          <div
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-mono font-bold ${
              timeRemainingSeconds <= 60
                ? "bg-red-500/20 text-red-400 border border-red-500/30 animate-pulse"
                : "bg-slate-800 text-slate-200 border border-slate-700"
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>{formatTimer(timeRemainingSeconds)}</span>
          </div>
        </div>
        <h2 className="text-sm font-bold leading-tight text-slate-100">{stationTitle}</h2>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {instruction && (
          <div className="p-3 bg-slate-800/60 border border-slate-700/60 rounded-lg space-y-1 text-xs">
            <div className="flex items-center gap-1.5 text-blue-400 font-semibold">
              <FileText className="w-3.5 h-3.5" />
              <span>Bệnh cảnh lâm sàng</span>
            </div>
            <p className="text-slate-300 leading-relaxed font-normal">{instruction}</p>
          </div>
        )}

        <button
          type="button"
          onClick={onToggleAudio}
          className={`w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-semibold transition-all border ${
            isAudioActive
              ? "bg-emerald-600/20 border-emerald-500/40 text-emerald-300 hover:bg-emerald-600/30 shadow-sm"
              : "bg-slate-800/80 border-slate-700 text-slate-300 hover:bg-slate-700"
          }`}
        >
          {isAudioActive ? (
            <>
              <Volume2 className="w-4 h-4 text-emerald-400 animate-pulse" />
              <span>Đang bật âm thanh mô phỏng (Bấm để tắt)</span>
            </>
          ) : (
            <>
              <VolumeX className="w-4 h-4 text-slate-400" />
              <span>Bật âm thanh mô phỏng (Click để nghe)</span>
            </>
          )}
        </button>

        <form id="reasoning-form" onSubmit={handleFormSubmit} className="space-y-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-800 pb-1">
            Nhận định & Biện luận lâm sàng
          </div>

          {questions && questions.length > 0 ? (
            questions.map((q, idx) => (
              <div key={q.id || idx} className="space-y-1.5">
                <label className="text-xs font-medium text-slate-200 block leading-snug">
                  <span className="text-blue-400 font-bold mr-1">Câu {idx + 1}:</span>
                  {q.question_content}
                  <span className="text-slate-500 text-[10px] ml-1.5">({q.max_score}đ)</span>
                </label>
                <textarea
                  value={answers[q.id] || ""}
                  onChange={(e) => handleTextChange(q.id, e.target.value)}
                  placeholder="Nhập câu trả lời nhận định..."
                  rows={3}
                  className="w-full px-3 py-2 bg-slate-950/80 border border-slate-700/80 rounded-md text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-colors resize-none"
                />
              </div>
            ))
          ) : (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-200 block leading-snug">
                Đánh giá tổng quát & Hướng xử trí:
              </label>
              <textarea
                value={answers["default"] || ""}
                onChange={(e) => handleTextChange("default", e.target.value)}
                placeholder="Nhập nhận định triệu chứng nghe được, chẩn đoán sơ bộ và hướng xử trí..."
                rows={5}
                className="w-full px-3 py-2 bg-slate-950/80 border border-slate-700/80 rounded-md text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-colors resize-none"
              />
            </div>
          )}
        </form>
      </div>

      <div className="p-4 border-t border-slate-800 bg-slate-950/60">
        <button
          type="submit"
          form="reasoning-form"
          disabled={isSubmitting}
          className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-blue-600 hover:bg-blue-500 active:bg-blue-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold uppercase tracking-wider transition-colors shadow-lg shadow-blue-500/20 cursor-pointer"
        >
          <Send className="w-4 h-4" />
          <span>{isSubmitting ? "Đang nộp bài..." : "Hoàn thành & Nộp bài"}</span>
        </button>
      </div>

      {showConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
          <div className="bg-slate-900 border border-slate-700 rounded-xl p-5 max-w-sm w-full space-y-4 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400 shrink-0">
                <AlertCircle className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-100">Xác nhận nộp bài trạm 3D</h4>
                <p className="text-xs text-slate-400 mt-0.5">
                  Sau khi nộp, hệ thống sẽ kết thúc lượt làm bài và chuyển sang phần chấm điểm.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
              >
                Tiếp tục làm
              </button>
              <button
                type="button"
                onClick={handleConfirmSubmit}
                className="px-4 py-1.5 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white transition-colors"
              >
                Đồng ý nộp
              </button>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
};

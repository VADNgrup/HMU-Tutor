"use client";

import { useState, useEffect } from "react";
import {
  GraduationCap,
  ChevronLeft,
  ChevronRight,
  X,
  Loader2,
  CheckCircle2,
  XCircle,
  Layers,
  HelpCircle,
} from "lucide-react";
import {
  InteractiveLecture,
  generateOrFetchLecture,
} from "../services/lecture.api";
import { SlideCanvas } from "./SlideCanvas";
import { InteractiveSceneHost } from "./InteractiveSceneHost";

interface InteractiveLectureModalProps {
  isOpen: boolean;
  onClose: () => void;
  topicCode: string;
  topicName: string;
  weakReason?: string;
}

export function InteractiveLectureModal({
  isOpen,
  onClose,
  topicCode,
  topicName,
  weakReason,
}: InteractiveLectureModalProps) {
  const [lecture, setLecture] = useState<InteractiveLecture | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [sceneIdx, setSceneIdx] = useState(0);
  const [actionIdx, setActionIdx] = useState(0);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);

  const loadLecture = async (force = false) => {
    setLoading(true);
    setError(null);
    try {
      const data = await generateOrFetchLecture({
        topic_code: topicCode,
        topic_name: topicName,
        weak_reason: weakReason,
        force_regenerate: force,
      });
      setLecture(data);
      setSceneIdx(0);
      setActionIdx(0);
      setSelectedOption(null);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Không thể tải bài giảng tương tác.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadLecture(false);
    }
  }, [isOpen, topicCode]);

  if (!isOpen) return null;

  const currentScene = lecture?.scenes[sceneIdx];
  const currentAction = currentScene?.actions[actionIdx];
  const totalScenes = lecture?.scenes.length || 0;
  const totalActions = currentScene?.actions.length || 0;

  const activeElementId = currentAction?.target_element_id;
  const isQuiz = currentAction?.type === "quiz_pause";

  const handleNext = () => {
    if (!lecture || !currentScene) return;
    setSelectedOption(null);
    if (actionIdx + 1 < totalActions) {
      setActionIdx(actionIdx + 1);
    } else if (sceneIdx + 1 < totalScenes) {
      setSceneIdx(sceneIdx + 1);
      setActionIdx(0);
    }
  };

  const handlePrev = () => {
    if (!lecture || !currentScene) return;
    setSelectedOption(null);
    if (actionIdx > 0) {
      setActionIdx(actionIdx - 1);
    } else if (sceneIdx > 0) {
      const prevScene = lecture.scenes[sceneIdx - 1];
      setSceneIdx(sceneIdx - 1);
      setActionIdx(Math.max(0, (prevScene?.actions.length || 1) - 1));
    }
  };

  const isFirst = sceneIdx === 0 && actionIdx === 0;
  const isLast =
    totalScenes > 0 &&
    sceneIdx === totalScenes - 1 &&
    actionIdx >= totalActions - 1;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 cursor-pointer"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white w-full max-w-7xl h-[94vh] flex flex-col shadow-2xl overflow-hidden border border-slate-200 rounded-md cursor-default"
      >
        <div className="bg-[#0A3268] text-white px-5 py-3 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 bg-white/10 border border-white/20 rounded flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-white truncate">
                {lecture?.title || `Bài giảng: ${topicName}`}
              </h2>
              <p className="text-xs text-blue-200 truncate">
                Chuyên đề: {topicName} ({topicCode})
                {lecture?.source_refs?.length
                  ? ` • Nguồn: ${lecture.source_refs[0]}`
                  : ""}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-blue-200 hover:text-white hover:bg-white/10 rounded transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden bg-slate-100/80">
          <div className="hidden lg:flex w-60 bg-white border-r border-slate-200 flex-col shrink-0 overflow-y-auto p-3.5 space-y-3">
            <div className="text-[11px] font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1.5 px-1">
              <Layers className="w-3.5 h-3.5 text-[#0A3268]" />
              <span>Slide bài giảng ({totalScenes})</span>
            </div>
            {lecture?.scenes.map((sc, i) => {
              const active = i === sceneIdx;
              return (
                <button
                  key={sc.scene_id}
                  type="button"
                  onClick={() => {
                    setSceneIdx(i);
                    setActionIdx(0);
                    setSelectedOption(null);
                  }}
                  className={`w-full text-left rounded-md p-1.5 transition-all cursor-pointer border ${
                    active
                      ? "bg-blue-50/70 border-[#0A3268] ring-2 ring-[#0A3268]/20"
                      : "bg-white border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <div className="rounded overflow-hidden border border-slate-200/80 mb-1.5">
                    {sc.scene_type === "interactive" ? (
                      <InteractiveSceneHost scene={sc} isThumbnail />
                    ) : (
                      <SlideCanvas
                        scene={sc}
                        sceneIndex={i}
                        totalScenes={totalScenes}
                        isThumbnail
                      />
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 px-0.5">
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                        active
                          ? "bg-[#0A3268] text-white"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span className="text-[11px] font-medium text-slate-700 truncate">
                      {sc.title}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex-1 min-h-0 flex flex-col p-4 sm:p-6 overflow-y-auto">
            {loading && (
              <div className="flex-1 flex flex-col items-center justify-center gap-3 text-slate-500">
                <Loader2 className="w-9 h-9 animate-spin text-[#0A3268]" />
                <p className="text-sm font-medium">
                  Đang biên soạn slide bài giảng từ học liệu y khoa...
                </p>
              </div>
            )}

            {error && !loading && (
              <div className="flex-1 flex flex-col items-center justify-center gap-3 text-center max-w-md mx-auto">
                <p className="text-sm text-red-600 font-medium">{error}</p>
                <button
                  type="button"
                  onClick={() => loadLecture(false)}
                  className="px-4 py-2 bg-[#0A3268] text-white text-xs font-semibold rounded hover:bg-[#082852] cursor-pointer"
                >
                  Thử lại
                </button>
              </div>
            )}

            {!loading && !error && lecture && currentScene && (
              <div className="w-full max-w-5xl mx-auto flex flex-col gap-3.5 my-auto">
                {currentScene.scene_type === "interactive" ? (
                  <InteractiveSceneHost scene={currentScene} />
                ) : (
                  <SlideCanvas
                    scene={currentScene}
                    sceneIndex={sceneIdx}
                    totalScenes={totalScenes}
                    activeElementId={activeElementId}
                  />
                )}

                {currentAction && (
                  <div className="bg-white border border-slate-200 rounded-md p-4 space-y-3.5 shadow-xs">
                    {currentAction.text && (
                      <div className="text-sm text-slate-800 leading-relaxed font-normal bg-slate-50/90 px-4 py-3 border-l-4 border-[#0A3268] rounded-r">
                        {currentAction.text}
                      </div>
                    )}

                    {isQuiz && currentAction.quiz && (
                      <div className="pt-2 border-t border-slate-200 space-y-3">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-[#0A3268] uppercase tracking-wide">
                          <HelpCircle className="w-4 h-4 text-[#0A3268]" />
                          <span>Câu hỏi kiểm tra nhanh</span>
                        </div>
                        <p className="text-sm font-semibold text-slate-900">
                          {currentAction.quiz.question}
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {currentAction.quiz.options.map((opt) => {
                            const picked = selectedOption === opt.key;
                            const isCorrect =
                              opt.key === currentAction.quiz?.correct_key;
                            let style =
                              "border-slate-200 hover:border-[#0A3268] bg-white text-slate-800";
                            if (selectedOption) {
                              if (isCorrect) {
                                style =
                                  "border-emerald-600 bg-emerald-50 text-emerald-950 font-semibold";
                              } else if (picked && !isCorrect) {
                                style =
                                  "border-rose-500 bg-rose-50 text-rose-950";
                              }
                            }
                            return (
                              <button
                                key={opt.key}
                                type="button"
                                disabled={!!selectedOption}
                                onClick={() => setSelectedOption(opt.key)}
                                className={`text-left p-3 border rounded text-xs sm:text-sm transition flex items-start gap-2.5 cursor-pointer ${style}`}
                              >
                                <span className="font-bold text-[#0A3268]">
                                  {opt.key}.
                                </span>
                                <span className="flex-1">{opt.text}</span>
                                {selectedOption && isCorrect && (
                                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                                )}
                                {selectedOption && picked && !isCorrect && (
                                  <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                        {selectedOption && (
                          <div className="p-3 bg-blue-50 border border-blue-200 rounded text-xs text-slate-700 leading-relaxed">
                            <span className="font-bold text-[#0A3268]">
                              Giải thích:{" "}
                            </span>
                            {currentAction.quiz.explanation}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="px-6 py-3 bg-white border-t border-slate-200 flex items-center justify-between shrink-0">
          <button
            type="button"
            disabled={loading || isFirst}
            onClick={handlePrev}
            className="inline-flex items-center gap-1.5 px-4 py-2 border border-slate-200 rounded text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer transition-all"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Bước trước</span>
          </button>

          {!loading && totalScenes > 0 && (
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-[#0A3268]">
                Slide {sceneIdx + 1}/{totalScenes}
              </span>
              <span>·</span>
              <span>
                Bước {actionIdx + 1}/{totalActions}
              </span>
            </div>
          )}

          <button
            type="button"
            disabled={loading || (isQuiz && !selectedOption)}
            onClick={isLast ? onClose : handleNext}
            className="inline-flex items-center gap-1.5 px-5 py-2 bg-[#0A3268] hover:bg-[#082852] rounded text-white text-xs font-semibold disabled:opacity-40 cursor-pointer transition-all"
          >
            <span>{isLast ? "Hoàn thành bài giảng" : "Tiếp tục"}</span>
            {!isLast && <ChevronRight className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </div>
  );
}

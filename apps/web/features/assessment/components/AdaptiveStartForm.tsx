"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AdaptivePracticeConfig,
  AdaptiveSession,
  AdaptiveTopic,
  fetchActiveAdaptive,
  fetchAdaptivePracticeConfig,
  fetchAdaptiveTopics,
  startAdaptive,
} from "../services/adaptive.api";
import {
  Sparkles,
  Search,
  BookOpen,
  CheckCircle2,
  AlertCircle,
  Play,
  RotateCcw,
  Sliders,
  HelpCircle,
  Hash,
} from "lucide-react";
import { Spinner } from "@/components/common/Spinner";

export function AdaptiveStartForm() {
  const router = useRouter();
  const [topics, setTopics] = useState<AdaptiveTopic[]>([]);
  const [active, setActive] = useState<AdaptiveSession | null>(null);
  const [selectedTopics, setSelectedTopics] = useState<string[]>([]);
  const [topicSearch, setTopicSearch] = useState("");
  const [cfg, setCfg] = useState<AdaptivePracticeConfig>({
    min_questions_per_topic: 3,
    max_questions: 30,
    default_questions: 10,
    allow_student_select_count: true,
  });
  const [max, setMax] = useState(0);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");

  const kMin = cfg.min_questions_per_topic ?? 3;
  const numTopics = selectedTopics.length;
  const dynamicMin = numTopics > 0 ? numTopics * kMin : 0;
  const ceilingMax = cfg.max_questions ?? 50;

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetchAdaptiveTopics(),
      fetchActiveAdaptive(),
      fetchAdaptivePracticeConfig().catch(() => null),
    ])
      .then(([options, session, configData]) => {
        if (!cancelled) {
          setTopics(options);
          setSelectedTopics([]);
          setMax(0);
          setActive(session);
          if (configData) {
            setCfg(configData);
          }
        }
      })
      .catch(() => {
        if (!cancelled) setError("Không tải được cấu hình. Vui lòng đóng và mở lại.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const allTopics = topics.length > 0 && selectedTopics.length === topics.length;
  const search = topicSearch.trim().toLocaleLowerCase("vi");
  const filteredTopics = topics.filter((t) =>
    `${t.name} ${t.code}`.toLocaleLowerCase("vi").includes(search)
  );

  const toggleAll = (check: boolean) => {
    const next = check ? topics.map((t) => t.code) : [];
    setSelectedTopics(next);
    const newCount = next.length * kMin;
    setMax(newCount);
  };

  const toggleTopic = (code: string) => {
    setSelectedTopics((prev) => {
      const next = prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code];
      const newCount = next.length * kMin;
      setMax(newCount);
      return next;
    });
  };

  if (loading) {
    return (
      <div className="py-16 flex flex-col items-center justify-center space-y-3">
        <Spinner text="Đang tải ngân hàng câu hỏi thích ứng..." />
      </div>
    );
  }

  return (
    <form
      className="space-y-5"
      onSubmit={async (event) => {
        event.preventDefault();
        if (!selectedTopics.length) {
          setError("Vui lòng chọn ít nhất một chủ đề để hệ thống phân phối câu hỏi.");
          return;
        }
        const available =
          selectedTopics.length === 1
            ? topics.find((t) => t.code === selectedTopics[0])?.question_count
            : undefined;
        if (available !== undefined && max > available) {
          setError(
            `Chủ đề này hiện chỉ có ${available} câu hỏi khả dụng. Vui lòng giảm số câu tối đa.`
          );
          return;
        }
        if (max < dynamicMin) {
          setError(`Số lượng câu hỏi tối thiểu là ${dynamicMin} (${kMin} câu/chủ đề cho ${numTopics} chủ đề đã chọn).`);
          return;
        }
        setStarting(true);
        setError("");
        try {
          const session = await startAdaptive(
            topics.filter((t) => selectedTopics.includes(t.code)).map((t) => t.code),
            max
          );
          router.push(`/danh-gia/adaptive/${session.id}`);
        } catch (err) {
          const message = err instanceof Error ? err.message : "";
          setError(
            message.includes("Not enough eligible")
              ? "Không đủ câu hỏi phù hợp cho các chủ đề đã chọn. Vui lòng giảm số câu tối đa."
              : "Không thể khởi tạo bài thi thích ứng. Vui lòng thử lại."
          );
          const session = await fetchActiveAdaptive().catch(() => null);
          if (session) setActive(session);
          setStarting(false);
        }
      }}
    >
      {/* Active Session Alert */}
      {active && (
        <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-amber-200 bg-amber-50/80 text-amber-900 text-xs shadow-xs animate-in fade-in">
          <div className="flex items-center gap-2.5 min-w-0">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
            <p className="font-medium truncate">
              Bạn có bài thi thích ứng đang dở dang (đã làm {active.answered_count}/{active.max_questions} câu).
            </p>
          </div>
          <button
            type="button"
            onClick={() => router.push(`/danh-gia/adaptive/${active.id}`)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 text-white font-semibold hover:bg-amber-700 transition-colors shrink-0 shadow-xs cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Tiếp tục bài cũ
          </button>
        </div>
      )}

      {/* Main Configuration Card: Topic Selection */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        {/* Header toolbar */}
        <div className="p-3.5 sm:p-4 bg-slate-50/70 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#0A3268]" />
            <span className="text-xs sm:text-sm font-bold text-slate-900">
              Chủ đề kiến thức
            </span>
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-[#0A3268] border border-blue-200">
              {selectedTopics.length}/{topics.length} đã chọn
            </span>
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer self-start sm:self-center select-none">
            <span>Chọn tất cả</span>
            <input
              type="checkbox"
              role="switch"
              checked={allTopics}
              disabled={!topics.length}
              onChange={(e) => toggleAll(e.target.checked)}
              className="peer sr-only"
            />
            <span
              aria-hidden="true"
              className="relative h-5 w-9 rounded-full bg-slate-200 transition-colors peer-checked:bg-[#0A3268] after:absolute after:top-0.5 after:left-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:shadow-xs after:transition-transform peer-checked:after:translate-x-4"
            />
          </label>
        </div>

        {/* Search Input */}
        <div className="p-3 border-b border-slate-100 bg-white">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="search"
              aria-label="Tìm chủ đề theo tên hoặc mã"
              placeholder="Tìm kiếm chủ đề theo tên hoặc mã..."
              value={topicSearch}
              onChange={(e) => setTopicSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-slate-50/50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#0A3268]/20 focus:border-[#0A3268] transition-all"
            />
          </div>
        </div>

        {/* Topics List: Modern 2-Column Grid of Cards */}
        <div className="p-3 max-h-72 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2 bg-slate-50/30">
          {filteredTopics.map((t) => {
            const selected = selectedTopics.includes(t.code);
            return (
              <div
                key={t.code}
                onClick={() => toggleTopic(t.code)}
                className={`flex items-start justify-between gap-3 p-2.5 rounded-xl border text-xs cursor-pointer transition-all select-none ${
                  selected
                    ? "border-blue-300 bg-blue-50/60 shadow-xs"
                    : "border-slate-200/80 bg-white hover:border-slate-300 hover:bg-slate-50/70"
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <div
                    className={`mt-0.5 w-4 h-4 rounded-md flex items-center justify-center shrink-0 border transition-colors ${
                      selected
                        ? "bg-[#0A3268] border-[#0A3268] text-white"
                        : "border-slate-300 bg-white"
                    }`}
                  >
                    {selected && <CheckCircle2 className="w-3 h-3 stroke-[3]" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="block font-semibold text-slate-900 leading-tight">
                      {t.name}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400 mt-0.5 block">
                      {t.code}
                    </span>
                  </div>
                </div>

                <span
                  className={`text-[11px] font-medium px-2 py-0.5 rounded-md shrink-0 ${
                    selected
                      ? "bg-blue-100/70 text-[#0A3268]"
                      : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {t.question_count} câu
                </span>
              </div>
            );
          })}

          {!filteredTopics.length && (
            <div className="col-span-full py-8 text-center text-xs text-slate-400">
              Không tìm thấy chủ đề phù hợp với từ khóa.
            </div>
          )}
        </div>
      </div>

      {/* Test Length Config */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs flex items-center justify-between gap-4">
        <div>
          <label className="block text-xs font-bold text-slate-800 flex items-center gap-1.5">
            <Hash className="w-3.5 h-3.5 text-[#0A3268]" />
            Số câu hỏi làm bài
          </label>
          <span className="text-[11px] text-slate-400">
            Tối đa {ceilingMax} câu
          </span>
        </div>
        <div className="flex items-center gap-2 w-32">
          <input
            type="number"
            min={dynamicMin}
            max={ceilingMax}
            required
            disabled={cfg.allow_student_select_count === false || numTopics === 0}
            value={max}
            onChange={(e) => {
              const val = e.target.valueAsNumber;
              setMax(isNaN(val) ? dynamicMin : Math.max(dynamicMin, val));
            }}
            className="w-full text-sm font-semibold rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-1.5 text-center focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#0A3268]/20 focus:border-[#0A3268] disabled:opacity-75 disabled:cursor-not-allowed"
          />
          <span className="text-xs text-slate-500 font-medium shrink-0">câu</span>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {/* CTA Button */}
      <button
        type="submit"
        disabled={starting || !selectedTopics.length}
        className="w-full py-3 px-4 rounded-xl bg-[#0A3268] hover:bg-[#082852] active:scale-[0.99] text-white text-sm font-bold shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:pointer-events-none cursor-pointer"
      >
        {starting ? (
          <>
            <Spinner />
            <span>Đang khởi tạo bài thi thích ứng...</span>
          </>
        ) : (
          <>
            <Play className="w-4 h-4 fill-white" />
            <span>{active ? "Hủy bài cũ & Bắt đầu bài mới" : "Bắt đầu làm bài thi"}</span>
          </>
        )}
      </button>
    </form>
  );
}

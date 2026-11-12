"use client";

import { useState, useEffect, useRef } from "react";
import Image from "next/image";
import { useAuth } from "@/context/AuthContext";
import {
  consultAdvisorAgent,
  getOrCreateAdvisorSession,
  createNewAdvisorSession,
  listAdvisorSessionMessages,
} from "../services/advisor.api";
import {
  MultiAgentConsultResponse,
  GraphRelationItem,
  DatabaseChunkCitation,
} from "../types/advisor.types";
import { AdvisorLearningPathCard } from "./AdvisorLearningPathCard";
import {
  RotateCcw,
  Mic,
  Send,
  Loader2,
  BookOpen,
  Share2,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";

interface DisplayMessage {
  id?: string;
  sender: "ai" | "user";
  text: string;
  time?: string;
  graphRelations?: GraphRelationItem[];
  databaseChunks?: DatabaseChunkCitation[];
  mcpFindings?: any;
}

function renderFormattedMessage(content: string) {
  const lines = content.split("\n");
  return (
    <div className="space-y-1.5 leading-relaxed">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <div key={idx} className="h-1" />;
        }

        if (trimmed.startsWith("###### ")) {
          const title = trimmed.replace(/^######\s+/, "");
          return (
            <h6
              key={idx}
              className="font-bold text-slate-800 text-xs pt-1 pb-0.5"
            >
              {renderInlineBold(title)}
            </h6>
          );
        }

        if (trimmed.startsWith("##### ")) {
          const title = trimmed.replace(/^#####\s+/, "");
          return (
            <h5
              key={idx}
              className="font-bold text-slate-800 text-xs pt-1 pb-0.5"
            >
              {renderInlineBold(title)}
            </h5>
          );
        }

        if (trimmed.startsWith("#### ")) {
          const title = trimmed.replace(/^####\s+/, "");
          return (
            <h4
              key={idx}
              className="font-bold text-slate-900 text-xs sm:text-sm pt-1.5 pb-0.5"
            >
              {renderInlineBold(title)}
            </h4>
          );
        }

        if (trimmed.startsWith("### ")) {
          const title = trimmed.replace(/^###\s+/, "");
          return (
            <h4
              key={idx}
              className="font-bold text-slate-900 text-xs sm:text-sm pt-1.5 pb-0.5 border-b border-slate-100"
            >
              {renderInlineBold(title)}
            </h4>
          );
        }

        if (trimmed.startsWith("## ")) {
          const title = trimmed.replace(/^##\s+/, "");
          return (
            <h3
              key={idx}
              className="font-bold text-slate-900 text-sm sm:text-base pt-2 pb-1 border-b border-slate-200"
            >
              {renderInlineBold(title)}
            </h3>
          );
        }

        if (trimmed.startsWith("# ")) {
          const title = trimmed.replace(/^#\s+/, "");
          return (
            <h2
              key={idx}
              className="font-extrabold text-slate-900 text-sm sm:text-base pt-2 pb-1"
            >
              {renderInlineBold(title)}
            </h2>
          );
        }

        if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
          const bullet = trimmed.replace(/^[-*]\s+/, "");
          const isNested = line.startsWith("  ") || line.startsWith("\t");
          return (
            <div
              key={idx}
              className={`flex items-start gap-2 ${isNested ? "pl-4" : "pl-1"}`}
            >
              <span className="text-slate-400 mt-1.5 text-[8px] shrink-0">•</span>
              <div className="flex-1 text-slate-700">
                {renderInlineBold(bullet)}
              </div>
            </div>
          );
        }

        return (
          <p key={idx} className="text-slate-700">
            {renderInlineBold(line)}
          </p>
        );
      })}
    </div>
  );
}

function renderInlineBold(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      const boldText = part.slice(2, -2);
      return (
        <strong key={i} className="font-semibold text-slate-900">
          {boldText}
        </strong>
      );
    }
    return part;
  });
}

export function AdvisorView() {
  const { user } = useAuth();
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<DisplayMessage[]>([]);
  const [inputMessage, setInputMessage] = useState("");
  const [isExecuting, setIsExecuting] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let isMounted = true;
    const userId = user?.id || "guest_learner";

    async function loadSessionHistory() {
      try {
        setLoadingHistory(true);
        const session = await getOrCreateAdvisorSession(userId);
        if (!isMounted) return;
        setSessionId(session.id);

        const history = await listAdvisorSessionMessages(session.id);
        if (!isMounted) return;

        if (history.messages && history.messages.length > 0) {
          const loaded: DisplayMessage[] = history.messages.map((m) => ({
            id: m.id,
            sender: m.sender,
            text: m.text,
            time: new Date(m.created_at).toLocaleTimeString("vi-VN", {
              hour: "2-digit",
              minute: "2-digit",
            }),
            graphRelations: m.graph_relations,
            databaseChunks: m.database_chunks,
            mcpFindings: m.mcp_findings,
          }));
          setMessages(loaded);
        } else {
          setMessages([
            {
              sender: "ai",
              text: `Chào ${user?.full_name || "bác sĩ"},\nMình là trợ lý học tập vMedTAS. Bạn đang có tình huống lâm sàng hay vấn đề nào cần được giải đáp không?`,
              time: "Vừa xong",
            },
          ]);
        }
      } catch {
        if (isMounted) {
          setMessages([
            {
              sender: "ai",
              text: `Chào ${user?.full_name || "bác sĩ"},\nMình là trợ lý học tập vMedTAS. Bạn đang có tình huống lâm sàng hay vấn đề nào cần được giải đáp không?`,
              time: "Vừa xong",
            },
          ]);
        }
      } finally {
        if (isMounted) {
          setLoadingHistory(false);
        }
      }
    }

    loadSessionHistory();

    return () => {
      isMounted = false;
    };
  }, [user?.id, user?.full_name]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isExecuting]);

  const handleResetConversation = async () => {
    const userId = user?.id || "guest_learner";
    try {
      const newSession = await createNewAdvisorSession(
        userId,
        `Tư vấn lâm sàng ${new Date().toLocaleDateString("vi-VN")}`
      );
      setSessionId(newSession.id);
      setMessages([
        {
          sender: "ai",
          text: `Chào ${user?.full_name || "bác sĩ"},\nMình là trợ lý học tập vMedTAS. Bạn đang có tình huống lâm sàng hay vấn đề nào cần được giải đáp không?`,
          time: "Vừa xong",
        },
      ]);
    } catch {
      setMessages([
        {
          sender: "ai",
          text: `Chào ${user?.full_name || "bác sĩ"},\nMình là trợ lý học tập vMedTAS. Bạn đang có tình huống lâm sàng hay vấn đề nào cần được giải đáp không?`,
          time: "Vừa xong",
        },
      ]);
    }
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!inputMessage.trim() || isExecuting) return;

    const userText = inputMessage.trim();
    setInputMessage("");

    setMessages((prev) => [
      ...prev,
      { sender: "user", text: userText, time: "Vừa xong" },
    ]);

    setIsExecuting(true);

    try {
      const response: MultiAgentConsultResponse = await consultAdvisorAgent({
        question: userText,
        user_id: user?.id || "guest_learner",
        session_id: sessionId || `sess_${Date.now()}`,
      });

      if (response.session_id && response.session_id !== sessionId) {
        setSessionId(response.session_id);
      }

      setMessages((prev) => [
        ...prev,
        {
          sender: "ai",
          text: response.advisor_analysis || "Hệ thống đã tiếp nhận dữ liệu hội chẩn.",
          time: "Vừa xong",
          graphRelations: response.graph_relations || [],
          databaseChunks: response.database_chunks || [],
          mcpFindings: response.third_party_mcp?.result?.findings,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          sender: "ai",
          text: "Hiện tại không thể kết nối AI cố vấn. Vui lòng thử lại sau.",
          time: "Vừa xong",
        },
      ]);
    } finally {
      setIsExecuting(false);
    }
  };

  const handlePromptClick = (text: string) => {
    setInputMessage(text);
  };

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 flex flex-col rounded-none border border-slate-200 bg-white shadow-none overflow-hidden h-[760px]">
          <div className="py-3 px-4 border-b border-slate-100 flex items-center justify-between bg-white">
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-none bg-slate-100 p-1 flex items-center justify-center shrink-0 border border-slate-200">
                <Image
                  src="/chatbot-v2.png"
                  alt="AI Clinical Tutor"
                  width={24}
                  height={24}
                  className="object-contain"
                />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <h3 className="text-sm font-bold text-slate-900">AI Cố vấn Lâm sàng</h3>
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                </div>
                <p className="text-[11px] text-slate-500">
                  Hướng dẫn ca bệnh & Giải đáp chuyên môn
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleResetConversation}
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              title="Làm mới cuộc trò chuyện"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 p-3.5 sm:p-4 overflow-y-auto space-y-4 bg-slate-50/50">
            {loadingHistory ? (
              <div className="h-full flex items-center justify-center">
                <div className="flex items-center gap-1.5 py-1 px-1">
                  <span className="w-2 h-2 rounded-full bg-slate-400 animate-bounce [animation-delay:-0.3s]" />
                  <span className="w-2 h-2 rounded-full bg-slate-400 animate-bounce [animation-delay:-0.15s]" />
                  <span className="w-2 h-2 rounded-full bg-slate-400 animate-bounce" />
                </div>
              </div>
            ) : (
              messages.map((m, idx) => (
              <div key={idx} className="space-y-1">
                {m.time && (
                  <div className="text-center text-[11px] text-slate-400 font-medium py-0.5">
                    {m.time}
                  </div>
                )}
                <div
                  className={`flex items-start gap-2.5 ${
                    m.sender === "user" ? "justify-end" : "justify-start"
                  }`}
                >
                  {m.sender === "ai" && (
                    <div className="h-7 w-7 rounded-none bg-slate-100 p-1 flex items-center justify-center shrink-0 border border-slate-200 mt-0.5">
                      <Image
                        src="/chatbot-v2.png"
                        alt="AI"
                        width={20}
                        height={20}
                        className="object-contain"
                      />
                    </div>
                  )}

                  <div
                    className={`p-3.5 rounded-none max-w-[88%] text-xs sm:text-sm leading-relaxed ${
                      m.sender === "user"
                        ? "bg-[#0A3268] text-white font-normal"
                        : "bg-white text-slate-800 border border-slate-200"
                    }`}
                  >
                    {m.sender === "ai" ? (
                      renderFormattedMessage(m.text)
                    ) : (
                      <p className="whitespace-pre-wrap">{m.text}</p>
                    )}
                  </div>
                </div>
              </div>
            )))}

            {isExecuting && (
              <div className="flex items-start gap-2.5 justify-start">
                <div className="h-7 w-7 rounded-none bg-slate-100 p-1 flex items-center justify-center shrink-0 border border-slate-200 mt-0.5">
                  <Image
                    src="/chatbot-v2.png"
                    alt="AI"
                    width={20}
                    height={20}
                    className="object-contain"
                  />
                </div>
                <div className="p-3 rounded-none max-w-[85%] bg-white border border-slate-200">
                  <div className="flex items-center gap-1.5 py-1 px-1">
                    <span className="w-2 h-2 rounded-full bg-slate-400 animate-bounce [animation-delay:-0.3s]" />
                    <span className="w-2 h-2 rounded-full bg-slate-400 animate-bounce [animation-delay:-0.15s]" />
                    <span className="w-2 h-2 rounded-full bg-slate-400 animate-bounce" />
                  </div>
                </div>
              </div>
            )}

            <div ref={chatEndRef} />
          </div>

          <div className="p-2.5 border-t border-slate-100 bg-white flex flex-wrap gap-1.5">
            {[
              "Giải phẫu khớp gối và dây chằng chéo trước",
              "Khí máu động mạch (ABG) toan chuyển hoá",
              "Phác đồ xử trí sốc phản vệ Adrenaline",
              "Gãy xương vùng cẳng tay kiểu Monteggia",
            ].map((prompt, i) => (
              <button
                key={i}
                type="button"
                onClick={() => handlePromptClick(prompt)}
                className="text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 px-2.5 py-1 rounded-none text-left leading-snug transition-colors cursor-pointer"
              >
                {prompt}
              </button>
            ))}
          </div>

          <div className="p-3 border-t border-slate-100 bg-white space-y-1.5">
            <form onSubmit={handleSendMessage} className="flex items-center gap-2">
              <input
                type="text"
                value={inputMessage}
                disabled={isExecuting}
                onChange={(e) => setInputMessage(e.target.value)}
                placeholder="Nhập thắc mắc lâm sàng, triệu chứng, giải phẫu ca bệnh..."
                className="flex-1 h-10 px-3.5 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-none focus:outline-none focus:border-blue-600 focus:bg-white transition-all disabled:bg-slate-100"
              />
              <button
                type="button"
                className="p-2 text-slate-400 hover:text-slate-600 rounded-none hover:bg-slate-100 cursor-pointer"
              >
                <Mic className="h-4 w-4" />
              </button>
              <button
                type="submit"
                disabled={!inputMessage.trim() || isExecuting}
                className="h-10 w-10 flex items-center justify-center rounded-none bg-[#0A3268] text-white hover:bg-blue-700 disabled:opacity-40 transition-colors cursor-pointer shrink-0"
              >
                {isExecuting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              </button>
            </form>
            <div className="flex items-center justify-end text-[11px] text-slate-400 px-1">
              <span>Phím tắt Enter để gửi câu hỏi</span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 space-y-4">
          <div className="p-5 rounded-none border border-slate-200 bg-white shadow-none space-y-5">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div className="space-y-0.5">
                <h3 className="text-base sm:text-lg font-bold text-slate-900">
                  Ma trận năng lực hiện tại
                </h3>
                <p className="text-xs sm:text-sm text-slate-500">
                  Tổng hợp điểm số định lượng qua 18 trạm mô phỏng chuẩn hóa
                </p>
              </div>
              <span className="text-[11px] font-medium text-slate-600 bg-slate-100 px-2.5 py-1 rounded-none border border-slate-200">
                Kỳ thi: Tháng 10/2026
              </span>
            </div>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs sm:text-sm">
                  <div className="flex items-center gap-2 font-bold text-slate-800">
                    <span className="h-2 w-2 rounded-full bg-emerald-600" />
                    <span>KIẾN THỨC NỀN TẢNG</span>
                  </div>
                  <span className="font-bold text-slate-900 text-sm sm:text-base">85%</span>
                </div>
                <div className="h-2 w-full bg-slate-100 rounded-none overflow-hidden">
                  <div className="h-full bg-emerald-600 rounded-none" style={{ width: "85%" }} />
                </div>
                <div className="flex items-center justify-between text-[11px] sm:text-xs">
                  <span className="text-slate-400">Mức chuẩn khảo thí: 70%</span>
                  <span className="font-medium text-emerald-600">Vượt ngưỡng an toàn (+15%)</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs sm:text-sm">
                  <div className="flex items-center gap-2 font-bold text-slate-800">
                    <span className="h-2 w-2 rounded-full bg-blue-600" />
                    <span>KỸ NĂNG LÂM SÀNG</span>
                  </div>
                  <span className="font-bold text-slate-900 text-sm sm:text-base">62%</span>
                </div>
                <div className="h-2 w-full bg-slate-100 rounded-none overflow-hidden">
                  <div className="h-full bg-blue-600 rounded-none" style={{ width: "62%" }} />
                </div>
                <div className="flex items-center justify-between text-[11px] sm:text-xs">
                  <span className="text-slate-400">Mức chuẩn khảo thí: 65%</span>
                  <span className="font-medium text-slate-600">Tiệm cận ngưỡng chuẩn (-3%)</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs sm:text-sm">
                  <div className="flex items-center gap-2 font-bold text-slate-800">
                    <span className="h-2 w-2 rounded-full bg-red-600" />
                    <span>TƯ DUY CHẨN ĐOÁN</span>
                  </div>
                  <span className="font-bold text-red-600 text-sm sm:text-base">45%</span>
                </div>
                <div className="h-2 w-full bg-slate-100 rounded-none overflow-hidden">
                  <div className="h-full bg-red-600 rounded-none" style={{ width: "45%" }} />
                </div>
                <div className="flex items-center justify-between text-[11px] sm:text-xs">
                  <span className="text-slate-400">Mức chuẩn khảo thí: 60%</span>
                  <span className="font-semibold text-red-600">Cảnh báo: Cần can thiệp lộ trình</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs sm:text-sm">
                  <div className="flex items-center gap-2 font-bold text-slate-800">
                    <span className="h-2 w-2 rounded-full bg-slate-800" />
                    <span>GIAO TIẾP BỆNH NHÂN (CALGARY–CAMBRIDGE)</span>
                  </div>
                  <span className="font-bold text-slate-900 text-sm sm:text-base">78%</span>
                </div>
                <div className="h-2 w-full bg-slate-100 rounded-none overflow-hidden">
                  <div className="h-full bg-slate-900 rounded-none" style={{ width: "78%" }} />
                </div>
                <div className="flex items-center justify-between text-[11px] sm:text-xs">
                  <span className="text-slate-400">Mức chuẩn khảo thí: 65%</span>
                  <span className="font-medium text-slate-700">Đạt tiêu chuẩn vững vàng</span>
                </div>
              </div>
            </div>
          </div>

          <AdvisorLearningPathCard />
        </div>
      </div>
    </div>
  );
}

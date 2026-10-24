"use client";

import { useState, useEffect, useRef } from "react";
import Image from "next/image";
import { useAuth } from "@/context/AuthContext";
import { useAdvisorData } from "../hooks/useAdvisorData";
import {
  listConversations,
  createConversation,
  listMessages,
  sendChatMessage,
} from "../services/advisor.api";
import { streamExecutionEvents } from "@/features/osce/services/mini-cex.api";
import {
  RotateCcw,
  Paperclip,
  Image as ImageIcon,
  Mic,
  Send,
  ArrowRight,
  ChevronRight,
  Loader2,
} from "lucide-react";

interface DisplayMessage {
  id?: string;
  sender: "ai" | "user";
  text: string;
  time?: string;
  highlight?: boolean;
}

export function AdvisorView() {
  const { user } = useAuth();
  const { paths, competencies, loading } = useAdvisorData();

  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<DisplayMessage[]>([]);
  const [chatLoading, setChatLoading] = useState(true);

  const [inputMessage, setInputMessage] = useState("");
  const [isExecuting, setIsExecuting] = useState(false);
  const [streamingContent, setStreamingContent] = useState("");

  const chatEndRef = useRef<HTMLDivElement>(null);
  const cleanupStreamRef = useRef<(() => void) | null>(null);

  const initChat = async () => {
    try {
      setChatLoading(true);
      const convList = await listConversations(10);
      let activeConv =
        convList.items?.find((c) => c.status?.toLowerCase() === "active") ||
        convList.items?.[0];

      if (!activeConv) {
        activeConv = await createConversation("Tư vấn lâm sàng cá nhân hóa");
      }

      setConversationId(activeConv.id);

      const msgList = await listMessages(activeConv.id, 50);
      const validMessages = (msgList.items || []).filter(
        (m) => m.content && m.content.trim().length > 0 && m.status?.toLowerCase() !== "failed"
      );

      if (validMessages.length > 0) {
        const loadedMessages: DisplayMessage[] = validMessages.map((m) => {
          const dateStr = m.created_at.endsWith("Z") || m.created_at.includes("+")
            ? m.created_at
            : `${m.created_at}Z`;
          return {
            id: m.id,
            sender: m.role?.toLowerCase() === "user" ? "user" : "ai",
            text: m.content,
            time: new Date(dateStr).toLocaleTimeString("vi-VN", {
              hour: "2-digit",
              minute: "2-digit",
            }),
          };
        });
        setMessages(loadedMessages);
      } else {
        setMessages([
          {
            sender: "ai",
            text: `Chào ${user?.full_name || "bác sĩ"},\nMình là trợ lý học tập vMedTAS. Bạn đang có tình huống lâm sàng hay vấn đề nào cần được giải đáp không?`,
            time: "Hôm nay",
          },
        ]);
      }
    } catch {
      setMessages([
        {
          sender: "ai",
          text: `Chào ${user?.full_name || "bác sĩ"},\nMình là trợ lý học tập vMedTAS. Bạn đang có tình huống lâm sàng hay vấn đề nào cần được giải đáp không?`,
          time: "Vừa xong",
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  useEffect(() => {
    initChat();

    return () => {
      if (cleanupStreamRef.current) {
        cleanupStreamRef.current();
      }
    };
  }, [user?.id]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamingContent]);

  const handleResetConversation = async () => {
    try {
      setChatLoading(true);
      const newConv = await createConversation(`Tư vấn lâm sàng ${new Date().toLocaleDateString("vi-VN")}`);
      setConversationId(newConv.id);
      setMessages([
        {
          sender: "ai",
          text: `Chào ${user?.full_name || "bác sĩ"},\nCuộc hội thoại mới đã được thiết lập. Bạn có thắc mắc gì về ca bệnh hoặc định hướng học tập hôm nay không?`,
          time: "Vừa xong",
        },
      ]);
    } catch {
      //
    } finally {
      setChatLoading(false);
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

    try {
      let currentConvId = conversationId;
      if (!currentConvId) {
        const newConv = await createConversation("Tư vấn lâm sàng");
        currentConvId = newConv.id;
        setConversationId(newConv.id);
      }

      setIsExecuting(true);
      setStreamingContent("");

      const clientMessageId = `msg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const turnAccepted = await sendChatMessage(currentConvId, userText, clientMessageId);

      if (cleanupStreamRef.current) {
        cleanupStreamRef.current();
      }

      let accumulatedAnswer = "";

      let hasError = false;
      let errorMessage = "";

      const closeStream = streamExecutionEvents(turnAccepted.execution_id, {
        onEvent: (event) => {
          if (event.type === "error") {
            hasError = true;
            errorMessage = "Hiện tại không thể kết nối tới hệ thống trợ lý học tập. Vui lòng thử lại sau ít phút.";
          } else if (event.content) {
            accumulatedAnswer += event.content;
            setStreamingContent((prev) => prev + event.content);
          }
        },
        onDone: () => {
          setIsExecuting(false);
          const finalAnswer = accumulatedAnswer;
          setStreamingContent("");
          if (finalAnswer.trim()) {
            setMessages((prev) => [
              ...prev,
              { sender: "ai", text: finalAnswer, time: "Vừa xong" },
            ]);
          } else if (hasError) {
            setMessages((prev) => [
              ...prev,
              {
                sender: "ai",
                text: errorMessage || "Hiện tại không thể kết nối tới hệ thống. Vui lòng thử lại sau ít phút.",
                time: "Vừa xong",
              },
            ]);
          }
        },
        onError: () => {
          setIsExecuting(false);
          const finalAnswer = accumulatedAnswer;
          setStreamingContent("");
          if (finalAnswer.trim()) {
            setMessages((prev) => [
              ...prev,
              { sender: "ai", text: finalAnswer, time: "Vừa xong" },
            ]);
          } else {
            setMessages((prev) => [
              ...prev,
              {
                sender: "ai",
                text: "Hiện tại kết nối tới hệ thống bị gián đoạn. Vui lòng thử lại sau.",
                time: "Vừa xong",
              },
            ]);
          }
        },
      });

      cleanupStreamRef.current = closeStream;
    } catch {
      setIsExecuting(false);
      setStreamingContent("");
      setMessages((prev) => [
        ...prev,
        {
          sender: "ai",
          text: "Hiện tại không thể kết nối tới hệ thống. Vui lòng thử lại sau.",
          time: "Vừa xong",
        },
      ]);
    }
  };

  const handlePromptClick = (text: string) => {
    setInputMessage(text);
  };

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* CỘT TRÁI: AI Clinical Tutor */}
        <div className="lg:col-span-5 flex flex-col rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden h-[760px]">
          {/* Header Chat */}
          <div className="py-3 px-4 sm:px-4.5 border-b border-slate-100 flex items-center justify-between bg-white">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-blue-50/80 p-1 flex items-center justify-center shrink-0 border border-blue-100/60 overflow-hidden">
                <Image
                  src="/chatbot-v2.png"
                  alt="AI Clinical Tutor"
                  width={32}
                  height={32}
                  className="object-contain"
                />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <h3 className="text-sm sm:text-base font-bold text-slate-900">AI Clinical Tutor</h3>
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                </div>
                <p className="text-[11px] text-slate-400">
                  Realtime Clinical Guidance & Feedback
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 text-slate-400">
              <button
                type="button"
                onClick={handleResetConversation}
                className="p-1.5 rounded-lg hover:bg-slate-50 hover:text-slate-600 transition-colors cursor-pointer"
                title="Khởi tạo phiên hội thoại mới"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Nội dung tin nhắn chat */}
          <div className="flex-1 p-3.5 sm:p-4 overflow-y-auto space-y-3 bg-slate-50/40">
            {chatLoading ? (
              <div className="h-full flex items-center justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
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
                    className={`flex items-end gap-2.5 ${
                      m.sender === "user" ? "justify-end" : "justify-start"
                    }`}
                  >
                    {m.sender === "ai" && (
                      <div className="h-7 w-7 rounded-lg bg-blue-50/80 p-0.5 flex items-center justify-center shrink-0 border border-blue-100/60 overflow-hidden">
                        <Image
                          src="/chatbot-v2.png"
                          alt="AI"
                          width={24}
                          height={24}
                          className="object-contain"
                        />
                      </div>
                    )}

                    <div
                      className={`p-3 rounded-2xl max-w-[85%] text-xs sm:text-sm leading-relaxed ${
                        m.sender === "user"
                          ? "bg-[#0A3268] text-white rounded-br-xs font-normal shadow-2xs"
                          : "bg-white text-slate-800 rounded-bl-xs border border-slate-200/80 shadow-2xs space-y-1.5"
                      }`}
                    >
                      <p className="whitespace-pre-wrap">{m.text}</p>
                    </div>
                  </div>
                </div>
              ))
            )}

            {isExecuting && (
              <div className="space-y-1">
                <div className="flex items-end gap-2.5 justify-start">
                  <div className="h-7 w-7 rounded-lg bg-blue-50/80 p-0.5 flex items-center justify-center shrink-0 border border-blue-100/60 overflow-hidden">
                    <Image
                      src="/chatbot-v2.png"
                      alt="AI"
                      width={24}
                      height={24}
                      className="object-contain"
                    />
                  </div>
                  <div className="p-3 rounded-2xl max-w-[85%] text-xs sm:text-sm leading-relaxed bg-white text-slate-800 rounded-bl-xs border border-slate-200/80 shadow-2xs">
                    {streamingContent ? (
                      <p className="whitespace-pre-wrap">{streamingContent}</p>
                    ) : (
                      <div className="flex items-center gap-1.5 py-1 px-1">
                        <span className="w-2 h-2 rounded-full bg-slate-400 animate-bounce [animation-delay:-0.3s]" />
                        <span className="w-2 h-2 rounded-full bg-slate-400 animate-bounce [animation-delay:-0.15s]" />
                        <span className="w-2 h-2 rounded-full bg-slate-400 animate-bounce" />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            <div ref={chatEndRef} />
          </div>

          {/* Quick Prompts Suggestions */}
          <div className="p-2.5 border-t border-slate-100 bg-white flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {[
              "Đọc phim X-quang khớp gối AP/Lat",
              "Phân loại Salter-Harris",
              "Mẹo thi 5 phút OSCE",
            ].map((prompt, i) => (
              <button
                key={i}
                type="button"
                onClick={() => handlePromptClick(prompt)}
                className="text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-lg whitespace-nowrap transition-colors cursor-pointer"
              >
                {prompt}
              </button>
            ))}
          </div>

          {/* Chat Input Bar */}
          <div className="p-3 border-t border-slate-100 bg-white space-y-1.5">
            <form onSubmit={handleSendMessage} className="flex items-center gap-2">
              <input
                type="text"
                value={inputMessage}
                disabled={isExecuting}
                onChange={(e) => setInputMessage(e.target.value)}
                placeholder="Nhập thắc mắc lâm sàng, tình huống ca bệnh..."
                className="flex-1 h-10 px-3.5 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-blue-600 focus:bg-white transition-all disabled:bg-slate-100"
              />
              <button
                type="button"
                className="p-2 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <Mic className="h-4 w-4" />
              </button>
              <button
                type="submit"
                disabled={!inputMessage.trim() || isExecuting}
                className="h-10 w-10 flex items-center justify-center rounded-xl bg-[#0A3268] text-white hover:bg-blue-700 disabled:opacity-40 disabled:hover:bg-[#0A3268] transition-colors cursor-pointer shrink-0"
              >
                {isExecuting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              </button>
            </form>
            <div className="flex items-center justify-end text-[11px] text-slate-400 px-1">
              <span>Phím tắt Enter để gửi</span>
            </div>
          </div>
        </div>

        {/* CỘT PHẢI: PHÂN TÍCH NĂNG LỰC */}
        <div className="lg:col-span-7 space-y-4">
          {/* Card Ma trận năng lực hiện tại */}
          <div className="p-5 rounded-2xl border border-slate-200 bg-white shadow-xs space-y-5">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div className="space-y-0.5">
                <h3 className="text-base sm:text-lg font-bold text-slate-900">
                  Ma trận năng lực hiện tại
                </h3>
                <p className="text-xs sm:text-sm text-slate-500">
                  Tổng hợp điểm số định lượng qua 18 trạm mô phỏng chuẩn hóa
                </p>
              </div>
              <span className="text-[11px] font-medium text-slate-500 bg-slate-100 px-2.5 py-1 rounded-md">
                Kỳ thi: Tháng 10/2026
              </span>
            </div>

            <div className="space-y-4">
              {/* Item 1 */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs sm:text-sm">
                  <div className="flex items-center gap-2 font-bold text-slate-800">
                    <span className="h-2 w-2 rounded-full bg-emerald-600" />
                    <span>KIẾN THỨC NỀN TẢNG</span>
                  </div>
                  <span className="font-bold text-slate-900 text-sm sm:text-base">85%</span>
                </div>
                <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div className="h-full bg-emerald-600 rounded-full" style={{ width: "85%" }} />
                </div>
                <div className="flex items-center justify-between text-[11px] sm:text-xs">
                  <span className="text-slate-400">Mức chuẩn khảo thí: 70%</span>
                  <span className="font-medium text-emerald-600">Vượt ngưỡng an toàn (+15%)</span>
                </div>
              </div>

              {/* Item 2 */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs sm:text-sm">
                  <div className="flex items-center gap-2 font-bold text-slate-800">
                    <span className="h-2 w-2 rounded-full bg-blue-600" />
                    <span>KỸ NĂNG LÂM SÀNG</span>
                  </div>
                  <span className="font-bold text-slate-900 text-sm sm:text-base">62%</span>
                </div>
                <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div className="h-full bg-blue-600 rounded-full" style={{ width: "62%" }} />
                </div>
                <div className="flex items-center justify-between text-[11px] sm:text-xs">
                  <span className="text-slate-400">Mức chuẩn khảo thí: 65%</span>
                  <span className="font-medium text-slate-600">Tiệm cận ngưỡng chuẩn (-3%)</span>
                </div>
              </div>

              {/* Item 3 */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs sm:text-sm">
                  <div className="flex items-center gap-2 font-bold text-slate-800">
                    <span className="h-2 w-2 rounded-full bg-red-600" />
                    <span>TƯ DUY CHẨN ĐOÁN</span>
                  </div>
                  <span className="font-bold text-red-600 text-sm sm:text-base">45%</span>
                </div>
                <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div className="h-full bg-red-600 rounded-full" style={{ width: "45%" }} />
                </div>
                <div className="flex items-center justify-between text-[11px] sm:text-xs">
                  <span className="text-slate-400">Mức chuẩn khảo thí: 60%</span>
                  <span className="font-semibold text-red-600">Cảnh báo: Cần can thiệp lộ trình</span>
                </div>
              </div>

              {/* Item 4 */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs sm:text-sm">
                  <div className="flex items-center gap-2 font-bold text-slate-800">
                    <span className="h-2 w-2 rounded-full bg-slate-800" />
                    <span>GIAO TIẾP BỆNH NHÂN (CALGARY–CAMBRIDGE)</span>
                  </div>
                  <span className="font-bold text-slate-900 text-sm sm:text-base">78%</span>
                </div>
                <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div className="h-full bg-slate-900 rounded-full" style={{ width: "78%" }} />
                </div>
                <div className="flex items-center justify-between text-[11px] sm:text-xs">
                  <span className="text-slate-400">Mức chuẩn khảo thí: 65%</span>
                  <span className="font-medium text-slate-700">Đạt tiêu chuẩn vững vàng</span>
                </div>
              </div>
            </div>
          </div>

          {/* 2 Card Bên Dưới: Điểm mạnh & Cần cải thiện */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Điểm mạnh đã đạt */}
            <div className="p-5 rounded-2xl border border-slate-200 bg-white shadow-xs space-y-3 flex flex-col justify-between">
              <div className="space-y-2">
                <h4 className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-1.5">
                  <span className="text-emerald-600 font-bold">✓</span>
                  <span>Điểm mạnh đã đạt</span>
                </h4>
                <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                  Các chuyên ngành và kỹ năng bạn luôn đạt trên 80% độ chuẩn xác trong các trạm chạy trạm:
                </p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {["Giải phẫu học", "Sinh lý học", "Triệu chứng học cơ bản", "Khai thác tiền sử bệnh"].map((tag, i) => (
                    <span
                      key={i}
                      className="text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 px-2.5 py-1 rounded-lg"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs sm:text-sm">
                <span className="text-slate-400">Duy trì: 2 ca/tuần</span>
                <span className="font-semibold text-emerald-700">Bảo toàn phong độ</span>
              </div>
            </div>

            {/* Cần cải thiện gấp */}
            <div className="p-5 rounded-2xl border border-slate-200 bg-white shadow-xs space-y-3 flex flex-col justify-between">
              <div className="space-y-2">
                <h4 className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-1.5">
                  <span className="text-red-600 font-bold">!</span>
                  <span>Cần cải thiện gấp</span>
                </h4>
                <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                  Nhóm kiến thức thường xuyên bị trừ điểm lỗi kỹ thuật hoặc chưa tối ưu thời gian 5 phút:
                </p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {[
                    { label: "Chẩn đoán hình ảnh", color: "text-red-700 bg-red-50/60 border-red-200" },
                    { label: "Dược lý lâm sàng", color: "text-red-700 bg-red-50/60 border-red-200" },
                    { label: "Khám tim mạch", color: "text-slate-700 bg-slate-50 border-slate-200" },
                    { label: "Tiếng Anh chuyên ngành", color: "text-slate-700 bg-slate-50 border-slate-200" },
                  ].map((item, i) => (
                    <span
                      key={i}
                      className={`text-xs font-medium border px-2.5 py-1 rounded-lg ${item.color}`}
                    >
                      {item.label}
                    </span>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs sm:text-sm">
                <span className="font-medium text-red-600">Ưu tiên tuần 14</span>
                <a
                  href="/assessment"
                  className="px-3.5 py-1.5 rounded-lg bg-[#0A3268] hover:bg-blue-700 text-white font-semibold text-xs sm:text-sm shadow-xs transition-colors"
                >
                  Vào luyện ngay
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

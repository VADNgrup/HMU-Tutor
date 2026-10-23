"use client";

import { useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { useAdvisorData } from "../hooks/useAdvisorData";
import {
  RotateCcw,
  SlidersHorizontal,
  Paperclip,
  Image as ImageIcon,
  Mic,
  Send,
  ArrowRight,
  ChevronRight,
} from "lucide-react";

export function AdvisorView() {
  const { user } = useAuth();
  const { paths, competencies, loading } = useAdvisorData();
  const [activeTab, setActiveTab] = useState<"analysis" | "path">("analysis");

  const [messages, setMessages] = useState<
    { sender: "ai" | "user"; text: string; time?: string; highlight?: boolean }[]
  >([
    {
      sender: "ai",
      text: `Chào ${user?.full_name || "BS. Tuấn Vũ"},\nDựa trên kết quả thi trạm OSCE đợt vừa rồi, mình thấy kỹ năng giao tiếp bệnh nhân đã cải thiện tích cực (+12%).\n\nTuy nhiên, bạn cần lưu ý gấp phần Dược lý lâm sàng (phác đồ kiểm soát huyết áp suy tim cấp) và Chẩn đoán hình ảnh xương khớp (bỏ sót đường gãy vi thể cổ xương đùi trên X-quang).`,
      time: "Hôm nay, 14:32 • Sau Trạm Thi Thử #04",
      highlight: true,
    },
    {
      sender: "user",
      text: "Gợi ý cho mình phác đồ tương tác thuốc giữa kháng đông NOAC và nhóm NSAID trên bệnh nhân gãy xương kèm rung nhĩ với?",
      time: "14:35",
    },
  ]);

  const [inputMessage, setInputMessage] = useState("");

  const handleSendMessage = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!inputMessage.trim()) return;

    const newMsg = inputMessage.trim();
    setInputMessage("");
    setMessages((prev) => [
      ...prev,
      { sender: "user", text: newMsg, time: "Vừa xong" },
      {
        sender: "ai",
        text: `Phân tích tương tác giữa NOAC và NSAID:\n1. Tăng nguy cơ xuất huyết tiêu hóa và toàn thân gấp 2-3 lần.\n2. Khuyến nghị ưu tiên Paracetamol đơn thuần hoặc phối hợp giảm đau thần kinh (Gabapentin/Pregabalin).\n3. Nếu bắt buộc dùng NSAID ngắn hạn, nên chỉ định kèm PPI (như Esomeprazole 40mg/ngày) và theo dõi sát chỉ số chức năng thận, đông máu.`,
        time: "Vừa xong",
      },
    ]);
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
          <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-white">
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-lg bg-slate-100 text-slate-800 flex items-center justify-center font-bold text-xs">
                AI
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-slate-900">AI Clinical Tutor</h3>
                  <div className="flex items-center gap-1.5 text-xs text-emerald-600 font-medium">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    <span>Trực tuyến</span>
                  </div>
                </div>
                <p className="text-[11px] text-slate-400">
                  Realtime Clinical Guidance & Feedback
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 text-slate-400">
              <button
                type="button"
                onClick={() =>
                  setMessages([
                    {
                      sender: "ai",
                      text: `Chào ${user?.full_name || "bác sĩ"},\nHệ thống đã sẵn sàng hỗ trợ bạn phân tích ca bệnh lâm sàng và định hướng ôn luyện.`,
                      time: "Vừa xong",
                    },
                  ])
                }
                className="p-1.5 rounded-lg hover:bg-slate-50 hover:text-slate-600 transition-colors cursor-pointer"
                title="Khởi tạo lại hội thoại"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
              <button
                type="button"
                className="p-1.5 rounded-lg hover:bg-slate-50 hover:text-slate-600 transition-colors cursor-pointer"
                title="Tùy chỉnh"
              >
                <SlidersHorizontal className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Nội dung tin nhắn chat */}
          <div className="flex-1 p-4 overflow-y-auto space-y-4 bg-slate-50/40">
            {messages.map((m, idx) => (
              <div key={idx} className="space-y-1">
                {m.time && (
                  <div className="text-center text-[10px] text-slate-400 font-medium py-1">
                    {m.time}
                  </div>
                )}
                <div
                  className={`flex items-end gap-2.5 ${
                    m.sender === "user" ? "justify-end" : "justify-start"
                  }`}
                >
                  {m.sender === "ai" && (
                    <div className="h-7 w-7 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center font-bold text-xs shrink-0 border border-slate-200">
                      AI
                    </div>
                  )}

                  <div
                    className={`p-3.5 rounded-2xl max-w-[85%] text-xs sm:text-sm leading-relaxed ${
                      m.sender === "user"
                        ? "bg-[#0A3268] text-white rounded-br-xs font-normal"
                        : "bg-white text-slate-800 rounded-bl-xs border border-slate-200/80 shadow-2xs space-y-2"
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{m.text}</p>

                    {m.highlight && (
                      <div className="pt-2 border-t border-slate-100 mt-2 space-y-1.5">
                        <div className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-[11px] text-slate-700">
                          Tôi đã tạo 3 ca bệnh mô phỏng bù đắp cho buổi chiều nay. Bạn muốn bắt đầu ngay không?
                        </div>
                      </div>
                    )}
                  </div>

                  {m.sender === "user" && (
                    <div className="h-7 w-7 rounded-lg bg-slate-200 text-slate-700 flex items-center justify-center font-bold text-xs shrink-0">
                      BS
                    </div>
                  )}
                </div>
              </div>
            ))}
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
                className="text-[11px] font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-lg whitespace-nowrap transition-colors cursor-pointer"
              >
                {prompt}
              </button>
            ))}
          </div>

          {/* Chat Input Bar */}
          <div className="p-3 border-t border-slate-100 bg-white space-y-2">
            <form onSubmit={handleSendMessage} className="flex items-center gap-2">
              <button
                type="button"
                className="p-2 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <Paperclip className="h-4 w-4" />
              </button>
              <button
                type="button"
                className="p-2 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <ImageIcon className="h-4 w-4" />
              </button>
              <input
                type="text"
                value={inputMessage}
                onChange={(e) => setInputMessage(e.target.value)}
                placeholder="Nhập thắc mắc lâm sàng, tình huống ca bệnh..."
                className="flex-1 h-10 px-3.5 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-blue-600 focus:bg-white transition-all"
              />
              <button
                type="button"
                className="p-2 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <Mic className="h-4 w-4" />
              </button>
              <button
                type="submit"
                disabled={!inputMessage.trim()}
                className="h-10 w-10 flex items-center justify-center rounded-xl bg-[#0A3268] text-white hover:bg-blue-700 disabled:opacity-40 disabled:hover:bg-[#0A3268] transition-colors cursor-pointer shrink-0"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
            <div className="flex items-center justify-between text-[10px] text-slate-400 px-1">
              <span>Mô hình AI y khoa đối sánh phác đồ BYT</span>
              <span>Phím tắt Enter để gửi</span>
            </div>
          </div>
        </div>

        {/* CỘT PHẢI: Tab Navigation + Content */}
        <div className="lg:col-span-7 space-y-4">
          {/* Top Pill Tabs */}
          <div className="flex items-center p-1.5 rounded-2xl bg-white border border-slate-200 shadow-2xs gap-2">
            <button
              onClick={() => setActiveTab("analysis")}
              className={`flex-1 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                activeTab === "analysis"
                  ? "bg-blue-50 text-blue-700 border border-blue-200/80 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900 hover:bg-slate-50"
              }`}
            >
              <span>PHÂN TÍCH NĂNG LỰC</span>
            </button>
            <button
              onClick={() => setActiveTab("path")}
              className={`flex-1 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                activeTab === "path"
                  ? "bg-blue-50 text-blue-700 border border-blue-200/80 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900 hover:bg-slate-50"
              }`}
            >
              <span>LỘ TRÌNH HỌC TẬP</span>
            </button>
          </div>

          {/* TAB 1: PHÂN TÍCH NĂNG LỰC */}
          {activeTab === "analysis" ? (
            <div className="space-y-4">
              {/* Card Ma trận năng lực hiện tại */}
              <div className="p-5 sm:p-6 rounded-2xl border border-slate-200 bg-white shadow-xs space-y-5">
                <div className="flex items-start justify-between border-b border-slate-100 pb-3">
                  <div className="space-y-0.5">
                    <h3 className="text-base font-bold text-slate-900">
                      Ma trận năng lực hiện tại
                    </h3>
                    <p className="text-xs text-slate-400">
                      Tổng hợp điểm số định lượng qua 18 trạm mô phỏng chuẩn hóa
                    </p>
                  </div>
                  <span className="text-[11px] font-medium text-slate-500">
                    Kỳ thi: Tháng 10/2026
                  </span>
                </div>

                <div className="space-y-4">
                  {/* Item 1 */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2 font-bold text-slate-800">
                        <span className="h-2 w-2 rounded-full bg-emerald-600" />
                        <span>KIẾN THỨC NỀN TẢNG</span>
                      </div>
                      <span className="font-bold text-slate-900 text-sm">85%</span>
                    </div>
                    <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-emerald-600 rounded-full" style={{ width: "85%" }} />
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-400">Mức chuẩn khảo thí: 70%</span>
                      <span className="font-medium text-emerald-600">Vượt ngưỡng an toàn (+15%)</span>
                    </div>
                  </div>

                  {/* Item 2 */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2 font-bold text-slate-800">
                        <span className="h-2 w-2 rounded-full bg-blue-600" />
                        <span>KỸ NĂNG LÂM SÀNG</span>
                      </div>
                      <span className="font-bold text-slate-900 text-sm">62%</span>
                    </div>
                    <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-blue-600 rounded-full" style={{ width: "62%" }} />
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-400">Mức chuẩn khảo thí: 65%</span>
                      <span className="font-medium text-slate-600">Tiệm cận ngưỡng chuẩn (-3%)</span>
                    </div>
                  </div>

                  {/* Item 3 */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2 font-bold text-slate-800">
                        <span className="h-2 w-2 rounded-full bg-red-600" />
                        <span>TƯ DUY CHẨN ĐOÁN</span>
                      </div>
                      <span className="font-bold text-red-600 text-sm">45%</span>
                    </div>
                    <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-red-600 rounded-full" style={{ width: "45%" }} />
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-400">Mức chuẩn khảo thí: 60%</span>
                      <span className="font-semibold text-red-600">Cảnh báo: Cần can thiệp lộ trình</span>
                    </div>
                  </div>

                  {/* Item 4 */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2 font-bold text-slate-800">
                        <span className="h-2 w-2 rounded-full bg-slate-800" />
                        <span>GIAO TIẾP BỆNH NHÂN (CALGARY–CAMBRIDGE)</span>
                      </div>
                      <span className="font-bold text-slate-900 text-sm">78%</span>
                    </div>
                    <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-slate-900 rounded-full" style={{ width: "78%" }} />
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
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
                    <h4 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <span className="text-emerald-600">✓</span>
                      <span>Điểm mạnh đã đạt</span>
                    </h4>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Các chuyên ngành và kỹ năng bạn luôn đạt trên 80% độ chuẩn xác trong các trạm chạy trạm:
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {["Giải phẫu học", "Sinh lý học", "Triệu chứng học cơ bản", "Khai thác tiền sử bệnh"].map((tag, i) => (
                        <span
                          key={i}
                          className="text-xs font-medium text-slate-700 border border-slate-200 px-2.5 py-1 rounded-md"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                    <span className="text-slate-400">Duy trì: 2 ca/tuần</span>
                    <span className="font-semibold text-emerald-700">Bảo toàn phong độ</span>
                  </div>
                </div>

                {/* Cần cải thiện gấp */}
                <div className="p-5 rounded-2xl border border-slate-200 bg-white shadow-xs space-y-3 flex flex-col justify-between">
                  <div className="space-y-2">
                    <h4 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <span className="text-red-600 font-bold">!</span>
                      <span>Cần cải thiện gấp</span>
                    </h4>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Nhóm kiến thức thường xuyên bị trừ điểm lỗi kỹ thuật hoặc chưa tối ưu thời gian 5 phút:
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {[
                        { label: "Chẩn đoán hình ảnh", color: "text-red-700 border-red-300" },
                        { label: "Dược lý lâm sàng", color: "text-red-700 border-red-300" },
                        { label: "Khám tim mạch", color: "text-slate-700 border-slate-200" },
                        { label: "Tiếng Anh chuyên ngành", color: "text-slate-700 border-slate-200" },
                      ].map((item, i) => (
                        <span
                          key={i}
                          className={`text-xs font-medium border px-2.5 py-1 rounded-md ${item.color}`}
                        >
                          {item.label}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                    <span className="font-medium text-red-600">Ưu tiên tuần 14</span>
                    <a
                      href="/assessment"
                      className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:text-blue-700"
                    >
                      <span>Vào luyện ngay</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* TAB 2: LỘ TRÌNH HỌC TẬP */
            <div className="space-y-5">
              {/* Banner Gợi ý lộ trình tuần này */}
              <div className="p-5 sm:p-6 rounded-2xl border border-slate-200 bg-white shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h3 className="text-base font-bold text-slate-900">
                    Gợi ý lộ trình tiếp theo cho tuần này
                  </h3>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Được cá nhân hóa theo lỗ hổng kiến thức từ kết quả thi OSCE thực tế
                  </p>
                </div>

                <div className="text-emerald-700 text-xs font-semibold shrink-0">
                  Mục tiêu: Đưa Tư duy chẩn đoán lên 65%
                </div>
              </div>

              {/* 3 Thẻ bài học cụ thể */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {/* Thẻ 1: Cấp thiết - Đọc X-quang */}
                <div className="p-5 rounded-2xl border border-slate-200 bg-white shadow-xs flex flex-col justify-between space-y-4 hover:border-slate-300 transition-all">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-red-700 font-semibold">
                        Cấp thiết
                      </span>
                      <span className="text-slate-400 font-medium">25 phút</span>
                    </div>

                    <h4 className="text-sm font-bold text-slate-900 leading-snug">
                      Đọc X-quang Gãy xương chi dưới & Cổ xương đùi
                    </h4>

                    <p className="text-xs text-slate-500 line-clamp-3 leading-relaxed">
                      Nhận diện gãy cài, đường nứt xương dưới màng xương và xử trí phân tầng nguy cơ di lệch.
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-xs text-slate-400 font-medium">12 ca lâm sàng</span>
                    <a
                      href="/assessment"
                      className="inline-flex items-center gap-1 bg-[#0A3268] text-white hover:bg-blue-700 text-xs font-semibold px-3 py-1.5 rounded-lg shadow-2xs transition-colors"
                    >
                      <span>Bắt đầu</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>

                {/* Thẻ 2: Kỹ năng Dược - Phác đồ thuốc */}
                <div className="p-5 rounded-2xl border border-slate-200 bg-white shadow-xs flex flex-col justify-between space-y-4 hover:border-slate-300 transition-all">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-blue-700 font-semibold">
                        Kỹ năng Dược
                      </span>
                      <span className="text-slate-400 font-medium">30 phút</span>
                    </div>

                    <h4 className="text-sm font-bold text-slate-900 leading-snug">
                      Phác đồ thuốc Kháng đông NOAC & Chống kết tập tiểu cầu
                    </h4>

                    <p className="text-xs text-slate-500 line-clamp-3 leading-relaxed">
                      Chỉ định liều, theo dõi xuất huyết và xử trí tương tác thuốc đa bệnh lý gãy xương kèm rung nhĩ.
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-xs text-slate-400 font-medium">8 ca phức hợp</span>
                    <a
                      href="/assessment"
                      className="inline-flex items-center gap-1 border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors"
                    >
                      <span>Vào học</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>

                {/* Thẻ 3: Mô phỏng OSCE - Trạm 5 Phút */}
                <div className="p-5 rounded-2xl border border-slate-200 bg-white shadow-xs flex flex-col justify-between space-y-4 hover:border-slate-300 transition-all">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-700 font-semibold">
                        Mô phỏng OSCE
                      </span>
                      <span className="text-slate-400 font-medium">40 phút</span>
                    </div>

                    <h4 className="text-sm font-bold text-slate-900 leading-snug">
                      Trạm 5 Phút: Nghe tim & Chẩn đoán Hẹp hở van 2 lá
                    </h4>

                    <p className="text-xs text-slate-500 line-clamp-3 leading-relaxed">
                      Luyện bắt mạch cảnh kết hợp ống nghe mô phỏng âm thổi tâm thu, tâm trương trên ca bệnh ảo.
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-xs text-slate-400 font-medium">5 ca chạy trạm</span>
                    <a
                      href="/assessment"
                      className="inline-flex items-center gap-1 border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors"
                    >
                      <span>Luyện trạm</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

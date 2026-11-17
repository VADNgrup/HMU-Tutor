"use client";

import { useState, useEffect, useRef } from "react";
import Image from "next/image";
import { useAuth } from "@/context/AuthContext";
import {
  fetchMyLearningProfile,
  fetchAdvisorFramework,
  fetchMyLearningPath,
  consultAdvisorAgent,
  getOrCreateAdvisorSession,
  createNewAdvisorSession,
  listAdvisorSessionMessages,
} from "../services/advisor.api";
import {
  LearningProfileResponse,
  LearningPathStepResponse,
  MultiAgentConsultResponse,
  GraphRelationItem,
  DatabaseChunkCitation,
} from "../types/advisor.types";
import { AdvisorCompetencyProfile } from "./AdvisorCompetencyProfile";
import { AdvisorLearningPathCard } from "./AdvisorLearningPathCard";
import {
  RotateCcw,
  Mic,
  MicOff,
  Image as ImageIcon,
  X,
  Send,
  Loader2,
  Layers,
  Compass,
} from "lucide-react";
import { toast } from "sonner";

interface DisplayMessage {
  id?: string;
  sender: "ai" | "user";
  text: string;
  imageUrl?: string;
  time?: string;
  graphRelations?: GraphRelationItem[];
  databaseChunks?: DatabaseChunkCitation[];
  mcpFindings?: unknown;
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
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const speechRecognitionRef = useRef<any>(null);
  const [isExecuting, setIsExecuting] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [profile, setProfile] = useState<LearningProfileResponse | null>(null);
  const [paths, setPaths] = useState<LearningPathStepResponse[]>([]);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [loadingPaths, setLoadingPaths] = useState(true);
  const [profileError, setProfileError] = useState("");
  const [pathError, setPathError] = useState("");
  const [nameError, setNameError] = useState("");
  const [rightPanelTab, setRightPanelTab] = useState<"competency" | "learning_path">("competency");

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    const loadLearningData = async () => {
      setLoadingProfile(true); setLoadingPaths(true);
      setProfile(null); setPaths([]); setProfileError(""); setPathError(""); setNameError("");
      let loadedProfile: LearningProfileResponse | null = null;
      let loadedPaths: LearningPathStepResponse[] = [];
      await Promise.all([
        fetchMyLearningProfile().then((value) => { loadedProfile = value; if (!cancelled) setProfile(value); })
          .catch(() => { if (!cancelled) setProfileError("Kh\u00f4ng t\u1ea3i \u0111\u01b0\u1ee3c h\u1ed3 s\u01a1 n\u0103ng l\u1ef1c."); })
          .finally(() => { if (!cancelled) setLoadingProfile(false); }),
        fetchMyLearningPath().then((value) => { loadedPaths = value; if (!cancelled) setPaths(value); })
          .catch(() => { if (!cancelled) setPathError("Kh\u00f4ng t\u1ea3i \u0111\u01b0\u1ee3c l\u1ed9 tr\u00ecnh h\u1ecdc t\u1eadp."); })
          .finally(() => { if (!cancelled) setLoadingPaths(false); }),
      ]);
      if (cancelled) return;
      const currentProfile = loadedProfile as LearningProfileResponse | null;
      const ids = [...new Set([
        ...(currentProfile?.framework_progress || []).map((framework) => framework.framework_id),
        ...loadedPaths.flatMap((step) => step.content?.weak_competency ? [step.content.weak_competency.framework_id] : []),
      ])];
      const results = await Promise.allSettled(ids.map(fetchAdvisorFramework));
      if (cancelled) return;
      const frameworks = results.flatMap((result) => result.status === "fulfilled" ? [result.value] : []);
      if (results.some((result) => result.status === "rejected")) setNameError("Không tải được tên năng lực. Vui lòng tải lại trang.");
      if (currentProfile) setProfile({ ...currentProfile, framework_progress: currentProfile.framework_progress.map((progress) => {
        const framework = frameworks.find((item) => item.id === progress.framework_id && item.version === progress.framework_version);
        return { ...progress, framework_name: framework?.name, framework_code: framework?.code, domain_competencies: progress.domain_competencies?.map((domain) => {
          const definition = framework?.domain_competencies.find((item) => item.code === domain.domain_code);
          return { ...domain, domain_name: definition?.name };
        }) };
      }) });
      setPaths(loadedPaths.map((step) => {
        const ref = step.content?.weak_competency;
        if (!ref) return step;
        const framework = frameworks.find((item) => item.id === ref.framework_id && item.version === ref.framework_version);
        const competency = framework?.domain_competencies.flatMap((domain) => domain.competencies).find((item) => item.code === ref.competency_code);
        return { ...step, content: { ...step.content, weak_competency: { ...ref, competency_name: competency?.name } } };
      }));
    };
    loadLearningData();
    return () => { cancelled = true; };
  }, [user?.id]);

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
    if ((!inputMessage.trim() && !selectedImage) || isExecuting) return;

    if (isListening) {
      stopVoiceInput();
    }

    const userText = inputMessage.trim();
    const userImage = selectedImage;
    setInputMessage("");
    setSelectedImage(null);

    setMessages((prev) => [
      ...prev,
      {
        sender: "user",
        text: userText || (userImage ? "[Hình ảnh ca bệnh]" : ""),
        imageUrl: userImage || undefined,
        time: "Vừa xong",
      },
    ]);

    setIsExecuting(true);

    try {
      const response: MultiAgentConsultResponse = await consultAdvisorAgent({
        question: userText || "Vui lòng phân tích hình ảnh lâm sàng được đính kèm.",
        user_id: user?.id || "guest_learner",
        session_id: sessionId || `sess_${Date.now()}`,
        context: userImage ? { attached_image: userImage } : undefined,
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

  const processSelectedImage = (file: File) => {
    if (!file.type.startsWith("image/")) {
      toast.error("Vui lòng chỉ chọn tệp hình ảnh (PNG, JPG, JPEG, WEBP)");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast.error("Kích thước hình ảnh tối đa là 5MB");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setSelectedImage(reader.result as string);
    };
    reader.readAsDataURL(file);

    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    processSelectedImage(file);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      processSelectedImage(files[0]);
    }
  };

  const removeSelectedImage = () => {
    setSelectedImage(null);
  };

  const toggleVoiceInput = () => {
    if (isListening) {
      stopVoiceInput();
      return;
    }

    const windowWithSpeech = window as unknown as {
      SpeechRecognition?: any;
      webkitSpeechRecognition?: any;
    };
    const SpeechRecognitionClass =
      windowWithSpeech.SpeechRecognition || windowWithSpeech.webkitSpeechRecognition;

    if (!SpeechRecognitionClass) {
      toast.error("Trình duyệt không hỗ trợ nhận diện giọng nói (Speech Recognition)");
      return;
    }

    try {
      const recognition = new SpeechRecognitionClass();
      recognition.lang = "vi-VN";
      recognition.continuous = true;
      recognition.interimResults = true;

      recognition.onstart = () => {
        setIsListening(true);
      };

      recognition.onresult = (event: any) => {
        let transcript = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        if (transcript.trim()) {
          setInputMessage((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      };

      recognition.onerror = () => {
        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      speechRecognitionRef.current = recognition;
      recognition.start();
    } catch {
      setIsListening(false);
      toast.error("Không thể kích hoạt nhận diện giọng nói");
    }
  };

  const stopVoiceInput = () => {
    if (speechRecognitionRef.current) {
      try {
        speechRecognitionRef.current.stop();
      } catch {
      }
      speechRecognitionRef.current = null;
    }
    setIsListening(false);
  };

  const handlePromptClick = (text: string) => {
    setInputMessage(text);
  };

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`lg:col-span-5 flex flex-col rounded-none border bg-white shadow-none overflow-hidden h-[760px] relative transition-colors ${
            isDragging ? "border-blue-500 ring-2 ring-blue-500/30" : "border-slate-200"
          }`}
        >
          {isDragging && (
            <div className="absolute inset-0 z-50 bg-white/95 border-2 border-dashed border-slate-300 flex flex-col items-center justify-center p-6 text-center pointer-events-none">
              <p className="text-sm font-bold text-slate-800">Thả hình ảnh vào đây</p>
              <p className="text-xs text-slate-500 mt-1">Ảnh ca bệnh sẽ được thêm vào tin nhắn</p>
            </div>
          )}
          <div className="py-3 px-4 border-b border-slate-100 flex items-center justify-between bg-white shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-full bg-slate-100 p-1 flex items-center justify-center shrink-0 border border-slate-200 overflow-hidden">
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
                    <div className="h-7 w-7 rounded-full bg-slate-100 p-1 flex items-center justify-center shrink-0 border border-slate-200 mt-0.5 overflow-hidden">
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
                    className={`p-3.5 rounded-none max-w-[88%] text-xs sm:text-sm leading-relaxed space-y-2 ${
                      m.sender === "user"
                        ? "bg-[#0A3268] text-white font-normal"
                        : "bg-white text-slate-800 border border-slate-200"
                    }`}
                  >
                    {m.imageUrl && (
                      <div className="overflow-hidden border border-white/20 bg-black/10 max-w-[240px]">
                        <img
                          src={m.imageUrl}
                          alt="Đính kèm ca bệnh"
                          className="w-full h-auto max-h-[200px] object-cover"
                        />
                      </div>
                    )}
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
                <div className="h-7 w-7 rounded-full bg-slate-100 p-1 flex items-center justify-center shrink-0 border border-slate-200 mt-0.5 overflow-hidden">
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

          <div className="p-3 border-t border-slate-100 bg-white space-y-2">
            {selectedImage && (
              <div className="relative inline-block border border-slate-200 bg-slate-50 p-1">
                <img
                  src={selectedImage}
                  alt="Ảnh ca bệnh"
                  className="h-16 w-16 object-cover"
                />
                <button
                  type="button"
                  onClick={removeSelectedImage}
                  className="absolute -top-1.5 -right-1.5 h-4 w-4 rounded-full bg-slate-800 text-white flex items-center justify-center hover:bg-red-600 transition-colors cursor-pointer"
                  title="Xoá ảnh"
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              </div>
            )}

            <input
              type="file"
              ref={fileInputRef}
              onChange={handleImageSelect}
              accept="image/*"
              className="hidden"
            />

            <form onSubmit={handleSendMessage} className="flex items-center gap-1.5 sm:gap-2">
              <input
                type="text"
                value={inputMessage}
                disabled={isExecuting}
                onChange={(e) => setInputMessage(e.target.value)}
                placeholder={
                  selectedImage
                    ? "Nhập câu hỏi hoặc mô tả cho hình ảnh..."
                    : "Nhập thắc mắc lâm sàng, triệu chứng, giải phẫu ca bệnh..."
                }
                className={`flex-1 h-10 px-3.5 text-xs sm:text-sm border rounded-none focus:outline-none focus:border-blue-600 focus:bg-white transition-all disabled:bg-slate-100 ${
                  isListening
                    ? "bg-red-50/40 border-red-300 text-red-950"
                    : "bg-slate-50 border-slate-200"
                }`}
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isExecuting}
                className="p-2 text-slate-500 hover:text-[#0A3268] hover:bg-slate-100 rounded-none transition-colors cursor-pointer shrink-0 disabled:opacity-40"
                title="Tải lên hình ảnh ca bệnh (X-quang, CT, ECG, lâm sàng...)"
              >
                <ImageIcon className="h-4.5 w-4.5" />
              </button>

              <button
                type="button"
                onClick={toggleVoiceInput}
                disabled={isExecuting}
                className={`p-2 rounded-none transition-colors cursor-pointer shrink-0 disabled:opacity-40 ${
                  isListening
                    ? "bg-red-50 text-red-600 animate-pulse hover:bg-red-100"
                    : "text-slate-500 hover:text-[#0A3268] hover:bg-slate-100"
                }`}
                title={isListening ? "Đang ghi âm (nhấn để dừng)" : "Nói để nhập câu hỏi"}
              >
                {isListening ? <MicOff className="h-4.5 w-4.5" /> : <Mic className="h-4.5 w-4.5" />}
              </button>

              <button
                type="submit"
                disabled={(!inputMessage.trim() && !selectedImage) || isExecuting}
                className="h-10 w-10 flex items-center justify-center rounded-none bg-[#0A3268] text-white hover:bg-blue-700 disabled:opacity-40 transition-colors cursor-pointer shrink-0"
              >
                {isExecuting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              </button>
            </form>
            <div className="flex items-center justify-between text-[11px] text-slate-400 px-1">
              <span>Hỗ trợ: Nhập chữ, Ghi âm giọng nói, Tải ảnh lâm sàng</span>
              <span>Phím tắt Enter để gửi</span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 flex flex-col h-[760px] border border-slate-200 bg-white overflow-hidden">
          {nameError && <p role="alert" className="text-xs text-amber-700 p-2 shrink-0">{nameError}</p>}

          <div className="flex border-b border-slate-200 bg-slate-50/70 shrink-0">
            <button
              type="button"
              onClick={() => setRightPanelTab("competency")}
              className={`flex items-center gap-2 px-4 sm:px-5 py-3 text-xs sm:text-sm font-bold border-b-2 transition-colors cursor-pointer ${
                rightPanelTab === "competency"
                  ? "border-[#0A3268] text-[#0A3268] bg-white -mb-px"
                  : "border-transparent text-slate-500 hover:text-slate-900 hover:bg-slate-100/50"
              }`}
            >
              <Layers className="w-4 h-4 text-[#0A3268]" />
              <span>Ma trận năng lực hiện tại</span>
            </button>

            <button
              type="button"
              onClick={() => setRightPanelTab("learning_path")}
              className={`flex items-center gap-2 px-4 sm:px-5 py-3 text-xs sm:text-sm font-bold border-b-2 transition-colors cursor-pointer ${
                rightPanelTab === "learning_path"
                  ? "border-[#0A3268] text-[#0A3268] bg-white -mb-px"
                : "border-transparent text-slate-500 hover:text-slate-900 hover:bg-slate-100/50"
              }`}
            >
              <Compass className="w-4 h-4 text-[#0A3268]" />
              <span>Lộ trình học tập đề xuất</span>
              {paths.length > 0 && (
                <span className="px-1.5 py-0.2 text-[10px] font-mono bg-blue-100 text-[#0A3268] font-bold">
                  {paths.length}
                </span>
              )}
            </button>
          </div>

          <div className="flex-1 overflow-y-auto">
            {rightPanelTab === "competency" ? (
              <AdvisorCompetencyProfile
                profile={profile}
                loading={loadingProfile}
                error={profileError}
                borderless
              />
            ) : (
              <AdvisorLearningPathCard
                steps={paths}
                loading={loadingPaths}
                error={pathError}
                borderless
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

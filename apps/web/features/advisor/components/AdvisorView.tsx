"use client";

import { useState, useEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import {
  fetchMyLearningProfile,
  fetchAdvisorFramework,
  withFrameworkMetadata,
  fetchMyLearningPath,
  consultAdvisorAgent,
  streamAdvisorConsult,
  getOrCreateAdvisorSession,
  createNewAdvisorSession,
  listAdvisorSessionMessages,
  listUserAdvisorSessions,
  renameAdvisorSession,
  deleteAdvisorSession,
} from "../services/advisor.api";
import {
  LearningProfileResponse,
  LearningPathStepResponse,
  MultiAgentConsultResponse,
  GraphRelationItem,
  DatabaseChunkCitation,
  ChatSessionResponse,
} from "../types/advisor.types";
import { AdvisorCompetencyProfile } from "./AdvisorCompetencyProfile";
import { AdvisorLearningPathCard } from "./AdvisorLearningPathCard";
import { CurriculumVisualMap } from "./CurriculumVisualMap";
import { fetchMyTheorySessions } from "@/features/assessment/services/assessment.api";
import { fetchMyLongTermCurriculumPath } from "../services/advisor.api";
import { LongTermCurriculumPathResponse } from "../types/advisor.types";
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
  Map as MapIcon,
  Zap,
  Brain,
  Plus,
  ChevronDown,
  AlertTriangle,
  History,
  MessageSquare,
  Edit2,
  Trash2,
  Check,
  PanelLeftClose,
  PanelLeftOpen,
  Bot,
  GraduationCap,
  BookOpen,
  ArrowUpRight,
} from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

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

function extractReferenceChips(footerLines: string[]) {
  const chips: Array<{ label: string; href: string }> = [];
  const seenHref = new Set<string>();
  const plainLines: string[] = [];

  for (const raw of footerLines) {
    const t = raw.trim();
    if (!t || t === "---" || t === "***" || /^\*{0,2}Nguồn tham khảo[^:]*:?\*{0,2}$/i.test(t)) {
      continue;
    }
    const mdMatches = [...t.matchAll(/\[((?:[^\[\]]|\[[^\]]*\])+)\]\(\s*([^)\s]+)\s*\)/g)];
    if (mdMatches.length > 0) {
      for (const m of mdMatches) {
        let href = m[2];
        const internalOriginMatch = href.match(/^https?:\/\/[^/]+(\/(?:tai-lieu|co-van)\b.*)$/);
        if (internalOriginMatch) href = internalOriginMatch[1];
        if ((href.startsWith("/") || href.startsWith("http")) && !seenHref.has(href)) {
          seenHref.add(href);
          chips.push({ label: m[1].trim(), href });
        }
      }
      continue;
    }
    const bareMatch = t.match(/(?:https?:\/\/[^/\s)\]]+)?(\/(?:tai-lieu|co-van)(?:\?[^\s)\]]*)?)/);
    if (bareMatch) {
      const href = bareMatch[1];
      if (!seenHref.has(href)) {
        seenHref.add(href);
        chips.push({ label: formatInternalRouteLabel(href).replace(/\s*↗$/, ""), href });
      }
      continue;
    }
    plainLines.push(t.replace(/^[-*]\s+/, ""));
  }
  return { chips, plainLines };
}

function renderFormattedMessage(content: string) {
  const allLines = content.split("\n");
  const refIdx = allLines.findIndex((l) => /^\*{0,2}Nguồn tham khảo/i.test(l.trim()));
  const bodyLines = refIdx >= 0 ? allLines.slice(0, refIdx) : allLines;
  const footerLines = refIdx >= 0 ? allLines.slice(refIdx) : [];
  const { chips: refChips, plainLines: refPlain } = extractReferenceChips(footerLines);

  return (
    <div className="space-y-1.5 leading-relaxed text-[13.5px] min-w-0 [overflow-wrap:anywhere]">
      {bodyLines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <div key={idx} className="h-1" />;
        }

        if (trimmed === "---" || trimmed === "***") {
          return <hr key={idx} className="my-2 border-slate-200" />;
        }

        if (trimmed.startsWith("###### ")) {
          const title = trimmed.replace(/^######\s+/, "");
          return (
            <h6 key={idx} className="font-bold text-slate-800 text-xs pt-1 pb-0.5">
              {renderInlineMarkdown(title)}
            </h6>
          );
        }

        if (trimmed.startsWith("##### ")) {
          const title = trimmed.replace(/^#####\s+/, "");
          return (
            <h5 key={idx} className="font-bold text-slate-800 text-xs pt-1 pb-0.5">
              {renderInlineMarkdown(title)}
            </h5>
          );
        }

        if (trimmed.startsWith("#### ")) {
          const title = trimmed.replace(/^####\s+/, "");
          return (
            <h4 key={idx} className="font-bold text-slate-900 text-sm pt-1.5 pb-0.5">
              {renderInlineMarkdown(title)}
            </h4>
          );
        }

        if (trimmed.startsWith("### ")) {
          const title = trimmed.replace(/^###\s+/, "");
          return (
            <h4 key={idx} className="font-bold text-slate-900 text-sm pt-1.5 pb-0.5 border-b border-slate-100">
              {renderInlineMarkdown(title)}
            </h4>
          );
        }

        if (trimmed.startsWith("## ")) {
          const title = trimmed.replace(/^##\s+/, "");
          return (
            <h3 key={idx} className="font-bold text-slate-900 text-sm sm:text-base pt-2 pb-1 border-b border-slate-200">
              {renderInlineMarkdown(title)}
            </h3>
          );
        }

        if (trimmed.startsWith("# ")) {
          const title = trimmed.replace(/^#\s+/, "");
          return (
            <h2 key={idx} className="font-extrabold text-slate-900 text-base sm:text-lg pt-2 pb-1">
              {renderInlineMarkdown(title)}
            </h2>
          );
        }

        const numMatch = trimmed.match(/^(\d+)\.\s+(.+)$/);
        if (numMatch) {
          const isNested = line.startsWith("  ") || line.startsWith("\t");
          return (
            <div key={idx} className={`flex items-start gap-2 min-w-0 ${isNested ? "pl-4" : ""}`}>
              <span className="font-bold text-[#0A3268] tabular-nums shrink-0 min-w-[1.25rem]">
                {numMatch[1]}.
              </span>
              <div className="flex-1 min-w-0 text-slate-800 leading-relaxed break-words [overflow-wrap:anywhere]">
                {renderInlineMarkdown(numMatch[2])}
              </div>
            </div>
          );
        }

        if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
          const bullet = trimmed.replace(/^[-*]\s+/, "");
          const isNested = line.startsWith("  ") || line.startsWith("\t");
          return (
            <div key={idx} className={`flex items-start gap-2 min-w-0 ${isNested ? "pl-4" : "pl-1"}`}>
              <span className="text-[#0A3268] mt-1.5 text-[7px] shrink-0">●</span>
              <div className="flex-1 min-w-0 text-slate-800 leading-relaxed break-words [overflow-wrap:anywhere]">
                {renderInlineMarkdown(bullet)}
              </div>
            </div>
          );
        }

        return (
          <p key={idx} className="text-slate-800 leading-relaxed min-w-0 break-words [overflow-wrap:anywhere]">
            {renderInlineMarkdown(line)}
          </p>
        );
      })}

      {(refChips.length > 0 || refPlain.length > 0) && (
        <div className="pt-2.5 mt-2.5 border-t border-slate-100 space-y-2 min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
            <BookOpen className="h-3.5 w-3.5 text-[#0A3268] shrink-0" />
            <span>Nguồn tham khảo &amp; Đường dẫn</span>
          </div>
          {refChips.length > 0 && (
            <div className="flex flex-wrap gap-1.5 min-w-0">
              {refChips.map((chip, cIdx) => {
                const isInternal = chip.href.startsWith("/");
                const cls =
                  "inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-slate-50 hover:bg-blue-50 text-[#0A3268] border border-slate-200 hover:border-blue-300 rounded-lg transition-colors max-w-full min-w-0";
                return isInternal ? (
                  <Link key={cIdx} href={chip.href} className={cls} title={chip.label}>
                    <span className="truncate">{chip.label}</span>
                    <ArrowUpRight className="h-3 w-3 shrink-0 opacity-70" />
                  </Link>
                ) : (
                  <a
                    key={cIdx}
                    href={chip.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cls}
                    title={chip.label}
                  >
                    <span className="truncate">{chip.label}</span>
                    <ArrowUpRight className="h-3 w-3 shrink-0 opacity-70" />
                  </a>
                );
              })}
            </div>
          )}
          {refPlain.map((pLine, pIdx) => (
            <p key={pIdx} className="text-xs text-slate-600 leading-relaxed break-words [overflow-wrap:anywhere]">
              {renderInlineMarkdown(pLine)}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

function formatInternalRouteLabel(path: string): string {
  if (path.startsWith("/co-van")) {
    if (path.includes("curriculum_map") || path.includes("overview")) {
      return "Xem Lộ trình tổng quan ↗";
    }
    if (path.includes("learning_path") || path.includes("learning-path")) {
      return "Xem Lộ trình học tập ↗";
    }
    return "Mở Cố vấn học tập ↗";
  }
  return "Mở tài liệu ↗";
}

function renderInlineMarkdown(text: string) {
  const parts = text.split(/(\[(?:[^\[\]]|\[[^\]]*\])+\]\(\s*[^)\s]+\s*\)|\(\s*(?:https?:\/\/[^/\s)]+)?\/(?:tai-lieu|co-van)(?:\?[^\s)]*)?\s*\)|(?:https?:\/\/[^/\s)\]]+)?\/(?:tai-lieu|co-van)(?:\?[^\s)\]]*)?|\bhttps?:\/\/[^\s)]+|\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return parts.map((part, i) => {
    if (!part) return null;
    const linkMatch = part.match(/^\[((?:[^\[\]]|\[[^\]]*\])+)\]\(\s*([^)\s]+)\s*\)$/);
    if (linkMatch) {
      const label = linkMatch[1];
      let href = linkMatch[2];
      const internalOriginMatch = href.match(/^https?:\/\/[^/]+(\/(?:tai-lieu|co-van)\b.*)$/);
      if (internalOriginMatch) {
        href = internalOriginMatch[1];
      }
      if (href.startsWith("/")) {
        return (
          <Link
            key={i}
            href={href}
            className="text-[#0A3268] underline underline-offset-2 font-medium hover:text-blue-700 break-words [overflow-wrap:anywhere]"
          >
            {label}
          </Link>
        );
      }
      if (href.startsWith("http://") || href.startsWith("https://")) {
        return (
          <a
            key={i}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#0A3268] underline underline-offset-2 font-medium hover:text-blue-700 break-words [overflow-wrap:anywhere]"
          >
            {label}
          </a>
        );
      }
      return label;
    }

    const wrappedInternal = part.match(/^\(\s*(?:https?:\/\/[^/\s)]+)?(\/(?:tai-lieu|co-van)(?:\?[^\s)]*)?)\s*\)$/);
    if (wrappedInternal) {
      const path = wrappedInternal[1];
      return (
        <Link
          key={i}
          href={path}
          className="inline-flex items-center px-1.5 py-0.5 mx-0.5 text-xs font-medium bg-blue-50 text-[#0A3268] border border-blue-200 rounded hover:bg-blue-100 transition-colors"
        >
          {formatInternalRouteLabel(path)}
        </Link>
      );
    }

    const bareInternal = part.match(/^(?:https?:\/\/[^/\s)\]]+)?(\/(?:tai-lieu|co-van)(?:\?[^\s)\]]*)?)$/);
    if (bareInternal) {
      const path = bareInternal[1];
      return (
        <Link
          key={i}
          href={path}
          className="inline-flex items-center px-1.5 py-0.5 mx-0.5 text-xs font-medium bg-blue-50 text-[#0A3268] border border-blue-200 rounded hover:bg-blue-100 transition-colors"
        >
          {formatInternalRouteLabel(path)}
        </Link>
      );
    }

    if (part.startsWith("http://") || part.startsWith("https://")) {
      return (
        <a
          key={i}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[#0A3268] underline underline-offset-2 break-all hover:text-blue-700"
        >
          {part}
        </a>
      );
    }
    if (part.startsWith("**") && part.endsWith("**")) {
      const boldText = part.slice(2, -2);
      return (
        <strong key={i} className="font-semibold text-slate-900">
          {boldText}
        </strong>
      );
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      const italicText = part.slice(1, -1);
      return (
        <em key={i} className="italic text-slate-600">
          {italicText}
        </em>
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
  const [advisorMode, setAdvisorMode] = useState<"fast" | "reasoning">("fast");
  const [showModeDropdown, setShowModeDropdown] = useState(false);
  const [streamingStatus, setStreamingStatus] = useState<string | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [sessionList, setSessionList] = useState<ChatSessionResponse[]>([]);
  const [showSessionDropdown, setShowSessionDropdown] = useState(false);
  const [profile, setProfile] = useState<LearningProfileResponse | null>(null);
  const [paths, setPaths] = useState<LearningPathStepResponse[]>([]);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [loadingPaths, setLoadingPaths] = useState(true);
  const [profileError, setProfileError] = useState("");
  const [pathError, setPathError] = useState("");
  const [nameError, setNameError] = useState("");
  const searchParams = useSearchParams();
  const [rightPanelTab, setRightPanelTab] = useState<"competency" | "learning_path" | "curriculum_map">("competency");
  const [hasSubmittedTest, setHasSubmittedTest] = useState(false);

  useEffect(() => {
    const tabParam = searchParams?.get("tab");
    if (!tabParam) return;
    if (tabParam === "learning_path" || tabParam === "learning-path") {
      setRightPanelTab("learning_path");
      setMobileTab("learning");
    } else if (tabParam === "curriculum_map" || tabParam === "overview") {
      setRightPanelTab("curriculum_map");
      setMobileTab("learning");
    } else if (tabParam === "competency") {
      setRightPanelTab("competency");
      setMobileTab("learning");
    }
  }, [searchParams]);

  useEffect(() => {
    if (!user?.id) return;
    fetchMyTheorySessions()
      .then((res) => {
        const items = Array.isArray(res) ? res : res?.items || [];
        if (items.some((s: any) => String(s?.status || "").toUpperCase() === "SUBMITTED")) {
          setHasSubmittedTest(true);
        }
      })
      .catch(() => {});
  }, [user?.id]);
  const [curriculumRoadmap, setCurriculumRoadmap] = useState<LongTermCurriculumPathResponse | null>(null);
  const [loadingCurriculum, setLoadingCurriculum] = useState(false);
  const [chatbotCollapsed, setChatbotCollapsed] = useState(false);
  const [mobileTab, setMobileTab] = useState<"chat" | "learning">("chat");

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
          .catch(() => { if (!cancelled) setProfileError("Không tải được hồ sơ năng lực."); })
          .finally(() => { if (!cancelled) setLoadingProfile(false); }),
        fetchMyLearningPath().then((value) => { loadedPaths = value; if (!cancelled) setPaths(value); })
          .catch(() => { if (!cancelled) setPathError("Không tải được lộ trình học tập."); })
          .finally(() => { if (!cancelled) setLoadingPaths(false); }),
        fetchMyLongTermCurriculumPath().then((value) => { if (!cancelled) setCurriculumRoadmap(value); })
          .catch(() => {})
          .finally(() => { if (!cancelled) setLoadingCurriculum(false); }),
      ]);
      if (cancelled) return;
      const currentProfile = loadedProfile as LearningProfileResponse | null;
      const ids = [...new Set([
        ...(currentProfile?.framework_progress || []).map((framework) => framework.framework_id),
      ])];
      const results = await Promise.allSettled(ids.map(fetchAdvisorFramework));
      if (cancelled) return;
      const frameworks = results.flatMap((result) => result.status === "fulfilled" ? [result.value] : []);
      if (results.some((result) => result.status === "rejected")) setNameError("Không tải được tên năng lực. Vui lòng tải lại trang.");
      if (currentProfile) setProfile({ ...currentProfile, framework_progress: withFrameworkMetadata(currentProfile.framework_progress, frameworks) });
      setPaths(loadedPaths.map((step) => {
        const ref = step.content?.weak_competency;
        if (!ref) return step;
        const competency = frameworks.flatMap(f => f.domain_competencies.flatMap(d => d.competencies)).find(c => c.code === ref.competency_code);
        return { ...step, content: { ...step.content, weak_competency: { ...ref, competency_name: competency?.name || ref.competency_name } } };
      }));
    };
    loadLearningData();
    return () => { cancelled = true; };
  }, [user?.id]);

  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let isMounted = true;
    const userId = user?.id || "guest_learner";

    async function loadSessionHistory(targetSessionId?: string) {
      try {
        setLoadingHistory(true);
        const currentSessionId = targetSessionId || (await getOrCreateAdvisorSession(userId)).id;
        if (!isMounted) return;
        setSessionId(currentSessionId);

        try {
          const listRes = await listUserAdvisorSessions(userId);
          if (isMounted) setSessionList(listRes.sessions || []);
        } catch {}

        const history = await listAdvisorSessionMessages(currentSessionId);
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

  const handleSelectSession = async (sId: string) => {
    setShowSessionDropdown(false);
    if (sId === sessionId) return;
    setLoadingHistory(true);
    try {
      setSessionId(sId);
      const history = await listAdvisorSessionMessages(sId);
      if (history.messages && history.messages.length > 0) {
        setMessages(
          history.messages.map((m) => ({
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
          }))
        );
      } else {
        setMessages([
          {
            sender: "ai",
            text: "Cuộc trò chuyện này chưa có tin nhắn nào.",
            time: "Vừa xong",
          },
        ]);
      }
    } catch {
      toast.error("Không tải được phiên trò chuyện");
    } finally {
      setLoadingHistory(false);
    }
  };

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
      setSessionList((prev) => [newSession, ...prev]);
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

  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [deletingSessionId, setDeletingSessionId] = useState<string | null>(null);

  const handleStartRename = (e: React.MouseEvent, s: ChatSessionResponse) => {
    e.stopPropagation();
    setEditingSessionId(s.id);
    setEditingTitle(s.title || "Tư vấn lâm sàng");
  };

  const handleSaveRename = async (e: React.MouseEvent, sId: string) => {
    e.stopPropagation();
    if (!editingTitle.trim()) return;
    try {
      await renameAdvisorSession(sId, editingTitle.trim());
      setSessionList((prev) =>
        prev.map((item) =>
          item.id === sId ? { ...item, title: editingTitle.trim() } : item
        )
      );
      toast.success("Đã đổi tên phiên tư vấn");
    } catch {
      toast.error("Không thể đổi tên phiên tư vấn");
    } finally {
      setEditingSessionId(null);
    }
  };

  const handleConfirmDeleteSession = async () => {
    if (!deletingSessionId) return;
    const sId = deletingSessionId;
    try {
      await deleteAdvisorSession(sId);
      setSessionList((prev) => prev.filter((item) => item.id !== sId));
      if (sessionId === sId) {
        handleResetConversation();
      }
      toast.success("Đã xóa phiên tư vấn");
    } catch {
      toast.error("Không thể xóa phiên tư vấn");
    } finally {
      setDeletingSessionId(null);
    }
  };

  const handleOpenDeleteDialog = (e: React.MouseEvent, sId: string) => {
    e.stopPropagation();
    setDeletingSessionId(sId);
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

    const userMsg: DisplayMessage = {
      sender: "user",
      text: userText || (userImage ? "[Hình ảnh ca bệnh]" : ""),
      imageUrl: userImage || undefined,
      time: "Vừa xong",
    };

    const aiMsgId = `ai_stream_${Date.now()}`;
    const initialAiMsg: DisplayMessage = {
      id: aiMsgId,
      sender: "ai",
      text: "",
      time: "Vừa xong",
    };

    setMessages((prev) => [...prev, userMsg, initialAiMsg]);
    setIsExecuting(true);

    try {
      await streamAdvisorConsult(
        {
          question: userText || "Vui lòng phân tích hình ảnh lâm sàng được đính kèm.",
          user_id: user?.id || "guest_learner",
          session_id: sessionId || `sess_${Date.now()}`,
          context: userImage ? { attached_image: userImage } : undefined,
          mode: advisorMode,
        },
        {
          onStatus: (status) => setStreamingStatus(status),
          onContext: (ctx) => {
            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === aiMsgId
                  ? {
                      ...msg,
                      graphRelations: ctx.graph_relations || msg.graphRelations,
                      databaseChunks: ctx.database_chunks || msg.databaseChunks,
                      mcpFindings: ctx.third_party_mcp?.result?.findings || msg.mcpFindings,
                    }
                  : msg
              )
            );
          },
          onDelta: (delta) => {
            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === aiMsgId
                  ? { ...msg, text: msg.text + delta }
                  : msg
              )
            );
          },
          onDone: (response) => {
            if (response.session_id && response.session_id !== sessionId) {
              setSessionId(response.session_id);
            }
            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === aiMsgId
                  ? {
                      ...msg,
                      text: msg.text || response.advisor_analysis || "Hệ thống đã tiếp nhận dữ liệu hội chẩn.",
                      graphRelations: response.graph_relations || msg.graphRelations,
                      databaseChunks: response.database_chunks || msg.databaseChunks,
                      mcpFindings: response.third_party_mcp?.result?.findings || msg.mcpFindings,
                    }
                  : msg
              )
            );
            setStreamingStatus(null);
          },
          onError: () => {
            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === aiMsgId && !msg.text
                  ? { ...msg, text: "Hiện tại không thể kết nối AI cố vấn. Vui lòng thử lại sau." }
                  : msg
              )
            );
            setStreamingStatus(null);
          },
        }
      );
    } catch {
      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === aiMsgId && !msg.text
            ? { ...msg, text: "Hiện tại không thể kết nối AI cố vấn. Vui lòng thử lại sau." }
            : msg
        )
      );
    } finally {
      setIsExecuting(false);
      setStreamingStatus(null);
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

  return (
    <div className="w-full h-[calc(100vh-64px)] px-2 sm:px-4 lg:px-6 py-2 flex flex-col overflow-hidden">
      {/* Mobile Tab Switcher: Hiển thị khi ở màn hình nhỏ (< lg) để không bị mất panel nào */}
      <div className="flex lg:hidden items-center justify-center p-1 bg-slate-100 rounded-lg mb-2 shrink-0 border border-slate-200">
        <button
          type="button"
          onClick={() => setMobileTab("chat")}
          className={`flex-1 py-1.5 text-xs font-bold rounded-md transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            mobileTab === "chat"
              ? "bg-white text-[#0A3268] shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Bot className="w-3.5 h-3.5" />
          <span>AI Cố vấn Học tập</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileTab("learning")}
          className={`flex-1 py-1.5 text-xs font-bold rounded-md transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            mobileTab === "learning"
              ? "bg-white text-[#0A3268] shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Compass className="w-3.5 h-3.5" />
          <span>Lộ trình & Năng lực</span>
        </button>
      </div>

      <div className="flex flex-col lg:flex-row gap-4 items-stretch flex-1 min-h-0 overflow-hidden">
        {chatbotCollapsed ? (
          <div className="hidden lg:flex flex-col items-center py-4 px-2 bg-white border border-slate-200 shrink-0 w-12 justify-between">
            <button
              type="button"
              onClick={() => setChatbotCollapsed(false)}
              className="p-2 text-slate-600 hover:text-[#0A3268] hover:bg-slate-100 rounded transition-colors cursor-pointer"
              title="Mở rộng AI Cố vấn"
            >
              <PanelLeftOpen className="h-5 w-5" />
            </button>
            <div
              onClick={() => setChatbotCollapsed(false)}
              className="[writing-mode:vertical-rl] rotate-180 text-xs font-bold text-slate-600 tracking-wider cursor-pointer hover:text-[#0A3268] flex items-center gap-2 select-none"
            >
              <span className="h-2 w-2 rounded-full bg-emerald-500 inline-block" />
              <span>AI CỐ VẤN HỌC TẬP</span>
            </div>
            <div className="h-5 w-5" />
          </div>
        ) : (
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`${
              mobileTab === "chat" ? "flex" : "hidden"
            } lg:flex w-full lg:w-[380px] xl:w-[440px] 2xl:w-[480px] shrink-0 flex-col rounded-none border bg-white shadow-none overflow-hidden h-full relative transition-all ${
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
              <div className="h-9 w-9 rounded-full bg-slate-100 p-1 flex items-center justify-center shrink-0 border border-slate-200 overflow-hidden">
                <Image
                  src="/chatbot-v2.png"
                  alt="AI Clinical Tutor"
                  width={28}
                  height={28}
                  className="object-contain"
                />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <h3 className="text-sm font-bold text-slate-900">AI Cố vấn Học tập</h3>
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                </div>
                <p className="text-[11px] text-slate-500">
                  Giải đáp tri thức y khoa &amp; Hướng dẫn học tập
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowSessionDropdown((prev) => !prev)}
                  className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer rounded flex items-center gap-1"
                  title="Lịch sử các phiên tư vấn"
                >
                  <History className="h-4 w-4" />
                  <ChevronDown className="h-3 w-3 text-slate-400" />
                </button>

                {showSessionDropdown && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setShowSessionDropdown(false)}
                    />
                    <div className="absolute -right-14 top-full mt-2 w-72 sm:w-80 max-w-[calc(100vw-2rem)] bg-white border border-slate-200 shadow-2xl z-50 max-h-[460px] overflow-y-auto rounded-xl">
                      <div className="p-3.5 border-b border-slate-100 bg-slate-50/80 text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center justify-between sticky top-0 bg-white/95 backdrop-blur-xs z-10">
                        <span>Phiên tư vấn gần đây</span>
                        <span className="text-[11px] text-slate-400 font-normal lowercase">{sessionList.length} phiên</span>
                      </div>
                      {sessionList.length === 0 ? (
                        <div className="p-6 text-sm text-slate-400 text-center">Chưa có phiên lưu trữ</div>
                      ) : (
                        sessionList.map((s) => (
                          <div
                            key={s.id}
                            onClick={() => handleSelectSession(s.id)}
                            className={`group w-full text-left px-4 py-3.5 text-sm border-b border-slate-100/70 hover:bg-slate-50/90 transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                              s.id === sessionId ? "bg-blue-50/90 text-blue-900 font-semibold" : "text-slate-700"
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              <MessageSquare className="h-4.5 w-4.5 shrink-0 text-slate-400" />
                              <div className="min-w-0 flex-1">
                                {editingSessionId === s.id ? (
                                  <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                                    <input
                                      type="text"
                                      value={editingTitle}
                                      onChange={(e) => setEditingTitle(e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === "Enter") handleSaveRename(e as any, s.id);
                                        if (e.key === "Escape") setEditingSessionId(null);
                                      }}
                                      autoFocus
                                      className="w-full text-sm px-2.5 py-1.5 border border-blue-400 rounded-lg bg-white text-slate-900 focus:outline-hidden"
                                    />
                                    <button
                                      type="button"
                                      onClick={(e) => handleSaveRename(e, s.id)}
                                      className="p-1.5 hover:text-emerald-600 cursor-pointer rounded hover:bg-slate-100"
                                      title="Lưu tên"
                                    >
                                      <Check className="h-4 w-4" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setEditingSessionId(null);
                                      }}
                                      className="p-1.5 hover:text-rose-600 cursor-pointer rounded hover:bg-slate-100"
                                      title="Hủy"
                                    >
                                      <X className="h-4 w-4" />
                                    </button>
                                  </div>
                                ) : (
                                  <>
                                    <p className="truncate text-[14px] font-medium leading-snug">{s.title || "Tư vấn lâm sàng"}</p>
                                    <span className="text-[12px] text-slate-400 block mt-1">
                                      {new Date(s.updated_at || s.created_at).toLocaleDateString("vi-VN")}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>

                            {editingSessionId !== s.id && (
                              <div className="flex items-center gap-1.5 opacity-80 group-hover:opacity-100 transition-opacity">
                                <button
                                  type="button"
                                  onClick={(e) => handleStartRename(e, s)}
                                  className="p-1.5 text-slate-400 hover:text-blue-600 transition-colors cursor-pointer rounded-md hover:bg-slate-200"
                                  title="Đổi tên phiên"
                                >
                                  <Edit2 className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => handleOpenDeleteDialog(e, s.id)}
                                  className="p-1.5 text-slate-400 hover:text-rose-600 transition-colors cursor-pointer rounded-md hover:bg-slate-200"
                                  title="Xóa phiên"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={handleResetConversation}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer rounded"
                title="Tạo cuộc trò chuyện mới"
              >
                <Plus className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => setChatbotCollapsed(true)}
                className="p-1.5 text-slate-400 hover:text-[#0A3268] hover:bg-slate-100 transition-colors cursor-pointer rounded hidden lg:inline-flex"
                title="Thu gọn khung chat"
              >
                <PanelLeftClose className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 p-3.5 sm:p-4 overflow-y-auto overflow-x-hidden space-y-4 bg-slate-50/50">
            {loadingHistory ? (
              <div className="h-full flex items-center justify-center">
                <div className="flex items-center gap-1.5 py-1 px-1">
                  <span className="w-2 h-2 rounded-full bg-slate-400 animate-bounce [animation-delay:-0.3s]" />
                  <span className="w-2 h-2 rounded-full bg-slate-400 animate-bounce [animation-delay:-0.15s]" />
                  <span className="w-2 h-2 rounded-full bg-slate-400 animate-bounce" />
                </div>
              </div>
            ) : (
              messages.map((m, idx) => {
                return (
                  <div key={m.id || idx} className="space-y-1">
                    {m.time && (
                      <div className="text-center text-[11px] text-slate-400 font-medium py-0.5">
                        {m.time}
                      </div>
                    )}
                    <div
                      className={`flex items-start gap-2.5 min-w-0 ${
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
                        className={`p-3.5 max-w-[90%] min-w-0 overflow-hidden break-words [overflow-wrap:anywhere] text-sm leading-relaxed space-y-2 shadow-xs ${
                          m.sender === "user"
                            ? "bg-[#0A3268] text-white font-normal rounded-2xl rounded-tr-xs"
                            : "bg-white text-slate-800 border border-slate-200/90 rounded-2xl rounded-tl-xs"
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
                          m.text ? (
                            <>
                              {renderFormattedMessage(m.text)}
                              {Array.isArray(m.databaseChunks) && m.databaseChunks.length > 0 && (() => {
                                const uniqueSources: DatabaseChunkCitation[] = [];
                                const seenUrl = new Set<string>();
                                for (const ch of m.databaseChunks) {
                                  const key = ch.source_url || ch.document_title;
                                  if (key && !seenUrl.has(key)) {
                                    seenUrl.add(key);
                                    uniqueSources.push(ch);
                                  }
                                }
                                if (uniqueSources.length === 0) return null;
                                return (
                                  <div className="pt-2 mt-2 border-t border-slate-100 flex flex-wrap gap-1.5 min-w-0">
                                    {uniqueSources.slice(0, 4).map((ch, sIdx) => {
                                      const href =
                                        ch.source_url ||
                                        `/tai-lieu?q=${encodeURIComponent(ch.document_title || "")}`;
                                      return (
                                        <Link
                                          key={ch.chunk_id || sIdx}
                                          href={href}
                                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-blue-50/80 text-[#0A3268] border border-blue-200/80 rounded-lg hover:bg-blue-100 transition-colors max-w-full min-w-0"
                                        >
                                          <span className="truncate">{ch.document_title}</span>
                                          <ArrowUpRight className="h-3 w-3 shrink-0 opacity-70" />
                                        </Link>
                                      );
                                    })}
                                  </div>
                                );
                              })()}
                            </>
                          ) : (
                            <div className="flex items-center gap-2 py-1 px-0.5 text-xs text-slate-500">
                              <div className="flex items-center gap-1 shrink-0">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#0A3268]/60 animate-bounce [animation-delay:-0.3s]" />
                                <span className="w-1.5 h-1.5 rounded-full bg-[#0A3268]/60 animate-bounce [animation-delay:-0.15s]" />
                                <span className="w-1.5 h-1.5 rounded-full bg-[#0A3268]/60 animate-bounce" />
                              </div>
                              {streamingStatus && <span className="truncate">{streamingStatus}</span>}
                            </div>
                          )
                        ) : (
                          <p className="whitespace-pre-wrap">{m.text}</p>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}

            {!loadingHistory && !isExecuting && messages.length === 1 && (
              <div className="pt-1 pl-9 flex flex-wrap gap-1.5">
                {[
                  "Tiến độ hiện tại và bài nên học tiếp theo?",
                  "Chương trình học & giáo trình hiện có?",
                  "Động mạch nách có những nhánh bên nào?",
                ].map((promptText) => (
                  <button
                    key={promptText}
                    type="button"
                    onClick={() => setInputMessage(promptText)}
                    className="text-left text-xs px-2.5 py-1.5 bg-white hover:bg-blue-50 text-slate-700 hover:text-[#0A3268] border border-slate-200 hover:border-blue-300 rounded-lg transition-colors cursor-pointer"
                  >
                    {promptText}
                  </button>
                ))}
              </div>
            )}

            <div ref={chatEndRef} />
          </div>

          <div className="p-3 bg-white border-t border-slate-100">
            {selectedImage && (
              <div className="relative inline-block border border-slate-200 bg-slate-50 p-1 mb-2 rounded-lg">
                <img
                  src={selectedImage}
                  alt="Ảnh ca bệnh"
                  className="h-14 w-14 object-cover rounded-md"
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

            <form
              onSubmit={handleSendMessage}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-full border bg-slate-50/70 transition-all ${
                isListening
                  ? "border-red-400 bg-red-50/30 ring-2 ring-red-400/20"
                  : "border-slate-200 focus-within:border-slate-400 focus-within:bg-white focus-within:shadow-sm"
              }`}
            >
              <input
                type="text"
                value={inputMessage}
                disabled={isExecuting}
                onChange={(e) => setInputMessage(e.target.value)}
                placeholder={
                  selectedImage
                    ? "Nhập câu hỏi hoặc mô tả cho hình ảnh..."
                    : "Hỏi AI Cố vấn học tập..."
                }
                className="flex-1 bg-transparent text-xs sm:text-sm text-slate-800 placeholder:text-xs sm:placeholder:text-sm placeholder-slate-400 focus:outline-none disabled:text-slate-400"
              />

              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setShowModeDropdown((prev) => !prev)}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer border ${
                    advisorMode === "reasoning"
                      ? "bg-blue-50/80 border-blue-200 text-blue-700"
                      : "bg-white border-slate-200/90 text-slate-600 hover:bg-slate-100/70"
                  }`}
                >
                  {advisorMode === "reasoning" ? (
                    <>
                      <Brain className="h-3.5 w-3.5 text-blue-600" />
                      <span>Suy luận</span>
                    </>
                  ) : (
                    <>
                      <Zap className="h-3.5 w-3.5 text-amber-500 fill-amber-500" />
                      <span>Nhanh</span>
                    </>
                  )}
                  <ChevronDown className="h-3 w-3 text-slate-400" />
                </button>

                {showModeDropdown && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setShowModeDropdown(false)}
                    />
                    <div className="absolute right-0 bottom-full mb-2 w-60 bg-white rounded-xl shadow-lg border border-slate-200/90 py-1.5 z-50 animate-in fade-in zoom-in-95 duration-100">
                      <button
                        type="button"
                        onClick={() => {
                          setAdvisorMode("fast");
                          setShowModeDropdown(false);
                        }}
                        className={`w-full text-left px-3.5 py-2.5 flex items-start gap-2.5 hover:bg-slate-50 transition-colors cursor-pointer ${
                          advisorMode === "fast" ? "bg-slate-50/80" : ""
                        }`}
                      >
                        <Zap className="h-4 w-4 text-amber-500 fill-amber-500 mt-0.5 shrink-0" />
                        <div>
                          <div className="text-xs font-semibold text-slate-800">Nhanh</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">Giải đáp ngay thắc mắc thường gặp</div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setAdvisorMode("reasoning");
                          setShowModeDropdown(false);
                        }}
                        className={`w-full text-left px-3.5 py-2.5 flex items-start gap-2.5 hover:bg-slate-50 transition-colors cursor-pointer ${
                          advisorMode === "reasoning" ? "bg-slate-50/80" : ""
                        }`}
                      >
                        <Brain className="h-4 w-4 text-blue-600 mt-0.5 shrink-0" />
                        <div>
                          <div className="text-xs font-semibold text-slate-800">Suy luận</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">Phân tích kỹ lưỡng, suy nghĩ từng bước</div>
                        </div>
                      </button>
                    </div>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isExecuting}
                className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-200/60 rounded-full transition-colors cursor-pointer shrink-0 disabled:opacity-40"
                title="Tải ảnh lâm sàng (X-quang, CT, giải phẫu...)"
              >
                <ImageIcon className="h-4.5 w-4.5" />
              </button>

              <button
                type="button"
                onClick={toggleVoiceInput}
                disabled={isExecuting}
                className={`p-1.5 rounded-full transition-colors cursor-pointer shrink-0 disabled:opacity-40 ${
                  isListening
                    ? "bg-red-100 text-red-600 animate-pulse hover:bg-red-200"
                    : "text-slate-500 hover:text-slate-800 hover:bg-slate-200/60"
                }`}
                title={isListening ? "Đang ghi âm (nhấn để dừng)" : "Nói để nhập"}
              >
                {isListening ? <MicOff className="h-4.5 w-4.5" /> : <Mic className="h-4.5 w-4.5" />}
              </button>

              <button
                type="submit"
                disabled={(!inputMessage.trim() && !selectedImage) || isExecuting}
                className="h-8 w-8 flex items-center justify-center rounded-full bg-[#0A3268] text-white hover:bg-blue-800 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer shrink-0 shadow-xs"
                title="Gửi câu hỏi"
              >
                {isExecuting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              </button>
            </form>

            <div className="mt-2 flex items-center justify-center gap-1.5 text-[10px] text-slate-400">
              <AlertTriangle className="h-3 w-3 text-amber-500 shrink-0" />
              <span>
                vMedTAS AI đóng vai trò cố vấn hỗ trợ học tập, không thay thế cho quyết định chẩn đoán lâm sàng thực tế.
              </span>
            </div>
          </div>
        </div>
      )}

      <div className={`${
        mobileTab === "learning" ? "flex" : "hidden"
      } lg:flex flex-1 flex-col h-full border border-slate-200 bg-white overflow-hidden min-w-0`}>
          {nameError && <p role="alert" className="text-xs text-amber-700 p-2 shrink-0">{nameError}</p>}

          {(() => {
            const fwList = Array.isArray(profile?.framework_progress) ? profile.framework_progress : [];
            const hasAnyAssessed =
              hasSubmittedTest ||
              fwList.some((fw) =>
                (fw.domain_competencies || []).some((dom) =>
                  (dom.competencies || []).some(
                    (comp) =>
                      (comp.level !== null && comp.level !== undefined) ||
                      (Array.isArray((comp as any).topic_progress) &&
                        (comp as any).topic_progress.some((tp: any) => tp.level !== null && tp.level !== undefined))
                  )
                )
              );
            const showTabs = loadingProfile || hasAnyAssessed;

            return (
              <>
                {showTabs && (
                  <div className="flex border-b border-slate-200 bg-slate-50/70 shrink-0 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    <button
                      type="button"
                      onClick={() => setRightPanelTab("competency")}
                      className={`flex items-center gap-2 px-4 sm:px-5 py-3.5 text-xs sm:text-sm font-bold border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        rightPanelTab === "competency"
                          ? "border-[#0A3268] text-[#0A3268] bg-white -mb-px"
                          : "border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100/50"
                      }`}
                    >
                      <Layers className="w-4 h-4 text-[#0A3268]" />
                      <span>Ma trận năng lực</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setRightPanelTab("learning_path")}
                      className={`flex items-center gap-2 px-4 sm:px-5 py-3.5 text-xs sm:text-sm font-bold border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        rightPanelTab === "learning_path"
                          ? "border-[#0A3268] text-[#0A3268] bg-white -mb-px"
                          : "border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100/50"
                      }`}
                    >
                      <Compass className="w-4 h-4 text-[#0A3268]" />
                      <span>Lộ trình học tập</span>
                      {paths.length > 0 && (
                        <span className="px-1.5 py-0.2 text-[11px] font-mono bg-blue-100 text-[#0A3268] font-bold rounded-xs">
                          {paths.length}
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setRightPanelTab("curriculum_map")}
                      className={`flex items-center gap-2 px-4 sm:px-5 py-3.5 text-xs sm:text-sm font-bold border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        rightPanelTab === "curriculum_map"
                          ? "border-[#0A3268] text-[#0A3268] bg-white -mb-px"
                          : "border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100/50"
                      }`}
                    >
                      <MapIcon className="w-4 h-4 text-[#0A3268]" />
                      <span>Lộ trình tổng quan</span>
                    </button>
                  </div>
                )}

                <div className="flex-1 overflow-y-auto min-h-0 [scrollbar-width:thin] [scrollbar-color:#CBD5E1_transparent]">
                  {!showTabs || rightPanelTab === "competency" ? (
                    <AdvisorCompetencyProfile
                      profile={profile}
                      loading={loadingProfile}
                      error={profileError}
                      borderless
                    />
                  ) : rightPanelTab === "learning_path" ? (
                    <AdvisorLearningPathCard
                      steps={paths}
                      loading={loadingPaths}
                      error={pathError}
                      borderless
                    />
                  ) : (
                    <CurriculumVisualMap
                      roadmap={curriculumRoadmap}
                      loading={loadingCurriculum}
                      recommendedPaths={paths}
                      onGoToLearningPath={() => setRightPanelTab("learning_path")}
                    />
                  )}
                </div>
              </>
            );
          })()}
        </div>
      </div>

      <AlertDialog
        open={Boolean(deletingSessionId)}
        onOpenChange={(open) => {
          if (!open) setDeletingSessionId(null);
        }}
      >
        <AlertDialogContent className="max-w-md bg-white border border-slate-200">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base font-bold text-slate-900">
              Xóa phiên tư vấn
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-slate-500">
              Hành động này sẽ xóa vĩnh viễn phiên tư vấn này và toàn bộ lịch sử tin nhắn liên quan. Bạn có chắc chắn muốn tiếp tục?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel className="text-xs">Hủy</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDeleteSession}
              className="bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
            >
              Xác nhận xóa
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

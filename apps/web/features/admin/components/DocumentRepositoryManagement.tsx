"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
  TooltipProvider,
} from "@/components/ui/tooltip";
import { notifyAdminError, notifyAdminSuccess } from "../utils/admin-error";
import {
  Plus,
  Search,
  BookOpen,
  FileText,
  Download,
  Eye,
  Trash2,
  HardDrive,
  RefreshCw,
  Layers,
  Upload,
  X,
  Database,
  Calendar,
  CheckCircle2,
  AlertCircle,
  FileCode,
  Tag,
  Sparkles,
  Bot,
  Network,
  Clock,
  MoreHorizontal,
} from "lucide-react";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu";
import {
  DocumentCategory,
  DOCUMENT_CATEGORIES,
  KNOWLEDGE_SPACES,
  KnowledgeDocument,
} from "@/features/resources/types/document.types";
import {
  getKnowledgeDocuments,
  uploadKnowledgeDocument,
  deleteKnowledgeDocument,
  getDocumentDownloadUrl,
} from "@/features/resources/services/document.api";
import { fetchPublishedTopics } from "@/features/assessment/services/assessment.api";
import { KnowledgeTopicOption } from "@/features/assessment/types/assessment.types";

export function DocumentRepositoryManagement() {
  const [documents, setDocuments] = useState<KnowledgeDocument[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [spaceFilter, setSpaceFilter] = useState("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");

  const [showAddModal, setShowAddModal] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadSpaceId, setUploadSpaceId] = useState("ho-hap");
  const [uploadTitle, setUploadTitle] = useState("");
  const [uploadCategory, setUploadCategory] = useState<DocumentCategory>("GIAO_TRINH");
  const [uploadPublisher, setUploadPublisher] = useState("");
  const [uploadYear, setUploadYear] = useState(new Date().getFullYear().toString());
  const [uploadTopicCodes, setUploadTopicCodes] = useState<string[]>([]);
  const [availableTopics, setAvailableTopics] = useState<KnowledgeTopicOption[]>([]);
  const [isLoadingTopics, setIsLoadingTopics] = useState(false);
  const [topicSearchInput, setTopicSearchInput] = useState("");

  const [previewDoc, setPreviewDoc] = useState<KnowledgeDocument | null>(null);

  const [deletingDoc, setDeletingDoc] = useState<KnowledgeDocument | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const loadDocuments = useCallback(async () => {
    try {
      const data = await getKnowledgeDocuments();
      setDocuments(data);
    } catch (err) {
      notifyAdminError(err, "Không thể tải danh sách tài liệu");
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  useEffect(() => {
    async function loadTopics() {
      try {
        setIsLoadingTopics(true);
        const data = await fetchPublishedTopics();
        setAvailableTopics(data);
      } catch (err) {
        console.error("Lỗi tải danh mục topics:", err);
      } finally {
        setIsLoadingTopics(false);
      }
    }
    loadTopics();
  }, []);

  useEffect(() => {
    const hasPendingDocs = documents.some(
      (d) => d.status?.uploaded_minio && !d.status?.indexed_chatbot && !d.status?.error_message
    );
    if (!hasPendingDocs) return;

    const timer = setInterval(async () => {
      try {
        const fresh = await getKnowledgeDocuments();
        setDocuments(fresh);
      } catch {}
    }, 2500);

    return () => clearInterval(timer);
  }, [documents]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await loadDocuments();
  };

  const getDocId = (doc: KnowledgeDocument): string => {
    return String(doc.id || doc._id || "");
  };

  const filteredDocs = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return documents.filter((doc) => {
      const matchSearch =
        !q ||
        doc.title.toLowerCase().includes(q) ||
        (doc.publisher && doc.publisher.toLowerCase().includes(q)) ||
        doc.raw_file_name.toLowerCase().includes(q) ||
        doc.space_name.toLowerCase().includes(q);
      const matchSpace = spaceFilter === "ALL" || doc.space_id === spaceFilter;
      const matchCategory = categoryFilter === "ALL" || doc.category === categoryFilter;
      return matchSearch && matchSpace && matchCategory;
    });
  }, [documents, searchQuery, spaceFilter, categoryFilter]);

  const totalSizeMB = useMemo(() => {
    const totalBytes = documents.reduce((sum, d) => sum + (d.raw_file_size || 0), 0);
    return (totalBytes / (1024 * 1024)).toFixed(1);
  }, [documents]);

  const guidelineCount = useMemo(() => {
    return documents.filter((d) => d.category === "PHAC_DO").length;
  }, [documents]);

  const textbookCount = useMemo(() => {
    return documents.filter((d) => d.category === "GIAO_TRINH").length;
  }, [documents]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setUploadFile(file);
      if (!uploadTitle.trim()) {
        const nameWithoutExt = file.name.replace(/\.[^/.]+$/, "");
        setUploadTitle(nameWithoutExt);
      }
    }
  };

  const handleCreateDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile) {
      notifyAdminError("Vui lòng chọn tệp tin tài liệu (PDF, TXT, MD)");
      return;
    }
    if (!uploadTitle.trim()) {
      notifyAdminError("Vui lòng nhập tên tài liệu");
      return;
    }

    const selectedSpace = KNOWLEDGE_SPACES.find((s) => s.id === uploadSpaceId);
    const spaceName = selectedSpace ? selectedSpace.name : "Học liệu HMU";

    setIsUploading(true);
    try {
      await uploadKnowledgeDocument({
        file: uploadFile,
        space_id: uploadSpaceId,
        space_name: spaceName,
        title: uploadTitle.trim(),
        category: uploadCategory,
        publisher: uploadPublisher.trim() || undefined,
        year: uploadYear ? parseInt(uploadYear, 10) : undefined,
        topic_codes: uploadTopicCodes,
      });

      setShowAddModal(false);
      resetForm();
      notifyAdminSuccess("Tải lên tài liệu thành công");
      await loadDocuments();
    } catch (err) {
      notifyAdminError(err, "Tải lên tài liệu thất bại");
    } finally {
      setIsUploading(false);
    }
  };

  const resetForm = () => {
    setUploadFile(null);
    setUploadTitle("");
    setUploadSpaceId("ho-hap");
    setUploadCategory("GIAO_TRINH");
    setUploadPublisher("");
    setUploadYear(new Date().getFullYear().toString());
    setUploadTopicCodes([]);
    setTopicSearchInput("");
  };

  const handleOpenPreview = (doc: KnowledgeDocument) => {
    setPreviewDoc(doc);
  };

  const confirmDelete = async () => {
    if (!deletingDoc) return;
    setIsDeleting(true);
    try {
      await deleteKnowledgeDocument(getDocId(deletingDoc));
      notifyAdminSuccess("Đã xóa tài liệu khỏi kho lưu trữ");
      setDocuments((prev) => prev.filter((d) => getDocId(d) !== getDocId(deletingDoc)));
      if (previewDoc && getDocId(previewDoc) === getDocId(deletingDoc)) {
        setPreviewDoc(null);
      }
      setDeletingDoc(null);
    } catch (err) {
      notifyAdminError(err, "Xóa tài liệu thất bại");
    } finally {
      setIsDeleting(false);
    }
  };

  const renderCategoryBadge = (category: DocumentCategory) => {
    switch (category) {
      case "PHAC_DO":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200/60">
            Phác đồ điều trị
          </span>
        );
      case "GIAO_TRINH":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200/60">
            Giáo trình ĐHYHN
          </span>
        );
      case "BANG_KIEM_OSCE":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-purple-50 text-purple-700 border border-purple-200/60">
            Bảng kiểm OSCE
          </span>
        );
      case "CA_BENH":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200/60">
            Hồ sơ ca bệnh
          </span>
        );
      case "BAI_BAO":
      default:
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-slate-50 text-slate-700 border border-slate-200/60">
            Bài báo & Khuyến cáo
          </span>
        );
    }
  };

  const formatFileSize = (bytes: number): string => {
    if (!bytes || bytes === 0) return "0 KB";
    const mb = bytes / (1024 * 1024);
    if (mb >= 1) return `${mb.toFixed(1)} MB`;
    return `${(bytes / 1024).toFixed(0)} KB`;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <span>Kho Học liệu & Hướng dẫn Thực hành Lâm sàng</span>
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Lưu trữ, chuẩn hóa học liệu y khoa, giáo trình đào tạo và phác đồ điều trị chuẩn
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="outline"
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="rounded-none h-11 px-3.5 border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`} />
            <span>Làm mới</span>
          </Button>

          <Button
            onClick={() => setShowAddModal(true)}
            className="bg-[#0A3268] hover:bg-blue-800 text-white rounded-none h-11 px-5 font-bold text-sm shadow-none gap-2 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Tải lên tài liệu PDF</span>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200/90 p-4.5 rounded-lg shadow-[0_1px_3px_rgba(0,0,0,0.04)] hover:shadow-md transition-shadow relative overflow-hidden group">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Tổng số tài liệu
            </span>
            <div className="w-9 h-9 rounded-md bg-blue-50 border border-blue-100 flex items-center justify-center text-[#0A3268] group-hover:scale-105 transition-transform">
              <BookOpen className="w-4.5 h-4.5" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-black text-slate-900 tracking-tight">
              {isLoading ? "..." : documents.length}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-2 flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
            <span>Tài liệu trong kho lưu trữ</span>
          </p>
        </div>

        <div className="bg-white border border-slate-200/90 p-4.5 rounded-lg shadow-[0_1px_3px_rgba(0,0,0,0.04)] hover:shadow-md transition-shadow relative overflow-hidden group">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Tổng dung lượng
            </span>
            <div className="w-9 h-9 rounded-md bg-teal-50 border border-teal-100 flex items-center justify-center text-teal-700 group-hover:scale-105 transition-transform">
              <HardDrive className="w-4.5 h-4.5" />
            </div>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-3xl font-black text-slate-900 tracking-tight">
              {isLoading ? "..." : totalSizeMB}
            </span>
            <span className="text-sm font-semibold text-slate-500">MB</span>
          </div>
          <p className="text-xs text-slate-400 mt-2 flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-teal-500" />
            <span>Dung lượng lưu trữ tệp gốc</span>
          </p>
        </div>

        <div className="bg-white border border-slate-200/90 p-4.5 rounded-lg shadow-[0_1px_3px_rgba(0,0,0,0.04)] hover:shadow-md transition-shadow relative overflow-hidden group">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Phác đồ điều trị
            </span>
            <div className="w-9 h-9 rounded-md bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-700 group-hover:scale-105 transition-transform">
              <FileText className="w-4.5 h-4.5" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-black text-slate-900 tracking-tight">
              {isLoading ? "..." : guidelineCount}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-2 flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            <span>Phác đồ chuẩn hóa Bộ Y tế</span>
          </p>
        </div>

        <div className="bg-white border border-slate-200/90 p-4.5 rounded-lg shadow-[0_1px_3px_rgba(0,0,0,0.04)] hover:shadow-md transition-shadow relative overflow-hidden group">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Giáo trình đào tạo
            </span>
            <div className="w-9 h-9 rounded-md bg-purple-50 border border-purple-100 flex items-center justify-center text-purple-700 group-hover:scale-105 transition-transform">
              <Layers className="w-4.5 h-4.5" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-black text-slate-900 tracking-tight">
              {isLoading ? "..." : textbookCount}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-2 flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-purple-500" />
            <span>Giảng dạy Đại học Y Hà Nội</span>
          </p>
        </div>
      </div>

      <Card className="rounded-none border-slate-200/80 bg-white shadow-xs p-4">
        <div className="flex flex-col lg:flex-row items-center gap-3">
          <div className="relative flex-1 w-full">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Tìm kiếm tài liệu theo tiêu đề, tác giả/nhà xuất bản, tên tệp tin..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10 h-10 rounded-none text-xs border-slate-200 focus-visible:ring-[#0A3268]"
            />
          </div>

          <div className="flex items-center gap-2 w-full lg:w-auto">
            <div className="w-full lg:w-56">
              <Select value={spaceFilter} onValueChange={(val) => setSpaceFilter(val || "ALL")}>
                <SelectTrigger className="h-10 rounded-none border-slate-200 text-xs font-medium bg-white">
                  <SelectValue placeholder="Chuyên khoa" />
                </SelectTrigger>
                <SelectContent className="rounded-none bg-white border border-slate-200">
                  <SelectItem value="ALL">Tất cả chuyên khoa</SelectItem>
                  {KNOWLEDGE_SPACES.map((space) => (
                    <SelectItem key={space.id} value={space.id}>
                      {space.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="w-full lg:w-52">
              <Select value={categoryFilter} onValueChange={(val) => setCategoryFilter(val || "ALL")}>
                <SelectTrigger className="h-10 rounded-none border-slate-200 text-xs font-medium bg-white">
                  <SelectValue placeholder="Loại tài liệu" />
                </SelectTrigger>
                <SelectContent className="rounded-none bg-white border border-slate-200">
                  {DOCUMENT_CATEGORIES.map((cat) => (
                    <SelectItem key={cat.key} value={cat.key}>
                      {cat.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
      </Card>

      <TooltipProvider delay={100}>
        <Card className="rounded-none border-slate-200 bg-white shadow-none overflow-hidden">
          <div className="overflow-x-auto">
            <Table className="w-full">
              <TableHeader className="bg-slate-50 border-b border-slate-200">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-12 text-center text-xs font-semibold text-slate-500 uppercase tracking-wider py-3 px-2">
                    STT
                  </TableHead>
                  <TableHead className="text-xs font-semibold text-slate-500 uppercase tracking-wider py-3 px-4">
                    Tên tài liệu &amp; Nguồn gốc xuất bản
                  </TableHead>
                  <TableHead className="w-40 text-center text-xs font-semibold text-slate-500 uppercase tracking-wider py-3 px-2">
                    Chuyên khoa
                  </TableHead>
                  <TableHead className="w-44 text-center text-xs font-semibold text-slate-500 uppercase tracking-wider py-3 px-2">
                    Phân loại
                  </TableHead>
                  <TableHead className="w-40 text-center text-xs font-semibold text-slate-500 uppercase tracking-wider py-3 px-2">
                    Trạng thái
                  </TableHead>
                  <TableHead className="w-28 text-center text-xs font-semibold text-slate-500 uppercase tracking-wider py-3 px-2">
                    Dung lượng
                  </TableHead>
                  <TableHead className="w-28 text-center text-xs font-semibold text-slate-500 uppercase tracking-wider py-3 px-2">
                    Ngày tải lên
                  </TableHead>
                  <TableHead className="w-16 text-center text-xs font-semibold text-slate-500 uppercase tracking-wider py-3 px-2">
                    Thao tác
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-slate-100">
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center py-12 text-xs text-slate-500">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <RefreshCw className="h-6 w-6 animate-spin text-[#0A3268]" />
                        <span>Đang tải danh sách tài liệu từ cơ sở dữ liệu...</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : filteredDocs.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center py-12 text-xs text-slate-500">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <BookOpen className="h-8 w-8 text-slate-300" />
                        <p className="font-semibold text-slate-700 text-sm">Chưa có tài liệu nào phù hợp</p>
                        <p className="text-slate-400">
                          {searchQuery || spaceFilter !== "ALL" || categoryFilter !== "ALL"
                            ? "Thử thay đổi bộ lọc hoặc từ khóa tìm kiếm"
                            : "Bấm 'Tải lên tài liệu PDF' để đưa học liệu đầu tiên vào kho"}
                        </p>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredDocs.map((doc, idx) => {
                    const docId = getDocId(doc);
                    return (
                      <TableRow key={docId} className="hover:bg-slate-50/70 transition-colors">
                        <TableCell className="w-12 text-center align-middle py-3 px-2 text-xs font-semibold text-slate-600 font-mono">
                          {idx + 1}
                        </TableCell>
                        <TableCell className="align-middle py-3 px-4">
                          <div className="space-y-1">
                            <p className="text-sm font-semibold text-slate-900 leading-snug break-words">
                              {doc.title}
                            </p>
                            <div className="flex items-center gap-2 text-xs text-slate-500 flex-wrap">
                              {doc.publisher && <span>{doc.publisher}</span>}
                              {doc.year && <span className="font-mono">({doc.year})</span>}
                              <span className="text-slate-300">•</span>
                              <span className="font-mono text-[11px] text-slate-400 truncate max-w-xs">
                                {doc.raw_file_name}
                              </span>
                            </div>
                            {doc.topic_codes && doc.topic_codes.length > 0 && (
                              <div className="flex items-center gap-1 flex-wrap pt-0.5">
                                {doc.topic_codes.slice(0, 3).map((code) => (
                                  <span
                                    key={code}
                                    className="px-1.5 py-0.2 bg-blue-50 text-blue-700 border border-blue-100 text-[10px] font-mono rounded-xs font-semibold"
                                  >
                                    {code}
                                  </span>
                                ))}
                                {doc.topic_codes.length > 3 && (
                                  <span className="text-[10px] text-slate-400">
                                    +{doc.topic_codes.length - 3} chủ đề
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="w-40 text-center align-middle py-3 px-2">
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs text-slate-700 bg-slate-100 font-medium">
                            {doc.space_name}
                          </span>
                        </TableCell>
                        <TableCell className="w-44 text-center align-middle py-3 px-2">
                          {renderCategoryBadge(doc.category)}
                        </TableCell>
                        <TableCell className="w-40 text-center align-middle py-3 px-2">
                          {doc.status?.error_message ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-rose-50 text-rose-700 border border-rose-200">
                              <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                              <span>Lỗi xử lý</span>
                            </span>
                          ) : doc.status?.indexed_chatbot ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                              <span>Đã sẵn sàng</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200">
                              <RefreshCw className="h-3 w-3 animate-spin text-amber-600" />
                              <span>Đang xử lý</span>
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="w-28 text-center align-middle py-3 px-2 font-mono text-xs text-slate-600">
                          {formatFileSize(doc.raw_file_size)}
                        </TableCell>
                        <TableCell className="w-28 text-center align-middle py-3 px-2 font-mono text-xs text-slate-500">
                          {doc.created_at ? new Date(doc.created_at).toLocaleDateString("vi-VN") : "—"}
                        </TableCell>
                        <TableCell
                          className="w-16 text-center align-middle py-3 px-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <DropdownMenu>
                            <DropdownMenuTrigger
                              render={
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-none cursor-pointer"
                                  aria-label="Tùy chọn thao tác"
                                >
                                  <MoreHorizontal className="h-4 w-4" />
                                </Button>
                              }
                            />
                            <DropdownMenuContent align="end" className="w-44 rounded-none border border-slate-200 shadow-md">
                              <DropdownMenuItem
                                className="cursor-pointer text-xs flex items-center gap-2 py-2"
                                onClick={() => handleOpenPreview(doc)}
                              >
                                <Eye className="h-3.5 w-3.5 text-slate-500" />
                                <span>Xem chi tiết</span>
                              </DropdownMenuItem>

                              <DropdownMenuItem
                                className="cursor-pointer text-xs flex items-center gap-2 py-2"
                                onClick={() => window.open(getDocumentDownloadUrl(docId), "_blank")}
                              >
                                <Download className="h-3.5 w-3.5 text-slate-500" />
                                <span>Tải tệp tin gốc</span>
                              </DropdownMenuItem>

                              <DropdownMenuItem
                                className="cursor-pointer text-xs flex items-center gap-2 py-2 text-rose-600 focus:text-rose-700"
                                onClick={() => setDeletingDoc(doc)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>Xóa tài liệu</span>
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>

          <div className="px-5 py-3.5 bg-slate-50/70 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600 font-medium">
            <span>
              Hiển thị <span className="font-bold text-slate-900">{filteredDocs.length}</span> trên tổng số{" "}
              <span className="font-bold text-slate-900">{documents.length}</span> tài liệu
            </span>
          </div>
        </Card>
      </TooltipProvider>

      <Dialog open={previewDoc !== null} onOpenChange={(open) => !open && setPreviewDoc(null)}>
        <DialogContent className="sm:max-w-2xl w-[95vw] rounded-none border border-slate-200 p-6 sm:p-7 bg-white shadow-xl">
          <DialogHeader className="border-b border-slate-100 pb-3.5 pr-8">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <BookOpen className="h-5 w-5 text-[#0A3268]" />
                <DialogTitle className="text-base font-bold text-slate-900">
                  Thông tin tài liệu
                </DialogTitle>
              </div>
              {previewDoc && renderCategoryBadge(previewDoc.category)}
            </div>
          </DialogHeader>

          {previewDoc && (
            <div className="py-4 space-y-5">
              <div>
                <h4 className="text-base font-bold text-slate-900 leading-snug">{previewDoc.title}</h4>
                <p className="text-xs text-slate-500 mt-1 font-mono">{previewDoc.raw_file_name}</p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 p-4 bg-slate-50 border border-slate-200/80 text-xs">
                <div className="space-y-1">
                  <span className="text-slate-400 block text-[11px] font-medium">Chuyên khoa</span>
                  <span className="font-semibold text-slate-800 block">{previewDoc.space_name}</span>
                </div>
                <div className="space-y-1">
                  <span className="text-slate-400 block text-[11px] font-medium">Đơn vị ban hành</span>
                  <span className="font-semibold text-slate-800 block">{previewDoc.publisher || "Chưa cập nhật"}</span>
                </div>
                <div className="space-y-1">
                  <span className="text-slate-400 block text-[11px] font-medium">Năm ban hành</span>
                  <span className="font-semibold text-slate-800 font-mono block">{previewDoc.year || "—"}</span>
                </div>
                <div className="space-y-1">
                  <span className="text-slate-400 block text-[11px] font-medium">Dung lượng tệp</span>
                  <span className="font-semibold text-slate-800 font-mono block">{formatFileSize(previewDoc.raw_file_size)}</span>
                </div>
                <div className="space-y-1">
                  <span className="text-slate-400 block text-[11px] font-medium">Ngày tải lên</span>
                  <span className="font-semibold text-slate-800 font-mono block">
                    {previewDoc.created_at ? new Date(previewDoc.created_at).toLocaleDateString("vi-VN") : "—"}
                  </span>
                </div>
                <div className="space-y-1">
                  <span className="text-slate-400 block text-[11px] font-medium">Định dạng gốc</span>
                  <span className="font-semibold text-slate-800 font-mono block uppercase">PDF Document</span>
                </div>
              </div>

              {previewDoc.topic_codes && previewDoc.topic_codes.length > 0 && (
                <div className="space-y-2 p-3 bg-blue-50/50 border border-blue-100 text-xs">
                  <span className="text-slate-500 block text-[11px] font-bold uppercase tracking-wider">
                    Chủ đề Kiến thức liên kết ({previewDoc.topic_codes.length})
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {previewDoc.topic_codes.map((code) => {
                      const topicItem = availableTopics.find((t) => t.code === code);
                      return (
                        <span
                          key={code}
                          className="inline-flex items-center gap-1 px-2 py-0.5 bg-white border border-blue-200 text-blue-900 text-xs rounded-xs font-medium"
                        >
                          <span className="font-mono font-bold text-[11px] text-blue-700">{code}:</span>
                          <span>{topicItem?.name || code}</span>
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Tiến trình xử lý & Tích hợp tri thức
                  </span>
                  <span className="text-[11px] text-slate-400 font-medium">3 bước đồng bộ</span>
                </div>

                <div className="border border-slate-200 divide-y divide-slate-100 bg-white">
                  <div className="p-3.5 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-700 shrink-0">
                        <Database className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900">1. Lưu trữ tệp gốc (Kho MinIO)</p>
                        <p className="text-[11px] text-slate-500 truncate">
                          Lưu trữ tệp PDF nguyên bản an toàn trên hệ thống Object Storage
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      <span>Đã tải lên</span>
                    </span>
                  </div>

                  <div className="p-3.5 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 bg-purple-50 border border-purple-100 flex items-center justify-center text-purple-700 shrink-0">
                        <Bot className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900">2. Chỉ mục hóa AI Chatbot (RAG Vector)</p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {previewDoc.status?.indexed_chatbot
                            ? "Đã trích xuất văn bản & nhúng vector, sẵn sàng để AI trích dẫn"
                            : "Đang xử lý cắt đoạn văn bản và nhúng tri thức vào cơ sở dữ liệu"}
                        </p>
                      </div>
                    </div>
                    {previewDoc.status?.indexed_chatbot ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        <span>Đã cập nhật</span>
                      </span>
                    ) : previewDoc.status?.error_message ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 shrink-0">
                        <AlertCircle className="h-3.5 w-3.5 text-rose-600" />
                        <span>Lỗi xử lý</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200 shrink-0">
                        <RefreshCw className="h-3 w-3 animate-spin text-amber-600" />
                        <span>Đang đồng bộ</span>
                      </span>
                    )}
                  </div>

                  <div className="p-3.5 flex items-center justify-between gap-4 bg-slate-50/40">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-600 shrink-0">
                        <Network className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-800">3. Đồ thị tri thức Y khoa (Knowledge Graph)</p>
                        <p className="text-[11px] text-slate-500 truncate">
                          Trích xuất thực thể lâm sàng và liên kết mạng lưới tri thức
                        </p>
                      </div>
                    </div>
                    {previewDoc.status?.synced_kg ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        <span>Đã cập nhật</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200 shrink-0">
                        <Clock className="h-3.5 w-3.5 text-slate-500" />
                        <span>Chờ tích hợp</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="pt-3 border-t border-slate-100 flex items-center justify-between sm:justify-between w-full">
            {previewDoc && (
              <a
                href={getDocumentDownloadUrl(getDocId(previewDoc))}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Tải tệp tin gốc</span>
              </a>
            )}

            <Button
              type="button"
              variant="outline"
              onClick={() => setPreviewDoc(null)}
              className="rounded-none text-xs h-8 px-4 cursor-pointer"
            >
              Đóng
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={deletingDoc !== null} onOpenChange={(open) => !open && setDeletingDoc(null)}>
        <DialogContent className="sm:max-w-md rounded-none border border-slate-200 p-6 bg-white shadow-xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900">Xác nhận xóa tài liệu</DialogTitle>
            <DialogDescription className="text-xs text-slate-600 pt-1">
              Bạn có chắc chắn muốn xóa tài liệu <strong className="text-slate-900">{deletingDoc?.title}</strong>? Thao tác này sẽ xóa vĩnh viễn tệp tin và toàn bộ nội dung liên quan khỏi hệ thống.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="pt-4 flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeletingDoc(null)}
              disabled={isDeleting}
              className="rounded-none text-xs h-9 px-4 cursor-pointer"
            >
              Hủy
            </Button>
            <Button
              type="button"
              onClick={confirmDelete}
              disabled={isDeleting}
              className="rounded-none text-xs h-9 px-4 bg-red-600 hover:bg-red-700 text-white font-bold cursor-pointer"
            >
              {isDeleting ? "Đang xóa..." : "Xác nhận xóa"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showAddModal} onOpenChange={(open) => !isUploading && setShowAddModal(open)}>
        <DialogContent className="sm:max-w-xl rounded-none border border-slate-200 p-6 sm:p-8 bg-white shadow-xl">
          <DialogHeader className="border-b border-slate-100 pb-3">
            <DialogTitle className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Upload className="h-5 w-5 text-[#0A3268]" />
              <span>Tải lên Tài liệu Y khoa mới</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Hệ thống tự động lưu trữ và chuẩn hóa nội dung phục vụ cố vấn học tập
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateDocument} className="space-y-4 pt-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-slate-700">Tệp tài liệu (PDF, TXT, MD) *</Label>
              <div className="border-2 border-dashed border-slate-200 p-4 text-center hover:border-blue-400 transition-colors bg-slate-50/50">
                <input
                  type="file"
                  id="doc-file-input"
                  accept=".pdf,.txt,.md"
                  required
                  onChange={handleFileChange}
                  className="hidden"
                />
                <label htmlFor="doc-file-input" className="cursor-pointer block">
                  {uploadFile ? (
                    <div className="space-y-1">
                      <FileText className="h-8 w-8 text-[#0A3268] mx-auto" />
                      <p className="text-xs font-bold text-slate-900">{uploadFile.name}</p>
                      <p className="text-[11px] text-slate-500 font-mono">
                        {(uploadFile.size / (1024 * 1024)).toFixed(2)} MB — Nhấp để thay đổi
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <Upload className="h-8 w-8 text-slate-400 mx-auto" />
                      <p className="text-xs font-medium text-slate-700">
                        Nhấp để chọn tệp hoặc kéo thả tệp PDF vào đây
                      </p>
                      <p className="text-[11px] text-slate-400">Dung lượng tối đa 50MB</p>
                    </div>
                  )}
                </label>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-slate-700">Tên tài liệu / Hướng dẫn điều trị *</Label>
              <Input
                required
                placeholder="VD: Hướng dẫn chẩn đoán và điều trị Bệnh phổi tắc nghẽn mạn tính..."
                value={uploadTitle}
                onChange={(e) => setUploadTitle(e.target.value)}
                className="rounded-none h-9 border-slate-200 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700">Chuyên khoa đào tạo *</Label>
                <Select value={uploadSpaceId} onValueChange={(val) => setUploadSpaceId(val || "ho-hap")}>
                  <SelectTrigger className="w-full rounded-none h-9 border-slate-200 text-xs bg-white">
                    <SelectValue placeholder="Chọn chuyên khoa" />
                  </SelectTrigger>
                  <SelectContent className="rounded-none bg-white border border-slate-200">
                    {KNOWLEDGE_SPACES.map((space) => (
                      <SelectItem key={space.id} value={space.id}>
                        {space.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700">Phân loại tài liệu *</Label>
                <Select
                  value={uploadCategory}
                  onValueChange={(val) => setUploadCategory((val as DocumentCategory) || "GIAO_TRINH")}
                >
                  <SelectTrigger className="w-full rounded-none h-9 border-slate-200 text-xs bg-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-none bg-white border border-slate-200">
                    <SelectItem value="PHAC_DO">Phác đồ điều trị</SelectItem>
                    <SelectItem value="GIAO_TRINH">Giáo trình ĐHYHN</SelectItem>
                    <SelectItem value="BANG_KIEM_OSCE">Bảng kiểm OSCE</SelectItem>
                    <SelectItem value="CA_BENH">Hồ sơ ca bệnh</SelectItem>
                    <SelectItem value="BAI_BAO">Bài báo &amp; Khuyến cáo</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700">Đơn vị ban hành / Tác giả</Label>
                <Input
                  placeholder="VD: Bộ Y tế / ĐH Y Hà Nội"
                  value={uploadPublisher}
                  onChange={(e) => setUploadPublisher(e.target.value)}
                  className="rounded-none h-9 border-slate-200 text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700">Năm ban hành</Label>
                <Input
                  type="number"
                  value={uploadYear}
                  onChange={(e) => setUploadYear(e.target.value)}
                  className="rounded-none h-9 border-slate-200 text-xs font-mono"
                />
              </div>
            </div>

            <div className="space-y-2 pt-1 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-bold text-slate-700">
                  Gắn nhãn Chủ đề Kiến thức đào tạo (Topic Code)
                </Label>
                <span className="text-[11px] text-slate-400">
                  {uploadTopicCodes.length > 0 ? `Đã chọn ${uploadTopicCodes.length} chủ đề` : "Tùy chọn"}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 leading-tight">
                Liên kết tài liệu với các chủ đề y khoa để hệ thống tự động trích xuất nội dung khi tạo bài giảng slide &amp; mô phỏng lâm sàng.
              </p>

              <div className="space-y-2">
                <Input
                  placeholder="Tìm chủ đề theo tên hoặc mã (vd: Hen, RESP-T0030, Gãy xương)..."
                  value={topicSearchInput}
                  onChange={(e) => setTopicSearchInput(e.target.value)}
                  className="rounded-none h-8 border-slate-200 text-xs bg-slate-50/50"
                />

                {uploadTopicCodes.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 p-2 bg-blue-50/50 border border-blue-100 rounded-none max-h-24 overflow-y-auto">
                    {uploadTopicCodes.map((code) => {
                      const topicItem = availableTopics.find((t) => t.code === code);
                      return (
                        <span
                          key={code}
                          className="inline-flex items-center gap-1 px-2 py-0.5 bg-white border border-blue-200 text-blue-900 rounded-xs text-[11px] font-medium shadow-2xs"
                        >
                          <span className="font-mono font-bold text-[10px] text-blue-700">{code}</span>
                          <span className="truncate max-w-[160px]">{topicItem?.name || code}</span>
                          <button
                            type="button"
                            onClick={() => setUploadTopicCodes((prev) => prev.filter((c) => c !== code))}
                            className="text-slate-400 hover:text-rose-600 cursor-pointer ml-0.5"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      );
                    })}
                  </div>
                )}

                <div className="max-h-36 overflow-y-auto border border-slate-200 bg-white p-1 divide-y divide-slate-100">
                  {isLoadingTopics ? (
                    <div className="p-3 text-center text-xs text-slate-400 flex items-center justify-center gap-1.5">
                      <RefreshCw className="h-3.5 w-3.5 animate-spin text-slate-400" />
                      <span>Đang nạp danh mục chủ đề...</span>
                    </div>
                  ) : availableTopics.length === 0 ? (
                    <div className="p-3 text-center text-xs text-slate-400">Không có dữ liệu chủ đề</div>
                  ) : (
                    availableTopics
                      .filter((t) => {
                        if (!topicSearchInput.trim()) return true;
                        const s = topicSearchInput.toLowerCase().trim();
                        return t.name.toLowerCase().includes(s) || t.code.toLowerCase().includes(s);
                      })
                      .slice(0, 30)
                      .map((topic) => {
                        const isSelected = uploadTopicCodes.includes(topic.code);
                        return (
                          <div
                            key={topic.code}
                            onClick={() => {
                              if (isSelected) {
                                setUploadTopicCodes((prev) => prev.filter((c) => c !== topic.code));
                              } else {
                                setUploadTopicCodes((prev) => [...prev, topic.code]);
                              }
                            }}
                            className={`p-1.5 px-2 text-xs flex items-center justify-between cursor-pointer transition-colors ${
                              isSelected ? "bg-blue-50 text-blue-900 font-semibold" : "hover:bg-slate-50 text-slate-700"
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-mono text-[11px] text-slate-500 bg-slate-100 px-1 py-0.2 rounded-xs shrink-0">
                                {topic.code}
                              </span>
                              <span className="truncate">{topic.name}</span>
                            </div>
                            {isSelected ? (
                              <CheckCircle2 className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                            ) : (
                              <Plus className="h-3.5 w-3.5 text-slate-300 hover:text-slate-600 shrink-0" />
                            )}
                          </div>
                        );
                      })
                  )}
                </div>
              </div>
            </div>

            <div className="p-3 bg-blue-50/70 border border-blue-100 text-xs text-blue-900 space-y-1">
              <div className="font-bold flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-blue-700" />
                <span>Quy trình xử lý sau khi tải lên:</span>
              </div>
              <ul className="list-disc pl-5 text-[11px] text-blue-800 space-y-0.5">
                <li>Lưu trữ an toàn tệp gốc vào kho dữ liệu</li>
                <li>Tự động chuẩn hóa nội dung văn bản phục vụ tra cứu</li>
                <li>Sẵn sàng kết nối với cố vấn học tập y khoa</li>
              </ul>
            </div>

            <DialogFooter className="pt-4 border-t border-slate-100 flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={isUploading}
                onClick={() => setShowAddModal(false)}
                className="rounded-none text-xs h-9 px-4 cursor-pointer"
              >
                Hủy bỏ
              </Button>
              <Button
                type="submit"
                disabled={isUploading || !uploadFile}
                className="rounded-none bg-[#0A3268] hover:bg-blue-800 text-white text-xs font-bold h-9 px-5 gap-2 cursor-pointer"
              >
                {isUploading ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    <span>Đang tải tệp lên...</span>
                  </>
                ) : (
                  <span>Tải lên và xử lý ngay</span>
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

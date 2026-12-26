"use client";


function renderInlineMarkdown(text: string) {
  const parts = text.split(/(\bhttps?:\/\/[^\s)]+|\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (!part) return null;
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={i} className="font-bold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <em key={i} className="italic text-slate-700">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code key={i} className="px-1.5 py-0.5 bg-slate-100 text-slate-800 text-xs font-mono border border-slate-200">
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
}

function renderMarkdownArticle(content: string) {
  const lines = content.split("\n");
  return (
    <div className="space-y-2 text-slate-800 leading-relaxed text-sm">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <div key={idx} className="h-1.5" />;
        }
        if (trimmed === "---" || trimmed === "***") {
          return <hr key={idx} className="my-3 border-slate-200" />;
        }
        if (trimmed.startsWith("# ")) {
          return (
            <h1 key={idx} className="text-lg font-bold text-slate-900 pt-3 pb-1.5 border-b border-slate-200">
              {renderInlineMarkdown(trimmed.replace(/^#\s+/, ""))}
            </h1>
          );
        }
        if (trimmed.startsWith("## ")) {
          return (
            <h2 key={idx} className="text-base font-bold text-slate-900 pt-2.5 pb-1 border-b border-slate-100">
              {renderInlineMarkdown(trimmed.replace(/^##\s+/, ""))}
            </h2>
          );
        }
        if (trimmed.startsWith("### ")) {
          return (
            <h3 key={idx} className="text-sm font-bold text-slate-900 pt-2 pb-0.5">
              {renderInlineMarkdown(trimmed.replace(/^###\s+/, ""))}
            </h3>
          );
        }
        if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
          const bullet = trimmed.replace(/^[-*]\s+/, "");
          const isNested = line.startsWith("  ") || line.startsWith("\t");
          return (
            <div key={idx} className={`flex items-start gap-2 ${isNested ? "pl-5" : "pl-1.5"}`}>
              <span className="text-[#0A3268] mt-1.5 text-[8px] shrink-0 font-bold">•</span>
              <div className="flex-1 text-slate-700">{renderInlineMarkdown(bullet)}</div>
            </div>
          );
        }
        return (
          <p key={idx} className="text-slate-700">
            {renderInlineMarkdown(line)}
          </p>
        );
      })}
    </div>
  );
}
import { useState, useMemo, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  Search,
  BookOpen,
  FileText,
  Download,
  Filter,
  Bookmark,
  RefreshCw,
  Eye,
  Copy,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  DocumentCategory,
  KnowledgeDocument,
} from "../types/document.types";
import {
  getKnowledgeDocuments,
  getDocumentDownloadUrl,
  fetchDocumentMarkdown,
  fetchDocumentBlob,
} from "../services/document.api";

interface DisplayDocument {
  id: string;
  title: string;
  category: DocumentCategory;
  categoryLabel: string;
  specialty: string;
  publisher: string;
  year: number;
  format: string;
  fileSize: string;
  downloads: number;
  description: string;
  tags: string[];
  isVerified: boolean;
  downloadUrl?: string;
  isRealDb?: boolean;
}

const CATEGORIES = [
  { key: "ALL", label: "Tất cả tài liệu" },
  { key: "PHAC_DO", label: "Phác đồ điều trị (Bộ Y tế)" },
  { key: "GIAO_TRINH", label: "Giáo trình & Sách đào tạo HMU" },
  { key: "BANG_KIEM_OSCE", label: "Bảng kiểm OSCE & Mini-CEX" },
  { key: "CA_BENH", label: "Hồ sơ ca bệnh lâm sàng mẫu" },
  { key: "BAI_BAO", label: "Khuyến cáo & Hướng dẫn quốc tế" },
];

const SPECIALTIES = [
  "Tất cả chuyên khoa",
  "Hô hấp",
  "Nội khoa",
  "Ngoại khoa",
  "Sản phụ khoa",
  "Nhi khoa",
  "Hồi sức cấp cứu",
  "Chẩn đoán hình ảnh",
  "Tim mạch",
];

const INITIAL_DOCUMENTS: DisplayDocument[] = [
  {
    id: "doc-init-1",
    title: "Hướng dẫn chẩn đoán và điều trị Suy tim cấp và mạn tính",
    category: "PHAC_DO",
    categoryLabel: "Phác đồ điều trị",
    specialty: "Nội khoa",
    publisher: "Bộ Y Tế (Ban hành theo QĐ 1895/QĐ-BYT)",
    year: 2024,
    format: "PDF",
    fileSize: "4.8 MB",
    downloads: 1240,
    description: "Cập nhật khuyến cáo chẩn đoán theo phân suất tống máu (HFrEF, HFmrEF, HFpEF), chỉ định 4 trụ cột điều trị suy tim và thuốc tăng co bóp cơ tim.",
    tags: ["Suy tim", "Tim mạch", "ESC 2023", "ARNI"],
    isVerified: true,
  },
  {
    id: "doc-init-2",
    title: "Bảng kiểm kỹ năng Khám Tim mạch lâm sàng chuẩn OSCE 10 trạm",
    category: "BANG_KIEM_OSCE",
    categoryLabel: "Bảng kiểm OSCE",
    specialty: "Nội khoa",
    publisher: "Bộ môn Nội tổng quát - ĐH Y Hà Nội",
    year: 2025,
    format: "PDF",
    fileSize: "1.2 MB",
    downloads: 2150,
    description: "Chi tiết các bước hỏi bệnh sử, nhìn - sờ - gõ - nghe mỏm tim, nhận biết các ổ van tim, tiếng T1, T2, rung tâm trương và thổi tâm thu.",
    tags: ["OSCE", "Bảng kiểm", "Khám tim"],
    isVerified: true,
  },
  {
    id: "doc-init-3",
    title: "Phác đồ Cấp cứu Sốc phản vệ và Phản ứng dị ứng nặng",
    category: "PHAC_DO",
    categoryLabel: "Phác đồ điều trị",
    specialty: "Hồi sức cấp cứu",
    publisher: "Thông tư 51/2017/TT-BYT",
    year: 2023,
    format: "PDF",
    fileSize: "2.1 MB",
    downloads: 3890,
    description: "Sơ đồ xử trí phản vệ 4 mức độ, liều dùng Adrenaline tiêm bắp theo cân nặng, theo dõi mạch, huyết áp và chống sốc tái diễn.",
    tags: ["Cấp cứu", "Sốc phản vệ", "Adrenaline"],
    isVerified: true,
  },
  {
    id: "doc-init-4",
    title: "Giáo trình Kỹ năng lâm sàng Ngoại khoa (Tập 1: Tiêu hóa & Bụng)",
    category: "GIAO_TRINH",
    categoryLabel: "Giáo trình HMU",
    specialty: "Ngoại khoa",
    publisher: "NXB Y học - Đại học Y Hà Nội",
    year: 2024,
    format: "PDF",
    fileSize: "28.5 MB",
    downloads: 1820,
    description: "Khám bụng ngoại khoa, các dấu hiệu phúc mạc (Blumberg, MacBurney, Murphy, Rovsing), xử trí viêm ruột thừa cấp, tắc ruột và thủng tạng rỗng.",
    tags: ["Ngoại tiêu hóa", "Bụng ngoại khoa"],
    isVerified: true,
  },
];

export function ResourcesView() {
  const searchParams = useSearchParams();
  const [documents, setDocuments] = useState<DisplayDocument[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState(searchParams?.get("q") || "");
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [selectedSpecialty, setSelectedSpecialty] = useState("Tất cả chuyên khoa");
  const [bookmarkedIds, setBookmarkedIds] = useState<string[]>([]);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    try {
      const saved = localStorage.getItem("hmu_bookmarked_doc_ids");
      if (saved) {
        setBookmarkedIds(JSON.parse(saved));
      }
    } catch {}
  }, []);
  const [showOnlyBookmarked, setShowOnlyBookmarked] = useState(false);

  const [previewDoc, setPreviewDoc] = useState<DisplayDocument | null>(null);
  const [markdownContent, setMarkdownContent] = useState("");
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [isLoadingMarkdown, setIsLoadingMarkdown] = useState(false);
  const [autoOpenedDocId, setAutoOpenedDocId] = useState<string | null>(null);

  useEffect(() => {
    const qParam = searchParams?.get("q");
    if (qParam) {
      setSearchQuery(qParam);
    }
  }, [searchParams]);

  useEffect(() => {
    async function loadData() {
      setIsLoading(true);
      try {
        const liveDocs = await getKnowledgeDocuments();
        if (liveDocs && liveDocs.length > 0) {
          const mapped: DisplayDocument[] = liveDocs.map((doc: KnowledgeDocument) => {
            const id = String(doc.id || doc._id);
            const mb = (doc.raw_file_size / (1024 * 1024)).toFixed(1);
            const categoryLabels: Record<DocumentCategory, string> = {
              PHAC_DO: "Phác đồ điều trị",
              GIAO_TRINH: "Giáo trình ĐHYHN",
              BANG_KIEM_OSCE: "Bảng kiểm OSCE",
              CA_BENH: "Hồ sơ ca bệnh",
              BAI_BAO: "Khuyến cáo quốc tế",
            };
            return {
              id,
              title: doc.title,
              category: doc.category,
              categoryLabel: categoryLabels[doc.category] || "Tài liệu Y khoa",
              specialty: doc.space_name || "Nội khoa",
              publisher: doc.publisher || "Trường Đại học Y Hà Nội",
              year: doc.year || new Date(doc.created_at).getFullYear(),
              format: "PDF",
              fileSize: `${mb} MB`,
              downloads: 12,
              description: `Tài liệu lưu trữ tại ${doc.space_name}. Đã chuẩn hóa nội dung phục vụ cố vấn học tập.`,
              tags: [doc.space_name, doc.category],
              isVerified: doc.status.uploaded_minio,
              downloadUrl: getDocumentDownloadUrl(id),
              isRealDb: true,
            };
          });
          setDocuments(mapped);
        } else {
          setDocuments([]);
        }
      } catch {
        setDocuments([]);
      } finally {
        setIsLoading(false);
      }
    }
    loadData();
  }, []);

  const toggleBookmark = (id: string, title?: string) => {
    setBookmarkedIds((prev) => {
      const isMarked = prev.includes(id);
      const updated = isMarked ? prev.filter((item) => item !== id) : [...prev, id];
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem("hmu_bookmarked_doc_ids", JSON.stringify(updated));
        } catch {}
      }
      if (isMarked) {
        toast.info(title ? `Đã bỏ đánh dấu: ${title}` : "Đã bỏ đánh dấu tài liệu");
      } else {
        toast.success(title ? `Đã lưu vào danh sách đánh dấu: ${title}` : "Đã đánh dấu tài liệu thành công");
      }
      return updated;
    });
  };

  const handleOpenPreview = async (doc: DisplayDocument) => {
    if (pdfBlobUrl) {
      URL.revokeObjectURL(pdfBlobUrl);
      setPdfBlobUrl(null);
    }
    setPreviewDoc(doc);
    setMarkdownContent("");
    setIsLoadingMarkdown(true);
    try {
      if (doc.isRealDb) {
        try {
          const blob = await fetchDocumentBlob(doc.id);
          const url = URL.createObjectURL(blob);
          setPdfBlobUrl(url);
        } catch {
          const content = await fetchDocumentMarkdown(doc.id);
          setMarkdownContent(content);
        }
      } else {
        setMarkdownContent(`# ${doc.title}\n\n**Đơn vị ban hành:** ${doc.publisher}\n**Năm:** ${doc.year}\n\n${doc.description}`);
      }
    } catch {
      setMarkdownContent("Tài liệu đang được xử lý trong nền, vui lòng quay lại sau ít giây...");
    } finally {
      setIsLoadingMarkdown(false);
    }
  };

  const handleClosePreview = () => {
    if (pdfBlobUrl) {
      URL.revokeObjectURL(pdfBlobUrl);
      setPdfBlobUrl(null);
    }
    setPreviewDoc(null);
  };

  const filteredDocs = useMemo(() => {
    return documents.filter((doc) => {
      const matchCategory =
        selectedCategory === "ALL" || doc.category === selectedCategory;
      const matchSpecialty =
        selectedSpecialty === "Tất cả chuyên khoa" ||
        doc.specialty.includes(selectedSpecialty) ||
        selectedSpecialty.includes(doc.specialty);
      const q = searchQuery.normalize("NFC").toLowerCase().trim();
      const titleNorm = doc.title.normalize("NFC").toLowerCase();
      const descNorm = doc.description.normalize("NFC").toLowerCase();
      const pubNorm = doc.publisher.normalize("NFC").toLowerCase();
      const matchSearch =
        !q ||
        titleNorm.includes(q) ||
        descNorm.includes(q) ||
        doc.tags.some((t) => t.normalize("NFC").toLowerCase().includes(q)) ||
        pubNorm.includes(q);

      const matchBookmark = !showOnlyBookmarked || bookmarkedIds.includes(doc.id);
      return matchCategory && matchSpecialty && matchSearch && matchBookmark;
    });
  }, [documents, searchQuery, selectedCategory, selectedSpecialty, showOnlyBookmarked, bookmarkedIds]);

  useEffect(() => {
    const docParam = searchParams?.get("doc");
    if (!docParam || isLoading || documents.length === 0 || autoOpenedDocId === docParam) {
      return;
    }
    const found = documents.find((d) => d.id === docParam);
    if (found) {
      setAutoOpenedDocId(docParam);
      handleOpenPreview(found);
    }
  }, [searchParams, documents, isLoading, autoOpenedDocId]);

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Kho Học liệu Y khoa
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Giáo trình, phác đồ điều trị của Bộ Y tế và tài liệu thực hành lâm sàng chuẩn hóa
          </p>
        </div>
      </div>

      <div className="border border-slate-200 bg-white p-4 space-y-4">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm theo tên phác đồ, chuyên đề, bảng kiểm OSCE, từ khóa..."
              className="w-full h-10 pl-10 pr-4 text-xs sm:text-sm bg-slate-50 border border-slate-200 focus:outline-none focus:border-[#0A3268] focus:bg-white transition-colors"
            />
          </div>

          <div className="flex items-center gap-2">
            <div className="relative shrink-0">
              <select
                value={selectedSpecialty}
                onChange={(e) => setSelectedSpecialty(e.target.value)}
                className="h-10 px-3.5 pr-8 text-xs sm:text-sm bg-slate-50 border border-slate-200 focus:outline-none focus:border-[#0A3268] focus:bg-white text-slate-800 cursor-pointer"
              >
                {SPECIALTIES.map((sp) => (
                  <option key={sp} value={sp}>
                    {sp}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={() => setShowOnlyBookmarked((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer mr-2 shrink-0 ${
              showOnlyBookmarked
                ? "bg-amber-500 text-white shadow-xs"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200"
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" fill={showOnlyBookmarked ? "currentColor" : "none"} />
            <span>Đã đánh dấu ({mounted ? bookmarkedIds.length : 0})</span>
          </button>
          <span className="text-xs font-semibold text-slate-500 mr-1 shrink-0 flex items-center gap-1">
            <Filter className="w-3.5 h-3.5" /> Phân loại:
          </span>
          {CATEGORIES.map((cat) => {
            const isActive = selectedCategory === cat.key;
            return (
              <button
                key={cat.key}
                onClick={() => setSelectedCategory(cat.key)}
                className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer border ${
                  isActive
                    ? "bg-[#0A3268] text-white border-[#0A3268]"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>
      </div>

      {isLoading ? (
        <div className="border border-slate-200 bg-white p-12 text-center space-y-3">
          <RefreshCw className="w-8 h-8 text-[#0A3268] animate-spin mx-auto" />
          <p className="text-xs text-slate-500">Đang đồng bộ dữ liệu tài liệu y khoa...</p>
        </div>
      ) : filteredDocs.length === 0 ? (
        <div className="border border-slate-200 bg-white p-12 text-center space-y-3">
          <FileText className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-sm font-semibold text-slate-700">
            Không tìm thấy tài liệu phù hợp
          </p>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            Thử thay đổi từ khóa tìm kiếm hoặc chọn phân loại tài liệu khác.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredDocs.map((doc) => {
            const isBookmarked = bookmarkedIds.includes(doc.id);

            return (
              <div
                key={doc.id}
                onClick={() => handleOpenPreview(doc)}
                className="border border-slate-200 bg-white p-5 flex flex-col justify-between hover:border-blue-300 transition-colors space-y-4 group cursor-pointer"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] font-semibold text-[#0A3268] bg-blue-50 border border-blue-200 px-2 py-0.5">
                        {doc.categoryLabel}
                      </span>
                      <span className="text-[11px] font-medium text-slate-600 bg-slate-100 px-2 py-0.5">
                        {doc.specialty}
                      </span>
                      <span className="text-[10px] font-mono text-slate-500 uppercase px-1.5 py-0.5 bg-slate-100 border border-slate-200">
                        {doc.format} • {doc.fileSize}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); toggleBookmark(doc.id, doc.title); }}
                      className={`p-1 transition-colors cursor-pointer ${
                        isBookmarked
                          ? "text-blue-700"
                          : "text-slate-300 hover:text-slate-500"
                      }`}
                      title={isBookmarked ? "Đã lưu tài liệu" : "Lưu tài liệu"}
                    >
                      <Bookmark
                        className="w-4 h-4"
                        fill={isBookmarked ? "currentColor" : "none"}
                      />
                    </button>
                  </div>

                  <h3 className="text-sm sm:text-base font-bold text-slate-900 group-hover:text-blue-900 transition-colors leading-snug">
                    {doc.title}
                  </h3>

                  <p className="text-xs text-slate-500 leading-relaxed line-clamp-2">
                    {doc.description}
                  </p>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {doc.tags.map((tag) => (
                      <span
                        key={tag}
                        className="text-[10px] text-slate-500 bg-slate-50 border border-slate-200/80 px-2 py-0.5"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3 text-xs">
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-[11px] text-slate-600 truncate font-medium">
                      {doc.publisher}
                    </p>
                    <p className="text-[10px] text-slate-400">
                      Năm ban hành: {doc.year}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={previewDoc !== null} onOpenChange={(open) => !open && handleClosePreview()}>
        <DialogContent className="sm:max-w-7xl w-[98vw] h-[95vh] flex flex-col rounded-none border border-slate-200 p-4 gap-2 bg-white shadow-2xl">
          <DialogHeader className="border-b border-slate-100 pb-2.5 pr-8">
            <div className="flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-[#0A3268]" />
              <DialogTitle className="text-base font-bold text-slate-900">
                {previewDoc?.title}
              </DialogTitle>
            </div>
            <DialogDescription className="text-xs text-slate-500 pt-1">
              {previewDoc?.publisher} ({previewDoc?.year}) — {previewDoc?.specialty}
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 min-h-0 w-full pt-1">
            {isLoadingMarkdown ? (
              <div className="flex flex-col items-center justify-center h-full text-xs text-slate-500 gap-2">
                <RefreshCw className="h-6 w-6 animate-spin text-[#0A3268]" />
                <span>Đang tải tài liệu PDF...</span>
              </div>
            ) : pdfBlobUrl ? (
              <div className="w-full h-full border border-slate-200 bg-slate-100 overflow-hidden">
                <iframe
                  src={`${pdfBlobUrl}#toolbar=0&navpanes=0&scrollbar=1`}
                  className="w-full h-full border-0"
                  title={previewDoc?.title || "Tài liệu PDF"}
                />
              </div>
            ) : (
              <div className="p-6 bg-slate-50 border border-slate-200 select-text h-full overflow-y-auto">
                {renderMarkdownArticle(markdownContent)}
              </div>
            )}
          </div>


        </DialogContent>
      </Dialog>
    </div>
  );
}

"use client";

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

  const [previewDoc, setPreviewDoc] = useState<DisplayDocument | null>(null);
  const [markdownContent, setMarkdownContent] = useState("");
  const [isLoadingMarkdown, setIsLoadingMarkdown] = useState(false);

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

  const toggleBookmark = (id: string) => {
    setBookmarkedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleOpenPreview = async (doc: DisplayDocument) => {
    setPreviewDoc(doc);
    setMarkdownContent("");
    setIsLoadingMarkdown(true);
    try {
      if (doc.isRealDb) {
        const content = await fetchDocumentMarkdown(doc.id);
        setMarkdownContent(content);
      } else {
        setMarkdownContent(`# ${doc.title}\n\n**Đơn vị ban hành:** ${doc.publisher}\n**Năm:** ${doc.year}\n\n${doc.description}`);
      }
    } catch {
      setMarkdownContent("Tài liệu đang được xử lý trong nền, vui lòng quay lại sau ít giây...");
    } finally {
      setIsLoadingMarkdown(false);
    }
  };

  const filteredDocs = useMemo(() => {
    return documents.filter((doc) => {
      const matchCategory =
        selectedCategory === "ALL" || doc.category === selectedCategory;
      const matchSpecialty =
        selectedSpecialty === "Tất cả chuyên khoa" ||
        doc.specialty.includes(selectedSpecialty) ||
        selectedSpecialty.includes(doc.specialty);
      const q = searchQuery.toLowerCase().trim();
      const matchSearch =
        !q ||
        doc.title.toLowerCase().includes(q) ||
        doc.description.toLowerCase().includes(q) ||
        doc.tags.some((t) => t.toLowerCase().includes(q)) ||
        doc.publisher.toLowerCase().includes(q);

      return matchCategory && matchSpecialty && matchSearch;
    });
  }, [documents, searchQuery, selectedCategory, selectedSpecialty]);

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
                className="border border-slate-200 bg-white p-5 flex flex-col justify-between hover:border-blue-300 transition-colors space-y-4 group"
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
                      onClick={() => toggleBookmark(doc.id)}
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

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenPreview(doc)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 text-slate-500" />
                      <span>Xem trước</span>
                    </button>

                    {doc.downloadUrl ? (
                      <a
                        href={doc.downloadUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0A3268] hover:bg-blue-800 text-white text-xs font-semibold transition-colors cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Tải về</span>
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => toast.success(`Bắt đầu tải xuống: ${doc.title}`)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0A3268] hover:bg-blue-800 text-white text-xs font-semibold transition-colors cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Tải về</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={previewDoc !== null} onOpenChange={(open) => !open && setPreviewDoc(null)}>
        <DialogContent className="sm:max-w-4xl w-[95vw] max-h-[85vh] flex flex-col rounded-none border border-slate-200 p-6 bg-white shadow-xl">
          <DialogHeader className="border-b border-slate-100 pb-3">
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

          <div className="flex-1 overflow-y-auto py-3">
            {isLoadingMarkdown ? (
              <div className="flex flex-col items-center justify-center py-20 text-xs text-slate-500 gap-2">
                <RefreshCw className="h-6 w-6 animate-spin text-[#0A3268]" />
                <span>Đang tải nội dung...</span>
              </div>
            ) : (
              <div className="p-4 bg-slate-50 border border-slate-200 font-mono text-xs text-slate-800 leading-relaxed whitespace-pre-wrap select-text max-h-[55vh] overflow-y-auto">
                {markdownContent}
              </div>
            )}
          </div>

          <DialogFooter className="pt-3 border-t border-slate-100 flex items-center justify-between w-full">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                navigator.clipboard.writeText(markdownContent);
                toast.success("Đã sao chép nội dung văn bản");
              }}
              disabled={!markdownContent || isLoadingMarkdown}
              className="rounded-none text-xs h-8 px-3 gap-1.5 cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>Sao chép</span>
            </Button>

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
    </div>
  );
}

"use client";

import { useState, useMemo } from "react";
import { toast } from "sonner";
import {
  Search,
  BookOpen,
  FileText,
  Download,
  ExternalLink,
  Filter,
  CheckCircle2,
  Bookmark,
  Calendar,
  Layers,
  Sparkles,
} from "lucide-react";

interface MedicalDocument {
  id: string;
  title: string;
  category: "PHAC_DO" | "GIAO_TRINH" | "CA_BENH" | "BANG_KIEM_OSCE" | "BAI_BAO";
  categoryLabel: string;
  specialty: string;
  publisher: string; // Đơn vị ban hành (Bộ Y Tế, HMU, BV Bạch Mai...)
  year: number;
  format: "PDF" | "DOCX" | "SLIDE";
  fileSize: string;
  downloads: number;
  description: string;
  tags: string[];
  isVerified: boolean;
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
  "Nội khoa",
  "Ngoại khoa",
  "Sản phụ khoa",
  "Nhi khoa",
  "Cấp cứu - Hồi sức",
  "Chẩn đoán hình ảnh",
];

const MOCK_DOCUMENTS: MedicalDocument[] = [
  {
    id: "doc-1",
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
    tags: ["Suy tim", "Tim mạch", "ESC 2023", "ARNI", "SGLT2i"],
    isVerified: true,
  },
  {
    id: "doc-2",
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
    tags: ["OSCE", "Bảng kiểm", "Khám tim", "Nội khoa cơ sở"],
    isVerified: true,
  },
  {
    id: "doc-3",
    title: "Phác đồ Cấp cứu Sốc phản vệ và Phản ứng dị ứng nặng",
    category: "PHAC_DO",
    categoryLabel: "Phác đồ điều trị",
    specialty: "Cấp cứu - Hồi sức",
    publisher: "Thông tư 51/2017/TT-BYT",
    year: 2023,
    format: "PDF",
    fileSize: "2.1 MB",
    downloads: 3890,
    description: "Sơ đồ xử trí phản vệ 4 mức độ độ, liều dùng Adrenaline tiêm bắp theo cân nặng, theo dõi mạch, huyết áp và chống sốc tái diễn.",
    tags: ["Cấp cứu", "Sốc phản vệ", "Adrenaline", "Phác đồ BYT"],
    isVerified: true,
  },
  {
    id: "doc-4",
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
    tags: ["Ngoại tiêu hóa", "Bụng ngoại khoa", "Khám bụng", "Viêm ruột thừa"],
    isVerified: true,
  },
  {
    id: "doc-5",
    title: "Bảng kiểm đánh giá năng lực lâm sàng trực tiếp Mini-CEX (8 tiêu chí)",
    category: "BANG_KIEM_OSCE",
    categoryLabel: "Bảng kiểm Mini-CEX",
    specialty: "Nội khoa",
    publisher: "Hội đồng Khảo thí Lâm sàng vMedTAS - HMU",
    year: 2026,
    format: "PDF",
    fileSize: "850 KB",
    downloads: 980,
    description: "Tiêu chuẩn chấm điểm trực tiếp của giảng viên: Khai thác bệnh sử, thăm khám thực thể, lập luận chẩn đoán, giao tiếp & tính chuyên nghiệp.",
    tags: ["Mini-CEX", "Lượng giá", "Khảo thí", "Nội trú"],
    isVerified: true,
  },
  {
    id: "doc-6",
    title: "Hướng dẫn thực hành diễn giải Khí máu động mạch (ABG) từ cơ bản đến phức tạp",
    category: "CA_BENH",
    categoryLabel: "Tài liệu thực hành",
    specialty: "Hồi sức cấp cứu",
    publisher: "Khoa Hồi sức tích cực - BV Bạch Mai",
    year: 2025,
    format: "PDF",
    fileSize: "5.4 MB",
    downloads: 1470,
    description: "Quy trình 6 bước đọc ABG, tính Anion Gap, delta gap, nhận diện toan kiềm hỗn hợp trên bệnh nhân COPD và đái tháo đường nhiễm toan ceton.",
    tags: ["Khí máu động mạch", "ABG", "Toan kiềm", "ICU"],
    isVerified: true,
  },
  {
    id: "doc-7",
    title: "Chẩn đoán hình ảnh X-quang và CT-Scanner lồng ngực thường gặp",
    category: "GIAO_TRINH",
    categoryLabel: "Giáo trình CĐHA",
    specialty: "Chẩn đoán hình ảnh",
    publisher: "Bộ môn Chẩn đoán hình ảnh - HMU",
    year: 2024,
    format: "SLIDE",
    fileSize: "42.0 MB",
    downloads: 1650,
    description: "Bộ atlas hình ảnh X-quang viêm phổi thùy, tràn dịch màng phổi, tràn khí màng phổi áp lực, xẹp phổi và dấu hiệu bóng tim lớn.",
    tags: ["X-quang", "CT lồng ngực", "Hô hấp", "CĐHA"],
    isVerified: true,
  },
  {
    id: "doc-8",
    title: "Hướng dẫn xử trí Sốt co giật lành tính và phức tạp ở trẻ em",
    category: "PHAC_DO",
    categoryLabel: "Phác đồ điều trị",
    specialty: "Nhi khoa",
    publisher: "Bệnh viện Nhi Trung ương",
    year: 2024,
    format: "DOCX",
    fileSize: "1.8 MB",
    downloads: 870,
    description: "Tiêu chuẩn phân biệt co giật do sốt đơn thuần và có tổn thương thần kinh, chỉ định chọc dò dịch não tủy và dùng Diazepam cắt cơn.",
    tags: ["Nhi khoa", "Sốt co giật", "Cấp cứu nhi", "Diazepam"],
    isVerified: true,
  },
];

export function ResourcesView() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [selectedSpecialty, setSelectedSpecialty] = useState("Tất cả chuyên khoa");
  const [bookmarkedIds, setBookmarkedIds] = useState<string[]>(["doc-2", "doc-3"]);

  const toggleBookmark = (id: string) => {
    setBookmarkedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const filteredDocs = useMemo(() => {
    return MOCK_DOCUMENTS.filter((doc) => {
      const matchCategory =
        selectedCategory === "ALL" || doc.category === selectedCategory;
      const matchSpecialty =
        selectedSpecialty === "Tất cả chuyên khoa" ||
        doc.specialty === selectedSpecialty;
      const matchSearch =
        searchQuery.trim() === "" ||
        doc.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        doc.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
        doc.tags.some((t) => t.toLowerCase().includes(searchQuery.toLowerCase())) ||
        doc.publisher.toLowerCase().includes(searchQuery.toLowerCase());

      return matchCategory && matchSpecialty && matchSearch;
    });
  }, [searchQuery, selectedCategory, selectedSpecialty]);

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-4">
      {/* Thanh công cụ tìm kiếm và bộ lọc */}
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

        {/* Danh mục tài liệu */}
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

      {/* Danh sách tài liệu */}
      {filteredDocs.length === 0 ? (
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
                  {/* Category & Badge */}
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

                  {/* Title */}
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 group-hover:text-blue-900 transition-colors leading-snug">
                    {doc.title}
                  </h3>

                  {/* Description */}
                  <p className="text-xs text-slate-500 leading-relaxed line-clamp-2">
                    {doc.description}
                  </p>

                  {/* Tags */}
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

                {/* Footer thông tin và nút tải */}
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3 text-xs">
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-[11px] text-slate-600 truncate font-medium">
                      {doc.publisher}
                    </p>
                    <p className="text-[10px] text-slate-400">
                      Năm: {doc.year} • {doc.downloads} lượt tải
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => toast.success(`Bắt đầu tải xuống: ${doc.title}`)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0A3268] hover:bg-blue-800 text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Tải về</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

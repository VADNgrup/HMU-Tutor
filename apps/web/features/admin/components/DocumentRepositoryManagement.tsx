"use client";

import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import { notifyAdminSuccess } from "../utils/admin-error";
import {
  Plus,
  Search,
  BookOpen,
  FileText,
  Download,
  Eye,
  ExternalLink,
  Trash2,
  HardDrive,
  CheckCircle2,
  RefreshCw,
  FolderArchive,
  Layers,
} from "lucide-react";

export interface MedicalDocumentItem {
  id: string;
  code: string;
  title: string;
  category: "GUIDELINE" | "PROTOCOL" | "TEXTBOOK" | "ATLAS" | "RESEARCH";
  specialty: string;
  specialty_code: string;
  file_format: "PDF" | "DOCX" | "EPUB";
  file_size_mb: number;
  author_or_publisher: string;
  publication_year: number;
  original_url: string;
  status: "ACTIVE" | "ARCHIVED";
  updated_at: string;
  summary: string;
  topics: string[];
}

const INITIAL_DOCUMENTS: MedicalDocumentItem[] = [
  {
    id: "doc-001",
    code: "DOC-BTS-NIV-2023",
    title: "BTS/ICS Guidelines for the Management of Hypercapnic Respiratory Failure",
    category: "GUIDELINE",
    specialty: "Hô hấp",
    specialty_code: "RESP",
    file_format: "PDF",
    file_size_mb: 8.4,
    author_or_publisher: "British Thoracic Society & Intensive Care Society",
    publication_year: 2023,
    original_url: "https://www.brit-thoracic.org.uk/quality-improvement/guidelines/hypercapnic-respiratory-failure/",
    status: "ACTIVE",
    updated_at: "2024-01-15",
    summary: "Hướng dẫn thực hành lâm sàng chi tiết về chỉ định, cài đặt áp lực IPAP/EPAP, điều chỉnh SpO2 mục tiêu 88-92% và tiêu chuẩn cai thở không xâm nhập ở người bệnh suy hô hấp tăng CO2 cấp.",
    topics: ["RESP-T0018", "RESP-T0017", "RESP-T0031"],
  },
  {
    id: "doc-002",
    code: "DOC-BYT-COPD-2023",
    title: "Hướng dẫn chẩn đoán và điều trị Bệnh phổi tắc nghẽn mạn tính (COPD)",
    category: "PROTOCOL",
    specialty: "Hô hấp",
    specialty_code: "RESP",
    file_format: "PDF",
    file_size_mb: 14.2,
    author_or_publisher: "Bộ Y tế Việt Nam (QĐ 2767/QĐ-BYT)",
    publication_year: 2023,
    original_url: "https://kcb.vn/van-ban/huong-dan-chan-doan-dieu-tri-benh-phoi-tac-nghen-man-tinh.html",
    status: "ACTIVE",
    updated_at: "2023-11-20",
    summary: "Phác đồ chuẩn hóa quốc gia về phân nhóm GOLD ABE, chiến lược điều trị duy trì LAMA/LABA/ICS, xử trí đợt cấp nặng tại khoa Cấp cứu và Hồi sức tích cực.",
    topics: ["RESP-T0018", "RESP-T0031", "RESP-T0028"],
  },
  {
    id: "doc-003",
    code: "DOC-GOLD-2024",
    title: "Global Strategy for the Diagnosis, Management, and Prevention of COPD (GOLD 2024 Report)",
    category: "GUIDELINE",
    specialty: "Hô hấp",
    specialty_code: "RESP",
    file_format: "PDF",
    file_size_mb: 22.8,
    author_or_publisher: "Global Initiative for Chronic Obstructive Lung Disease",
    publication_year: 2024,
    original_url: "https://goldcopd.org/2024-gold-report/",
    status: "ACTIVE",
    updated_at: "2024-02-01",
    summary: "Báo cáo chiến lược toàn cầu cập nhật định nghĩa COPD, tiêu chuẩn chức năng thông khí FEV1/FVC < 0.70 sau test giãn phế quản, vai trò của đếm bạch cầu ái toan máu.",
    topics: ["RESP-T0016", "RESP-T0018", "RESP-T0027"],
  },
  {
    id: "doc-004",
    code: "DOC-BYT-ASTHMA-2020",
    title: "Hướng dẫn chẩn đoán và điều trị Hen phế quản người lớn và trẻ em ≥ 12 tuổi",
    category: "PROTOCOL",
    specialty: "Hô hấp",
    specialty_code: "RESP",
    file_format: "PDF",
    file_size_mb: 9.6,
    author_or_publisher: "Bộ Y tế Việt Nam (QĐ 1851/QĐ-BYT)",
    publication_year: 2020,
    original_url: "https://kcb.vn/huong-dan-chan-doan-va-dieu-tri-hen-phe-quan-nguoi-lon-va-tre-em-tu-12-tuoi-tro-len.html",
    status: "ACTIVE",
    updated_at: "2023-08-10",
    summary: "Tài liệu chuyên môn chỉ đạo tuyến về phân bậc kiểm soát hen theo triệu chứng ban ngày/ban đêm, xử trí cơn hen phế quản cấp tại cơ sở y tế.",
    topics: ["RESP-T0030", "RESP-T0027", "RESP-T0016"],
  },
  {
    id: "doc-005",
    code: "DOC-GINA-2024",
    title: "Global Strategy for Asthma Management and Prevention (GINA 2024 Update)",
    category: "GUIDELINE",
    specialty: "Hô hấp",
    specialty_code: "RESP",
    file_format: "PDF",
    file_size_mb: 18.5,
    author_or_publisher: "Global Initiative for Asthma",
    publication_year: 2024,
    original_url: "https://ginasthma.org/gina-reports/",
    status: "ACTIVE",
    updated_at: "2024-05-12",
    summary: "Hướng dẫn GINA Track 1 (ICS-formoterol làm thuốc cắt cơn ưu tiên) và Track 2 (SABA cắt cơn thay thế), phác đồ kiểm soát hen nặng bằng thuốc sinh học kháng IL-5/IgE.",
    topics: ["RESP-T0030", "RESP-T0028"],
  },
  {
    id: "doc-006",
    code: "DOC-HMU-NOIBENHLY-T1",
    title: "Giáo trình Nội bệnh lý — Tập 1: Hô hấp, Tim mạch và Thận tiết niệu",
    category: "TEXTBOOK",
    specialty: "Nội khoa",
    specialty_code: "NOI",
    file_format: "PDF",
    file_size_mb: 45.0,
    author_or_publisher: "Bộ môn Nội tổng hợp — Trường Đại học Y Hà Nội",
    publication_year: 2022,
    original_url: "https://hmu.edu.vn/giao-trinh-noi-khoa-tap-1",
    status: "ACTIVE",
    updated_at: "2023-09-01",
    summary: "Giáo trình giảng dạy đại học và sau đại học chuẩn của Trường Đại học Y Hà Nội, cung cấp cơ sở sinh lý bệnh, triệu chứng học và hướng dẫn lâm sàng cho BSNT.",
    topics: ["RESP-T0006", "RESP-T0012", "RESP-T0016", "RESP-T0018"],
  },
  {
    id: "doc-007",
    code: "DOC-VNRS-CAP-2020",
    title: "Hướng dẫn chẩn đoán và điều trị Viêm phổi mắc phải cộng đồng ở người lớn",
    category: "GUIDELINE",
    specialty: "Hô hấp",
    specialty_code: "RESP",
    file_format: "PDF",
    file_size_mb: 11.2,
    author_or_publisher: "Hội Hô hấp Việt Nam (VNRS)",
    publication_year: 2020,
    original_url: "https://hoihohapvietnam.org/guideline-cap-adult",
    status: "ACTIVE",
    updated_at: "2023-04-18",
    summary: "Tiêu chuẩn chẩn đoán viêm phổi thùy, viêm phế quản phổi, phân tầng nguy cơ theo thang điểm CURB-65 / PSI và hướng dẫn lựa chọn kháng sinh kinh nghiệm đường uống và tĩnh mạch.",
    topics: ["RESP-T0006", "RESP-T0012"],
  },
  {
    id: "doc-008",
    code: "DOC-HARRISON-RESP-21",
    title: "Harrison's Principles of Internal Medicine: Part 9 - Respiratory Disorders",
    category: "TEXTBOOK",
    specialty: "Nội khoa",
    specialty_code: "NOI",
    file_format: "PDF",
    file_size_mb: 38.6,
    author_or_publisher: "McGraw-Hill Education (21st Edition)",
    publication_year: 2022,
    original_url: "https://accessmedicine.mhmedical.com/book.aspx?bookid=3095",
    status: "ACTIVE",
    updated_at: "2023-02-15",
    summary: "Tài liệu kinh điển y khoa quốc tế cung cấp nền tảng lý thuyết bệnh sinh sâu sắc về hội chứng suy hô hấp cấp (ARDS), bệnh phổi kẽ, thuyên tắc mạch phổi và khí phế thũng.",
    topics: ["RESP-T0017", "RESP-T0027", "RESP-T0028"],
  },
  {
    id: "doc-009",
    code: "DOC-HMU-ATLAS-XQ-CT",
    title: "Atlas X-quang và Cắt lớp vi tính lồng ngực trong bệnh học hô hấp",
    category: "ATLAS",
    specialty: "Chẩn đoán hình ảnh",
    specialty_code: "CDHA",
    file_format: "PDF",
    file_size_mb: 62.4,
    author_or_publisher: "Bộ môn Chẩn đoán hình ảnh — ĐHY Hà Nội",
    publication_year: 2023,
    original_url: "https://hmu.edu.vn/atlas-cdha-long-nguc",
    status: "ACTIVE",
    updated_at: "2024-03-05",
    summary: "Bộ tư liệu 500+ hình ảnh X-quang chuẩn và CT Scan ngực độ phân giải cao (HRCT) phân tích dấu hiệu đông đặc, kính mờ, bẫy khí, tràn dịch và tràn khí màng phổi.",
    topics: ["RESP-T0012", "RESP-T0006"],
  },
  {
    id: "doc-010",
    code: "DOC-BM-NIV-ICU-2022",
    title: "Quy trình kỹ thuật Thông khí nhân tạo không xâm nhập trong Hồi sức cấp cứu",
    category: "PROTOCOL",
    specialty: "Hồi sức cấp cứu",
    specialty_code: "ICU",
    file_format: "DOCX",
    file_size_mb: 3.8,
    author_or_publisher: "Trung tâm Hồi sức tích cực — Bệnh viện Bạch Mai",
    publication_year: 2022,
    original_url: "https://bachmai.gov.vn/quy-trinh-ky-thuat-niv-icu",
    status: "ACTIVE",
    updated_at: "2023-10-30",
    summary: "Quy trình thao tác chuẩn (SOP) cho bác sĩ lâm sàng khi lắp đặt giao diện mặt nạ oronasal, điều chỉnh máy thở BiPAP chế độ S/T, theo dõi biến chứng trướng bụng và loét tì đè.",
    topics: ["RESP-T0018", "RESP-T0031"],
  },
];

export function DocumentRepositoryManagement() {
  const [documents, setDocuments] = useState<MedicalDocumentItem[]>(INITIAL_DOCUMENTS);
  const [searchQuery, setSearchQuery] = useState("");
  const [specialtyFilter, setSpecialtyFilter] = useState("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [selectedDoc, setSelectedDoc] = useState<MedicalDocumentItem | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [formCode, setFormCode] = useState("");
  const [formTitle, setFormTitle] = useState("");
  const [formSpecialty, setFormSpecialty] = useState("Hô hấp");
  const [formCategory, setFormCategory] = useState<MedicalDocumentItem["category"]>("GUIDELINE");
  const [formFormat, setFormFormat] = useState<MedicalDocumentItem["file_format"]>("PDF");
  const [formSize, setFormSize] = useState("10.5");
  const [formAuthor, setFormAuthor] = useState("");
  const [formYear, setFormYear] = useState("2024");
  const [formUrl, setFormUrl] = useState("");
  const [formSummary, setFormSummary] = useState("");
  const [formTopics, setFormTopics] = useState("");

  const filteredDocs = documents.filter((doc) => {
    const q = searchQuery.toLowerCase();
    const matchSearch =
      doc.code.toLowerCase().includes(q) ||
      doc.title.toLowerCase().includes(q) ||
      doc.author_or_publisher.toLowerCase().includes(q) ||
      doc.summary.toLowerCase().includes(q);
    const matchSpecialty = specialtyFilter === "ALL" || doc.specialty_code === specialtyFilter;
    const matchCategory = categoryFilter === "ALL" || doc.category === categoryFilter;
    return matchSearch && matchSpecialty && matchCategory;
  });

  const totalSizeMB = documents.reduce((sum, d) => sum + d.file_size_mb, 0);
  const guidelineCount = documents.filter((d) => d.category === "GUIDELINE" || d.category === "PROTOCOL").length;
  const textbookCount = documents.filter((d) => d.category === "TEXTBOOK" || d.category === "ATLAS").length;

  const handleCreateDocument = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) return;

    const newDoc: MedicalDocumentItem = {
      id: `doc-${Date.now().toString().slice(-4)}`,
      code: formCode.trim() || `DOC-HMU-${Date.now().toString().slice(-4)}`,
      title: formTitle.trim(),
      category: formCategory,
      specialty: formSpecialty,
      specialty_code: formSpecialty === "Hô hấp" ? "RESP" : formSpecialty === "Nội khoa" ? "NOI" : "ICU",
      file_format: formFormat,
      file_size_mb: parseFloat(formSize) || 5.0,
      author_or_publisher: formAuthor.trim() || "Trường Đại học Y Hà Nội",
      publication_year: parseInt(formYear, 10) || 2024,
      original_url: formUrl.trim() || "https://hmu.edu.vn",
      status: "ACTIVE",
      updated_at: new Date().toISOString().slice(0, 10),
      summary: formSummary.trim(),
      topics: formTopics.split(",").map((t) => t.trim()).filter(Boolean),
    };

    setDocuments([newDoc, ...documents]);
    setShowAddModal(false);
    resetForm();
  };

  const resetForm = () => {
    setFormCode("");
    setFormTitle("");
    setFormSpecialty("Hô hấp");
    setFormCategory("GUIDELINE");
    setFormFormat("PDF");
    setFormSize("10.5");
    setFormAuthor("");
    setFormYear("2024");
    setFormUrl("");
    setFormSummary("");
    setFormTopics("");
  };

  const handleDelete = (id: string) => {
    setDeletingId(id);
  };

  const confirmDelete = () => {
    if (deletingId) {
      setDocuments((prev) => prev.filter((d) => d.id !== deletingId));
      notifyAdminSuccess("Đã xóa tài liệu khỏi kho lưu trữ");
      if (selectedDoc?.id === deletingId) setSelectedDoc(null);
      setDeletingId(null);
    }
  };

  const renderCategoryBadge = (category: MedicalDocumentItem["category"]) => {
    switch (category) {
      case "GUIDELINE":
        return (
          <Badge className="bg-blue-50 text-blue-700 border-blue-200 text-xs font-bold rounded-none py-0.5 px-2">
            Hướng dẫn Guideline
          </Badge>
        );
      case "PROTOCOL":
        return (
          <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 text-xs font-bold rounded-none py-0.5 px-2">
            Phác đồ Bộ Y tế
          </Badge>
        );
      case "TEXTBOOK":
        return (
          <Badge className="bg-purple-50 text-purple-700 border-purple-200 text-xs font-bold rounded-none py-0.5 px-2">
            Giáo trình ĐHY Hà Nội
          </Badge>
        );
      case "ATLAS":
        return (
          <Badge className="bg-amber-50 text-amber-700 border-amber-200 text-xs font-bold rounded-none py-0.5 px-2">
            Atlas Hình ảnh
          </Badge>
        );
      case "RESEARCH":
      default:
        return (
          <Badge variant="outline" className="text-slate-700 text-xs font-semibold rounded-none py-0.5 px-2">
            Nghiên cứu lâm sàng
          </Badge>
        );
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Kho Tài liệu Y khoa & Hướng dẫn Điều trị
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Lưu trữ, đối chiếu và liên kết tài liệu nguồn y khoa, sách giáo trình và các hướng dẫn thực hành lâm sàng chuẩn
          </p>
        </div>

        <Button
          onClick={() => setShowAddModal(true)}
          className="bg-[#0A3268] hover:bg-blue-800 text-white rounded-none h-11 px-5 font-bold text-sm shadow-none gap-2 shrink-0 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>Thêm tài liệu mới</span>
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="rounded-none border-slate-200 bg-white p-4 space-y-1 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Tổng số tài liệu</span>
            <BookOpen className="h-4 w-4 text-[#0A3268]" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 font-mono">
            {documents.length}
          </div>
          <p className="text-[11px] text-slate-400">Đã kiểm duyệt & lưu trữ hệ thống</p>
        </Card>

        <Card className="rounded-none border-slate-200 bg-white p-4 space-y-1 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Dung lượng lưu trữ</span>
            <HardDrive className="h-4 w-4 text-teal-700" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 font-mono">
            {totalSizeMB.toFixed(1)} <span className="text-sm font-normal text-slate-500">MB</span>
          </div>
          <p className="text-[11px] text-slate-400">Định dạng số hóa trực tuyến</p>
        </Card>

        <Card className="rounded-none border-slate-200 bg-white p-4 space-y-1 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Guideline & Phác đồ</span>
            <FileText className="h-4 w-4 text-blue-700" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 font-mono">
            {guidelineCount}
          </div>
          <p className="text-[11px] text-slate-400">Bộ Y tế, BTS/ICS, GOLD, GINA</p>
        </Card>

        <Card className="rounded-none border-slate-200 bg-white p-4 space-y-1 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Giáo trình & Sách</span>
            <Layers className="h-4 w-4 text-purple-700" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 font-mono">
            {textbookCount}
          </div>
          <p className="text-[11px] text-slate-400">ĐHY Hà Nội & Tài liệu quốc tế</p>
        </Card>
      </div>

      <Card className="rounded-none border-slate-200/80 bg-white shadow-xs p-4">
        <div className="flex flex-col lg:flex-row items-center gap-3">
          <div className="relative flex-1 w-full">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Tìm kiếm tài liệu theo tiêu đề, mã số, tác giả hoặc tóm tắt..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10 h-10 rounded-none text-xs border-slate-200 focus-visible:ring-[#0A3268]"
            />
          </div>

          <div className="flex items-center gap-2 w-full lg:w-auto">
            <div className="w-full lg:w-48">
              <Select value={specialtyFilter} onValueChange={(val) => setSpecialtyFilter(val || "ALL")}>
                <SelectTrigger className="h-10 rounded-none border-slate-200 text-xs font-medium bg-white">
                  <SelectValue placeholder="Chuyên ngành" />
                </SelectTrigger>
                <SelectContent className="rounded-none bg-white border border-slate-200">
                  <SelectItem value="ALL">Tất cả chuyên ngành</SelectItem>
                  <SelectItem value="RESP">Hô hấp (RESP)</SelectItem>
                  <SelectItem value="NOI">Nội khoa (NOI)</SelectItem>
                  <SelectItem value="CDHA">CĐ Hình ảnh (CDHA)</SelectItem>
                  <SelectItem value="ICU">Hồi sức (ICU)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="w-full lg:w-48">
              <Select value={categoryFilter} onValueChange={(val) => setCategoryFilter(val || "ALL")}>
                <SelectTrigger className="h-10 rounded-none border-slate-200 text-xs font-medium bg-white">
                  <SelectValue placeholder="Loại tài liệu" />
                </SelectTrigger>
                <SelectContent className="rounded-none bg-white border border-slate-200">
                  <SelectItem value="ALL">Tất cả loại tài liệu</SelectItem>
                  <SelectItem value="GUIDELINE">Hướng dẫn Guideline</SelectItem>
                  <SelectItem value="PROTOCOL">Phác đồ Bộ Y tế</SelectItem>
                  <SelectItem value="TEXTBOOK">Giáo trình y khoa</SelectItem>
                  <SelectItem value="ATLAS">Atlas hình ảnh</SelectItem>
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
              <colgroup>
                <col className="w-14" />
                <col className="w-44" />
                <col />
                <col className="w-32" />
                <col className="w-44" />
                <col className="w-28" />
                <col className="w-32" />
                <col className="w-36" />
              </colgroup>
              <TableHeader className="bg-slate-50 border-b border-slate-200">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-14 text-center text-xs font-bold text-slate-700 uppercase tracking-wider py-3 px-2">
                    STT
                  </TableHead>
                  <TableHead className="w-44 text-xs font-bold text-slate-700 uppercase tracking-wider py-3 px-3">
                    Mã tài liệu
                  </TableHead>
                  <TableHead className="text-xs font-bold text-slate-700 uppercase tracking-wider py-3 px-4">
                    Tên tài liệu &amp; Nguồn gốc xuất bản
                  </TableHead>
                  <TableHead className="w-32 text-center text-xs font-bold text-slate-700 uppercase tracking-wider py-3 px-2">
                    Chuyên ngành
                  </TableHead>
                  <TableHead className="w-44 text-center text-xs font-bold text-slate-700 uppercase tracking-wider py-3 px-2">
                    Phân loại
                  </TableHead>
                  <TableHead className="w-28 text-center text-xs font-bold text-slate-700 uppercase tracking-wider py-3 px-2">
                    Định dạng
                  </TableHead>
                  <TableHead className="w-32 text-center text-xs font-bold text-slate-700 uppercase tracking-wider py-3 px-2">
                    Cập nhật
                  </TableHead>
                  <TableHead className="w-36 text-center text-xs font-bold text-slate-700 uppercase tracking-wider py-3 px-2">
                    Thao tác
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-slate-100">
                {filteredDocs.map((doc, idx) => (
                  <TableRow key={doc.id} className="hover:bg-slate-50/70 transition-colors">
                    <TableCell className="w-14 text-center align-middle py-3 px-2 text-xs font-semibold text-slate-600 font-mono">
                      {idx + 1}
                    </TableCell>
                    <TableCell className="w-44 font-mono text-xs font-bold text-[#0A3268] align-middle py-3 px-3 break-all">
                      {doc.code}
                    </TableCell>
                    <TableCell className="align-middle py-3 px-4">
                      <div className="space-y-1">
                        <p className="text-sm font-medium text-slate-900 leading-snug break-words">
                          {doc.title}
                        </p>
                        <p className="text-xs text-slate-500">
                          {doc.author_or_publisher} ({doc.publication_year})
                        </p>
                        {doc.topics && doc.topics.length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-0.5">
                            {doc.topics.map((t) => (
                              <span
                                key={t}
                                className="text-[10px] font-mono text-slate-600 bg-slate-100 border border-slate-200 px-1 py-0.2 rounded-none"
                              >
                                {t}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="w-32 text-center align-middle py-3 px-2">
                      <Badge variant="outline" className="text-xs rounded-none font-semibold">
                        {doc.specialty}
                      </Badge>
                    </TableCell>
                    <TableCell className="w-44 text-center align-middle py-3 px-2">
                      {renderCategoryBadge(doc.category)}
                    </TableCell>
                    <TableCell className="w-28 text-center align-middle py-3 px-2">
                      <span className="font-mono text-xs font-bold text-slate-700 block">
                        {doc.file_format}
                      </span>
                      <span className="text-[11px] text-slate-400 font-mono">
                        {doc.file_size_mb} MB
                      </span>
                    </TableCell>
                    <TableCell className="w-32 text-center align-middle py-3 px-2 font-mono text-xs text-slate-600">
                      {doc.updated_at}
                    </TableCell>
                    <TableCell className="w-36 text-center align-middle py-3 px-2">
                      <div className="flex items-center justify-center gap-1">
                        <Tooltip>
                          <TooltipTrigger
                            render={
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => setSelectedDoc(doc)}
                                className="h-8 w-8 text-slate-500 hover:text-[#0A3268] hover:bg-slate-100 rounded-none cursor-pointer"
                              >
                                <Eye className="h-4 w-4" />
                              </Button>
                            }
                          />
                          <TooltipContent side="top">Xem tài liệu</TooltipContent>
                        </Tooltip>

                        <Tooltip>
                          <TooltipTrigger
                            render={
                              <a
                                href={doc.original_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center justify-center h-8 w-8 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-none cursor-pointer transition-colors"
                              >
                                <ExternalLink className="h-4 w-4" />
                              </a>
                            }
                          />
                          <TooltipContent side="top">Mở liên kết nguồn gốc</TooltipContent>
                        </Tooltip>

                        <Tooltip>
                          <TooltipTrigger
                            render={
                              <a
                                href={doc.original_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center justify-center h-8 w-8 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-none cursor-pointer transition-colors"
                              >
                                <Download className="h-4 w-4" />
                              </a>
                            }
                          />
                          <TooltipContent side="top">Tải tệp tin gốc</TooltipContent>
                        </Tooltip>

                        <Tooltip>
                          <TooltipTrigger
                            render={
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => handleDelete(doc.id)}
                                className="h-8 w-8 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-none cursor-pointer"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            }
                          />
                          <TooltipContent side="top">Xóa tài liệu</TooltipContent>
                        </Tooltip>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="px-5 py-3.5 bg-slate-50/70 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600 font-medium">
            <span>
              Hiển thị <span className="font-bold text-slate-900">{filteredDocs.length}</span> trên tổng số <span className="font-bold text-slate-900">{documents.length}</span> tài liệu y khoa
            </span>
          </div>
        </Card>
      </TooltipProvider>

      <Dialog open={selectedDoc !== null} onOpenChange={(open) => !open && setSelectedDoc(null)}>
        <DialogContent className="sm:max-w-3xl lg:max-w-4xl w-[95vw] max-h-[85vh] overflow-y-auto rounded-none border border-slate-200 p-6 sm:p-8 bg-white shadow-xl">
          <DialogHeader className="border-b border-slate-100 pb-3">
            <div className="flex items-center justify-between gap-3">
              <DialogTitle className="flex items-center gap-2 text-base font-bold text-slate-900">
                <BookOpen className="h-5 w-5 text-[#0A3268]" />
                <span>{selectedDoc?.code}</span>
              </DialogTitle>
              {selectedDoc && renderCategoryBadge(selectedDoc.category)}
            </div>
            <DialogDescription className="text-sm font-semibold text-slate-800 pt-1">
              {selectedDoc?.title}
            </DialogDescription>
          </DialogHeader>

          {selectedDoc && (
            <div className="space-y-4 py-2 text-sm text-slate-700">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-4 border border-slate-200">
                <div>
                  <span className="text-xs text-slate-500 block">Tác giả / Nhà xuất bản</span>
                  <span className="font-bold text-slate-900">{selectedDoc.author_or_publisher}</span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Năm xuất bản</span>
                  <span className="font-bold text-slate-900 font-mono">{selectedDoc.publication_year}</span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Định dạng & Dung lượng</span>
                  <span className="font-mono text-xs font-bold text-slate-900">{selectedDoc.file_format} ({selectedDoc.file_size_mb} MB)</span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Chuyên ngành</span>
                  <span className="font-bold text-slate-900">{selectedDoc.specialty}</span>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Tóm tắt nội dung tài liệu
                </h4>
                <div className="p-3 bg-slate-50/80 border border-slate-200 text-xs text-slate-800 leading-relaxed">
                  {selectedDoc.summary}
                </div>
              </div>

              {selectedDoc.topics && selectedDoc.topics.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Chuyên đề khảo thí liên kết
                  </h4>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedDoc.topics.map((t) => (
                      <Badge key={t} variant="outline" className="font-mono text-xs rounded-none bg-slate-50">
                        {t}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Đường dẫn lưu trữ file gốc
                </h4>
                <div className="p-3 bg-blue-50/50 border border-blue-200 flex items-center justify-between gap-3 text-xs">
                  <a
                    href={selectedDoc.original_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono text-blue-700 hover:underline break-all"
                  >
                    {selectedDoc.original_url}
                  </a>
                  <a
                    href={selectedDoc.original_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0A3268] hover:bg-blue-800 text-white font-semibold text-xs rounded-none shrink-0"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Mở file gốc</span>
                  </a>
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="pt-4 border-t border-slate-100 flex items-center justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => setSelectedDoc(null)}
              className="rounded-none text-xs h-9 px-4 cursor-pointer"
            >
              Đóng cửa sổ
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={deletingId !== null} onOpenChange={(open) => !open && setDeletingId(null)}>
        <DialogContent className="sm:max-w-md rounded-none border border-slate-200 p-6 bg-white shadow-xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900">Xác nhận xóa tài liệu</DialogTitle>
            <DialogDescription className="text-xs text-slate-600">
              Bạn có chắc chắn muốn xóa tài liệu này khỏi kho lưu trữ? Thao tác này sẽ xóa tài liệu khỏi danh mục hiện tại.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="pt-4 flex items-center justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setDeletingId(null)} className="rounded-none text-xs h-9 px-4">Hủy</Button>
            <Button type="button" onClick={confirmDelete} className="rounded-none text-xs h-9 px-4 bg-red-600 hover:bg-red-700 text-white font-bold">Xác nhận xóa</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showAddModal} onOpenChange={setShowAddModal}>
        <DialogContent className="sm:max-w-xl rounded-none border border-slate-200 p-6 sm:p-8 bg-white shadow-xl">
          <DialogHeader className="border-b border-slate-100 pb-3">
            <DialogTitle className="text-lg font-bold text-slate-900">
              Thêm Tài liệu Y khoa mới
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Nhập thông tin tài liệu, phân loại chuyên môn và đường dẫn lưu trữ file tài liệu gốc
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateDocument} className="space-y-4 pt-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-slate-700">Tên tài liệu / Hướng dẫn điều trị *</Label>
              <Input
                required
                placeholder="VD: Hướng dẫn chẩn đoán và điều trị Viêm phổi mắc phải cộng đồng..."
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                className="rounded-none h-9 border-slate-200 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700">Chuyên ngành</Label>
                <Select value={formSpecialty} onValueChange={(val) => setFormSpecialty(val || "Hô hấp")}>
                  <SelectTrigger className="w-full rounded-none h-9 border-slate-200 text-xs bg-white">
                    <SelectValue placeholder="Chọn chuyên ngành" />
                  </SelectTrigger>
                  <SelectContent className="rounded-none bg-white border border-slate-200">
                    <SelectItem value="Hô hấp">Hô hấp (RESP)</SelectItem>
                    <SelectItem value="Nội khoa">Nội khoa (NOI)</SelectItem>
                    <SelectItem value="Hồi sức cấp cứu">Hồi sức cấp cứu (ICU)</SelectItem>
                    <SelectItem value="Chẩn đoán hình ảnh">Chẩn đoán hình ảnh (CDHA)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700">Phân loại tài liệu</Label>
                <Select value={formCategory} onValueChange={(val: any) => setFormCategory(val || "GUIDELINE")}>
                  <SelectTrigger className="w-full rounded-none h-9 border-slate-200 text-xs bg-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-none bg-white border border-slate-200">
                    <SelectItem value="GUIDELINE">Guideline quốc tế</SelectItem>
                    <SelectItem value="PROTOCOL">Phác đồ Bộ Y tế</SelectItem>
                    <SelectItem value="TEXTBOOK">Giáo trình ĐHYHN</SelectItem>
                    <SelectItem value="ATLAS">Atlas hình ảnh</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700">Định dạng file</Label>
                <Select value={formFormat} onValueChange={(val: any) => setFormFormat(val || "PDF")}>
                  <SelectTrigger className="w-full rounded-none h-9 border-slate-200 text-xs bg-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-none bg-white border border-slate-200">
                    <SelectItem value="PDF">PDF</SelectItem>
                    <SelectItem value="DOCX">DOCX</SelectItem>
                    <SelectItem value="EPUB">EPUB</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700">Dung lượng (MB)</Label>
                <Input
                  type="number"
                  step="0.1"
                  value={formSize}
                  onChange={(e) => setFormSize(e.target.value)}
                  className="rounded-none h-9 border-slate-200 text-xs font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700">Tác giả / Nhà xuất bản</Label>
                <Input
                  placeholder="VD: Bộ Y tế / ĐHY Hà Nội"
                  value={formAuthor}
                  onChange={(e) => setFormAuthor(e.target.value)}
                  className="rounded-none h-9 border-slate-200 text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700">Năm xuất bản</Label>
                <Input
                  type="number"
                  value={formYear}
                  onChange={(e) => setFormYear(e.target.value)}
                  className="rounded-none h-9 border-slate-200 text-xs font-mono"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-slate-700">Đường dẫn file gốc trực tuyến (URL) *</Label>
              <Input
                required
                type="url"
                placeholder="https://..."
                value={formUrl}
                onChange={(e) => setFormUrl(e.target.value)}
                className="rounded-none h-9 border-slate-200 text-xs font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-slate-700">Tóm tắt nội dung chính</Label>
              <Textarea
                rows={3}
                placeholder="Tóm tắt nội dung hướng dẫn, chỉ định và phạm vi áp dụng..."
                value={formSummary}
                onChange={(e) => setFormSummary(e.target.value)}
                className="rounded-none border-slate-200 text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-slate-700">Mã chuyên đề liên quan (phân tách dấu phẩy)</Label>
              <Input
                placeholder="RESP-T0018, RESP-T0017"
                value={formTopics}
                onChange={(e) => setFormTopics(e.target.value)}
                className="rounded-none h-9 border-slate-200 text-xs font-mono"
              />
            </div>

            <DialogFooter className="pt-4 border-t border-slate-100 flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowAddModal(false)}
                className="rounded-none text-xs h-9 px-4 cursor-pointer"
              >
                Hủy bỏ
              </Button>
              <Button
                type="submit"
                className="rounded-none bg-[#0A3268] hover:bg-blue-800 text-white text-xs font-bold h-9 px-5 cursor-pointer"
              >
                Lưu vào kho tài liệu
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

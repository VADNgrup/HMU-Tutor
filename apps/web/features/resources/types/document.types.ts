export type DocumentCategory =
  | "PHAC_DO"
  | "GIAO_TRINH"
  | "CA_BENH"
  | "BANG_KIEM_OSCE"
  | "BAI_BAO";

export interface DocumentIngestionStatus {
  uploaded_minio: boolean;
  indexed_chatbot: boolean;
  synced_kg: boolean;
  error_message?: string | null;
}

export interface KnowledgeDocument {
  _id?: string;
  id?: string;
  space_id: string;
  space_name: string;
  title: string;
  category: DocumentCategory;
  publisher?: string | null;
  year?: number | null;
  topic_codes?: string[];
  raw_file_name: string;
  raw_file_path: string;
  raw_file_size: number;
  raw_content_type: string;
  markdown_file_path?: string | null;
  markdown_char_count: number;
  chunks_file_path?: string | null;
  total_chunks?: number;
  status: DocumentIngestionStatus;
  created_at: string;
  updated_at: string;
}

export interface UploadDocumentParams {
  file: File;
  space_id: string;
  space_name: string;
  title: string;
  category: DocumentCategory;
  publisher?: string;
  year?: number;
  topic_codes?: string[];
}

export interface DocumentCategoryOption {
  key: DocumentCategory | "ALL";
  label: string;
}

export const DOCUMENT_CATEGORIES: DocumentCategoryOption[] = [
  { key: "ALL", label: "Tất cả loại tài liệu" },
  { key: "PHAC_DO", label: "Phác đồ điều trị (Bộ Y tế)" },
  { key: "GIAO_TRINH", label: "Giáo trình & Sách HMU" },
  { key: "BANG_KIEM_OSCE", label: "Bảng kiểm OSCE & Mini-CEX" },
  { key: "CA_BENH", label: "Hồ sơ ca bệnh mẫu" },
  { key: "BAI_BAO", label: "Khuyến cáo & Bài báo quốc tế" },
];

export interface SpaceOption {
  id: string;
  name: string;
}

export const KNOWLEDGE_SPACES: SpaceOption[] = [
  { id: "ho-hap", name: "Bệnh lý Hô hấp" },
  { id: "noi-khoa", name: "Nội khoa tổng quát" },
  { id: "hoi-suc-cap-cuu", name: "Hồi sức tích cực & Cấp cứu" },
  { id: "tim-mach", name: "Tim mạch học" },
  { id: "ngoai-khoa", name: "Ngoại khoa & Phẫu thuật" },
  { id: "nhi-khoa", name: "Nhi khoa lâm sàng" },
  { id: "san-khoa", name: "Sản phụ khoa" },
  { id: "chan-doan-hinh-anh", name: "Chẩn đoán hình ảnh" },
  { id: "chung", name: "Kho học liệu dùng chung" },
];

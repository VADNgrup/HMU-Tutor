import { fetchApi } from "@/lib/api-client";
import {
  DocumentCategory,
  KnowledgeDocument,
  UploadDocumentParams,
} from "../types/document.types";

// Tutor requests use the web origin so the session cookie stays first-party.
const API_BASE_URL = "";

export async function getKnowledgeDocuments(params?: {
  space_id?: string;
  category?: DocumentCategory | "ALL";
  topic_code?: string;
}): Promise<KnowledgeDocument[]> {
  const queryParams = new URLSearchParams();
  if (params?.space_id && params.space_id !== "ALL") {
    queryParams.set("space_id", params.space_id);
  }
  if (params?.category && params.category !== "ALL") {
    queryParams.set("category", params.category);
  }
  if (params?.topic_code && params.topic_code !== "ALL") {
    queryParams.set("topic_code", params.topic_code);
  }

  const qs = queryParams.toString();
  const endpoint = `/api/v1/documents${qs ? `?${qs}` : ""}`;
  return fetchApi<KnowledgeDocument[]>(endpoint);
}

export async function uploadKnowledgeDocument(
  params: UploadDocumentParams
): Promise<{
  id: string;
  title: string;
  space_id: string;
  space_name: string;
  topic_codes?: string[];
  status: KnowledgeDocument["status"];
  raw_file_path: string;
  markdown_file_path?: string | null;
  markdown_char_count: number;
}> {
  const formData = new FormData();
  formData.append("file", params.file);
  formData.append("space_id", params.space_id);
  formData.append("space_name", params.space_name);
  formData.append("title", params.title);
  formData.append("category", params.category);
  if (params.publisher) {
    formData.append("publisher", params.publisher);
  }
  if (params.year) {
    formData.append("year", String(params.year));
  }
  if (params.topic_codes && params.topic_codes.length > 0) {
    formData.append("topic_codes", JSON.stringify(params.topic_codes));
  }

  return fetchApi("/api/v1/documents/upload", {
    method: "POST",
    body: formData,
  });
}

export async function fetchDocumentMarkdown(documentId: string): Promise<string> {
  const res = await fetch(`${API_BASE_URL}/api/v1/documents/${documentId}/markdown`, {
    credentials: "include",
  });
  if (!res.ok) {
    let msg = "Không thể tải nội dung Markdown";
    try {
      const err = await res.json();
      if (err.detail) msg = err.detail;
    } catch {}
    throw new Error(msg);
  }
  return res.text();
}

export async function deleteKnowledgeDocument(documentId: string): Promise<void> {
  await fetchApi(`/api/v1/documents/${documentId}`, {
    method: "DELETE",
  });
}

export function getDocumentDownloadUrl(documentId: string): string {
  return `${API_BASE_URL}/api/v1/documents/${documentId}/download`;
}

export async function fetchDocumentBlob(documentId: string): Promise<Blob> {
  const res = await fetch(`${API_BASE_URL}/api/v1/documents/${documentId}/view`, {
    credentials: "include",
  });
  if (!res.ok) {
    let msg = "Không thể tải tài liệu PDF";
    try {
      const err = await res.json();
      if (err.detail) msg = err.detail;
    } catch {}
    throw new Error(msg);
  }
  return res.blob();
}

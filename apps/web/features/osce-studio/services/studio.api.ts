import type {
  LibraryAssetItem,
  StationBankItem,
  TemplateStationDetail,
  TemplateStationUpsertPayload,
  SpecialtyItem, CatalogPage, CatalogStation, StationKind, SourceStation, MediaChoice,
  ExamDefinition, ExamValidation, ExamPage, OsceExam, StationContentPreview,
} from "../types/studio.types";
import { STATION_ROUTES } from "../types/studio.types";
import type { StartSessionResult } from "@/features/osce/types/osce.types";

const OSCE_BASE_URL = "/api/osce";

export class StudioError extends Error {
  constructor(message: string, public issues: {path: string; message_vi: string}[] = [], public status = 0, public uncertain = false) { super(message); }
}

export async function studioRequest<T>(path: string, method = "GET", body?: unknown, signal?: AbortSignal): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${OSCE_BASE_URL}/${path}`, { method, credentials: "include", cache: "no-store", signal,
      ...(body === undefined ? {} : { headers: {"Content-Type": "application/json"}, body: JSON.stringify(body) }) });
  } catch {
    throw new StudioError("Mất phản hồi máy chủ. Nội dung đang nhập được giữ lại; hãy kiểm tra phần đã lưu trước khi tạo lại.", [], 0, method !== "GET");
  }
  return parseJsonOrThrow<T>(response, "Không thực hiện được thao tác. Hãy thử lại.");
}

export const fetchSpecialties = () => studioRequest<SpecialtyItem[]>("station-banks/specialties");
export const updateStationBank = (id: string, body: {title: string; specialty_code?: string; subject: string; description?: string | null}) =>
  studioRequest<StationBankItem & {affected_exam_ids?: string[]}>(`station-banks/${id}`, "PATCH", body);
export const deleteStationBank = (id: string) =>
  studioRequest<{deleted: boolean}>(`station-banks/${id}`, "DELETE");
export function fetchStationCatalog(filters: {specialty_code?: string; bank_id?: string; bank_ids?: string[]; station_ids?: string[]; station_type?: string; status?: string; q?: string; page?: number; page_size?: number; eligible_only?: boolean}, signal?: AbortSignal) {
  const query = new URLSearchParams({page_size: "20"});
  for (const [key, value] of Object.entries(filters)) {
    if (!value) continue;
    if ((key === "bank_ids" || key === "station_ids") && Array.isArray(value)) value.forEach(id => query.append(key, id));
    else query.set(key === "bank_id" ? "bank_ids" : key, String(value));
  }
  return studioRequest<CatalogPage>(`station-library/stations?${query}`, "GET", undefined, signal);
}
export const fetchStationContent = (item: Pick<CatalogStation, "station_type" | "station_id">, signal?: AbortSignal) =>
  studioRequest<StationContentPreview>(`station-library/stations/${item.station_type}/${item.station_id}/preview`, "GET", undefined, signal);
export function fetchExams(filters: {specialty_code?: string; status?: string; q?: string; page?: number; page_size?: number}, signal?: AbortSignal) {
  const query = new URLSearchParams({page_size: "20"});
  for (const [key, value] of Object.entries(filters)) if (value) query.set(key, String(value));
  return studioRequest<ExamPage>(`osce-exams?${query}`, "GET", undefined, signal);
}
export const fetchExam = (id: string) => studioRequest<OsceExam>(`osce-exams/${id}`);
export const saveExam = (draft: ExamDefinition, exam: OsceExam | null, code: string) =>
  studioRequest<OsceExam>(`osce-exams${exam ? `/${exam.id}` : ""}`, exam ? "PUT" : "POST",
    exam ? {draft, expected_edit_version: exam.edit_version} : {draft, code});
export const validateExam = (exam: OsceExam) => studioRequest<ExamValidation>(`osce-exams/${exam.id}/validate`, "POST", {expected_edit_version: exam.edit_version});
export const publishExam = (exam: OsceExam) => studioRequest<OsceExam>(`osce-exams/${exam.id}/publish`, "POST", {expected_edit_version: exam.edit_version});
export const previewExam = (exam: OsceExam, source: "DRAFT" | "PUBLISHED") => studioRequest<StartSessionResult>(`osce-exams/${exam.id}/preview`, "POST", {source, ...(source === "DRAFT" ? {expected_edit_version: exam.edit_version} : {})});
export const setExamStatus = (exam: OsceExam, status: "ACTIVE" | "INACTIVE") => studioRequest<OsceExam>(`osce-exams/${exam.id}/status`, "PATCH", {status, expected_edit_version: exam.edit_version});
export const deleteExam = (exam: OsceExam) => studioRequest<OsceExam>(`osce-exams/${exam.id}`, "DELETE", {expected_edit_version: exam.edit_version});
export const fetchSourceStation = (kind: StationKind, id: string) => studioRequest<SourceStation>(`${STATION_ROUTES[kind]}/${id}`);
export const saveSourceStation = (kind: StationKind, id: string | undefined, body: unknown) =>
  studioRequest<SourceStation>(`${STATION_ROUTES[kind]}${id ? `/${id}` : ""}`, id ? "PUT" : "POST", body);
export async function setSourceStatus(item: Pick<CatalogStation, "station_type" | "station_id">, active: boolean) {
  if (item.station_type === "CLINICAL_3D") return studioRequest(`${STATION_ROUTES[item.station_type]}/${item.station_id}/status`, "PATCH", {status: active ? "ACTIVE" : "INACTIVE"});
  return studioRequest(`${STATION_ROUTES[item.station_type]}/${item.station_id}/${active ? "publish" : "deactivate"}`, "POST");
}
export const deleteSourceStation = (item: CatalogStation) => studioRequest(`${STATION_ROUTES[item.station_type]}/${item.station_id}`, "DELETE");
export const sourceId = (item: {_id?: string; id?: string}) => item._id || item.id || "";
export function newObjectId() { return Array.from(crypto.getRandomValues(new Uint8Array(12)), byte => byte.toString(16).padStart(2, "0")).join(""); }
export async function fetchMediaChoices(mediaType: string, q = "", page = 1, signal?: AbortSignal) {
  return studioRequest<{items: MediaChoice[]; total: number}>(`media/assets?${new URLSearchParams({media_type: mediaType, q, page: String(page), page_size: "20"})}`, "GET", undefined, signal);
}
export async function fetchMediaUrl(id: string) {
  return (await studioRequest<{view_url: string}>(`media/assets/${id}/view-url`)).view_url;
}
export const fetchMediaDetail = (id: string) => studioRequest<MediaChoice & {preview_url: string}>(`media/assets/${id}`);
export interface PendingMediaUpload {file: File; mediaType: string; category: "patient_avatar" | "station_resource";
  mime: string; upload_url?: string; object_key?: string; uploaded?: boolean; asset?: MediaChoice}
export async function resumeMediaUpload(pending: PendingMediaUpload, step: (message: string) => void) {
  if (!pending.object_key) {
    step("Chuẩn bị tải lên…");
    const {data} = await studioRequest<{data: {object_key: string; upload_url: string}}>("media/files/presigned-upload-url", "POST", {
      original_filename: pending.file.name, media_type: pending.mediaType, category: pending.category,
    });
    Object.assign(pending, data);
  }
  if (!pending.uploaded) {
    step("Đang tải tệp…");
    const response = await fetch(pending.upload_url!, {method: "PUT", headers: {"Content-Type": pending.mime}, body: pending.file});
    if (!response.ok) throw new Error("Tải tệp chưa thành công. Hãy thử lại; nếu URL hết hạn, chọn lại tệp để bắt đầu lượt tải mới.");
    pending.uploaded = true;
  }
  if (!pending.asset) {
    step("Ghi nhận tài nguyên…");
    const asset = await studioRequest<{_id?: string; id?: string}>("media/assets", "POST", {
      object_key: pending.object_key, original_filename: pending.file.name, media_type: pending.mediaType,
      mime_type: pending.mime, size_bytes: pending.file.size,
    });
    pending.asset = {id: sourceId(asset), original_filename: pending.file.name, media_type: pending.mediaType, mime_type: pending.mime, size_bytes: pending.file.size};
  }
  return pending.asset;
}

async function parseJsonOrThrow<T>(res: Response, fallbackMessage: string): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = data.detail;
    const issues = Array.isArray(detail) ? detail.map((item: {loc?: (string | number)[]; msg?: string}) => ({path: (item.loc || []).join("."), message_vi: item.msg || fallbackMessage})) : detail?.issues || [];
    throw new StudioError(typeof detail === "string" ? detail : detail?.message_vi || data.message || fallbackMessage, issues, res.status, res.status >= 500);
  }
  return data as T;
}

export async function fetchClinical3DBanks(): Promise<StationBankItem[]> {
  return fetchStationBanks();
}

export async function fetchStationBanks(): Promise<StationBankItem[]> {
  const all: StationBankItem[] = [];
  for (let page = 1; ; page++) {
  const res = await fetch(
    `${OSCE_BASE_URL}/station-banks?page=${page}&page_size=100`,
    {
      method: "GET",
      credentials: "include",
    }
  );
  const data = await parseJsonOrThrow<{ items?: StationBankItem[]; data?: StationBankItem[]; total_records?: number }>(
    res,
    "Không thể tải danh sách ngân hàng đề"
  );
  const rawList = Array.isArray(data) ? data : data.items || data.data || [];
  all.push(...rawList.map((item) => ({
    ...item,
    _id: item._id || item.id || "",
  })));
  if (rawList.length < 100 || (data.total_records !== undefined && all.length >= data.total_records)) return all;
  }
}

export async function createStationBank(payload: {
  title: string;
  specialty_code: string;
  subject: string;
  description?: string;
}): Promise<StationBankItem> {
  const res = await fetch(`${OSCE_BASE_URL}/station-banks`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({
      ...payload,
    }),
  });
  const created = await parseJsonOrThrow<StationBankItem>(res, "Không thể tạo ngân hàng đề");
  return {
    ...created,
    _id: created._id || created.id || "",
  };
}

export async function createTemplateStation(
  payload: TemplateStationUpsertPayload
): Promise<{
  success: boolean;
  message: string;
  station_id: string;
  station_code: string;
  runtime_mode: string;
  status: string;
}> {
  const res = await fetch(`${OSCE_BASE_URL}/clinical-3d-stations/template`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res, "Không thể tạo trạm thi");
}

export async function fetchTemplateStation(stationId: string): Promise<TemplateStationDetail> {
  const res = await fetch(`${OSCE_BASE_URL}/clinical-3d-stations/${stationId}/template`, {
    method: "GET",
    credentials: "include",
  });
  return parseJsonOrThrow(res, "Không thể tải thông tin trạm thi");
}

export async function updateTemplateStation(
  stationId: string,
  payload: TemplateStationUpsertPayload
): Promise<{ success: boolean; message: string; station_id: string }> {
  const res = await fetch(`${OSCE_BASE_URL}/clinical-3d-stations/${stationId}/template`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res, "Không thể cập nhật trạm thi");
}

export async function uploadStationOwnedAsset(
  file: File,
  stationCode?: string,
  thumbnail?: File | null
): Promise<{
  success: boolean;
  asset_id: string;
  media_type: string;
  original_filename: string;
  preview_url: string;
  size_bytes: number;
}> {
  const formData = new FormData();
  formData.append("file", file);
  if (thumbnail) {
    formData.append("thumbnail", thumbnail);
  }
  if (stationCode) {
    formData.append("station_code", stationCode);
  }
  const res = await fetch(`${OSCE_BASE_URL}/clinical-3d-stations/upload-asset`, {
    method: "POST",
    credentials: "include",
    body: formData,
  });
  return parseJsonOrThrow(res, "Tải tệp lên thất bại");
}

export async function deleteClinicalStation(
  stationId: string
): Promise<{ success: boolean; message: string; station_id: string }> {
  const res = await fetch(`${OSCE_BASE_URL}/clinical-3d-stations/${stationId}`, {
    method: "DELETE",
    credentials: "include",
  });
  return parseJsonOrThrow(res, "Không thể xóa trạm thi");
}

export async function fetchLibraryAssets(params?: {
  specialty?: string;
  mediaType?: string;
  search?: string;
}): Promise<LibraryAssetItem[]> {
  const query = new URLSearchParams();
  if (params?.specialty && params.specialty !== "ALL") query.set("specialty", params.specialty);
  if (params?.mediaType && params.mediaType !== "ALL") query.set("media_type", params.mediaType);
  if (params?.search?.trim()) query.set("search", params.search.trim());

  const res = await fetch(`${OSCE_BASE_URL}/station-library/assets?${query.toString()}`, {
    method: "GET",
    credentials: "include",
  });
  const data = await parseJsonOrThrow<{ items: LibraryAssetItem[] }>(
    res,
    "Không thể tải kho tài nguyên"
  );
  return data.items || [];
}

export async function uploadLibraryAsset(payload: {
  file: File;
  thumbnail?: File | null;
  title: string;
  specialty: string;
  folderLabel?: string;
  author?: string;
  license?: string;
  attribution?: string;
  sourceUrl?: string;
}): Promise<LibraryAssetItem> {
  const formData = new FormData();
  formData.append("file", payload.file);
  if (payload.thumbnail) formData.append("thumbnail", payload.thumbnail);
  formData.append("title", payload.title);
  formData.append("specialty", payload.specialty);
  if (payload.folderLabel) formData.append("folder_label", payload.folderLabel);
  if (payload.author) formData.append("author", payload.author);
  if (payload.license) formData.append("license", payload.license);
  if (payload.attribution) formData.append("attribution", payload.attribution);
  if (payload.sourceUrl) formData.append("source_url", payload.sourceUrl);

  const res = await fetch(`${OSCE_BASE_URL}/station-library/assets`, {
    method: "POST",
    credentials: "include",
    body: formData,
  });
  return parseJsonOrThrow(res, "Tải tài nguyên lên thất bại");
}

export async function updateLibraryAsset(
  assetId: string,
  payload: {
    title?: string;
    specialty?: string;
    folder_label?: string;
    author?: string;
    license?: string;
    attribution?: string;
    source_url?: string;
  }
): Promise<{ success: boolean; message: string }> {
  const res = await fetch(`${OSCE_BASE_URL}/station-library/assets/${assetId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res, "Không thể cập nhật tài nguyên");
}

export async function deleteLibraryAsset(
  assetId: string
): Promise<{ success: boolean; message: string }> {
  const res = await fetch(`${OSCE_BASE_URL}/station-library/assets/${assetId}`, {
    method: "DELETE",
    credentials: "include",
  });
  return parseJsonOrThrow(res, "Không thể xóa tài nguyên");
}

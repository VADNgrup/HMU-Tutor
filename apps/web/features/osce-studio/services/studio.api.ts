import type {
  LibraryAssetItem,
  StationBankItem,
  TemplateStationDetail,
  TemplateStationUpsertPayload,
} from "../types/studio.types";

const OSCE_BASE_URL = "/api/osce";

async function parseJsonOrThrow<T>(res: Response, fallbackMessage: string): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || data.message || fallbackMessage);
  }
  return data as T;
}

export async function fetchClinical3DBanks(): Promise<StationBankItem[]> {
  const res = await fetch(
    `${OSCE_BASE_URL}/station-banks?type=CLINICAL_3D&page=1&page_size=100`,
    {
      method: "GET",
      credentials: "include",
    }
  );
  const data = await parseJsonOrThrow<{ items?: StationBankItem[]; data?: StationBankItem[] }>(
    res,
    "Không thể tải danh sách ngân hàng đề"
  );
  const rawList = Array.isArray(data) ? data : data.items || data.data || [];
  return rawList.map((item) => ({
    ...item,
    _id: item._id || item.id || "",
  }));
}

export async function createStationBank(payload: {
  title: string;
  specialty: string;
  subject: string;
  description?: string;
}): Promise<StationBankItem> {
  const res = await fetch(`${OSCE_BASE_URL}/station-banks`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({
      ...payload,
      type: "CLINICAL_3D",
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

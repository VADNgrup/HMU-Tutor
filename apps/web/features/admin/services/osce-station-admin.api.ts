const OSCE_BASE_URL = "/api/osce";

export interface StationUploadSuccess {
  success: boolean;
  station_id: string;
  station_code: string;
  title: string;
  specialty: string;
  time_limit: number;
  landmarks_detected: string[];
  asset_count: number;
  total_size_bytes: number;
  preview_url: string;
  status: string;
}

export interface StationUploadError {
  success: boolean;
  error_code: string;
  message: string;
  details: string[];
}

export interface StationPreviewSocket {
  socket_id: string;
  name: string;
  label?: string;
  interaction_type?: string;
  tolerance_radius_m?: number;
  required_duration_seconds?: number;
}

export interface StationPreviewTool {
  tool_id: string;
  name: string;
  interaction_type?: string;
}

export interface StationPreviewResponse {
  station_id: string;
  preview_url: string;
  expires_in_seconds: number;
  station_code?: string;
  title?: string;
  specialty?: string;
  time_limit?: number;
  landmarks?: string[];
  sockets?: StationPreviewSocket[];
  tools?: StationPreviewTool[];
}

export interface StationAdminItem {
  id: string;
  station_code: string;
  title: string;
  specialty: string;
  time_limit: number;
  runtime_mode?: string;
  interaction_type?: string | null;
  media_mode?: string | null;
  thumbnail_url?: string | null;
  landmark_count: number;
  landmarks: string[];
  status: string;
  has_preview: boolean;
  created_at?: string;
}

export interface StationAdminListResult {
  total: number;
  page: number;
  limit: number;
  items: StationAdminItem[];
}

export function uploadStationPackage(
  file: File,
  stationBankId?: string,
  onProgress?: (progressPercent: number) => void
): Promise<StationUploadSuccess> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const formData = new FormData();
    formData.append("file", file);
    if (stationBankId) {
      formData.append("station_bank_id", stationBankId);
    }

    xhr.open("POST", `${OSCE_BASE_URL}/clinical-3d-stations/upload-package`);
    xhr.withCredentials = true;

    if (xhr.upload && onProgress) {
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) {
          const pct = Math.round((e.loaded / e.total) * 100);
          onProgress(pct);
        }
      };
    }

    xhr.onload = () => {
      let parsed: any;
      try {
        parsed = JSON.parse(xhr.responseText);
      } catch {
        parsed = { message: xhr.responseText || "Lỗi máy chủ không xác định" };
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(parsed as StationUploadSuccess);
      } else {
        const errorDetail = parsed.details && parsed.details.length > 0
          ? parsed.details.join("; ")
          : (parsed.message || parsed.detail || "Tải lên gói trạm thất bại");
        reject(new Error(errorDetail));
      }
    };

    xhr.onerror = () => {
      reject(new Error("Lỗi kết nối mạng khi tải lên gói trạm thi"));
    };

    xhr.send(formData);
  });
}

export async function fetchAdminStations(params?: {
  specialty?: string;
  status?: string;
  page?: number;
  limit?: number;
}): Promise<StationAdminListResult> {
  const query = new URLSearchParams();
  if (params?.specialty) query.set("specialty", params.specialty);
  if (params?.status) query.set("status", params.status);
  if (params?.page) query.set("page", String(params.page));
  if (params?.limit) query.set("limit", String(params.limit));

  const res = await fetch(`${OSCE_BASE_URL}/clinical-3d-stations?${query.toString()}`, {
    method: "GET",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Không thể tải danh sách trạm 3D");
  }

  return await res.json();
}

export async function fetchStationPreviewUrl(
  stationId: string
): Promise<StationPreviewResponse> {
  const res = await fetch(`${OSCE_BASE_URL}/clinical-3d-stations/${stationId}/preview-url`, {
    method: "GET",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Không thể lấy đường dẫn xem trước");
  }

  return await res.json();
}

export async function updateStationStatus(
  stationId: string,
  status: "ACTIVE" | "INACTIVE"
): Promise<{ success: boolean; station_id: string; status: string }> {
  const res = await fetch(`${OSCE_BASE_URL}/clinical-3d-stations/${stationId}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ status }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Không thể cập nhật trạng thái trạm");
  }

  return await res.json();
}

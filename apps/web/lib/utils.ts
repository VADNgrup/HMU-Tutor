export { cn } from "cn"

export function generateAutoCode(prefix: string) {
  const timestamp = Date.now().toString(36).toUpperCase().slice(-5);
  const random = Math.floor(100 + Math.random() * 900);
  return `${prefix}${timestamp}${random}`;
}

export const SPECIALTY_NAMES: Record<string, string> = {
  RESP: "Hô hấp",
  CARD: "Tim mạch",
  ORTHO: "Chấn thương chỉnh hình",
  PEDS: "Nhi khoa",
  OBGYN: "Sản phụ khoa",
  INTERNAL: "Nội khoa",
  SURGERY: "Ngoại khoa",
  EMERGENCY: "Hồi sức cấp cứu",
  NEURO: "Thần kinh",
  GI: "Tiêu hóa",
};

export function formatSpecialtyName(codeOrName?: string | null): string {
  if (!codeOrName) return "Chưa xác định";
  const upper = codeOrName.toUpperCase().trim();
  return SPECIALTY_NAMES[upper] || codeOrName;
}

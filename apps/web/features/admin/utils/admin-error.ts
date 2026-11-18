import { toast } from "sonner";

export interface FormattedAdminError {
  title: string;
  description: string;
}

const ERROR_TRANSLATIONS: Record<string, { title: string; description: string }> = {
  "Only DRAFT questions can be edited; copy a new version": {
    title: "Không thể sửa câu hỏi đã ban hành",
    description: "Chỉ câu hỏi ở trạng thái DRAFT (Bản nháp) mới được sửa trực tiếp. Vui lòng tạo bản sao để tạo phiên bản DRAFT mới.",
  },
  "Document has been used by an assessment session": {
    title: "Không thể chỉnh sửa ca bệnh gốc",
    description: "Ca bệnh này đã được dùng trong ít nhất một phiên thi lâm sàng. Để đảm bảo tính toàn vẹn kết quả thi, không được sửa trực tiếp nội dung bệnh án gốc; vui lòng tạo ca bệnh mới nếu cần thay đổi.",
  },
  "Document changed or was reserved by a session": {
    title: "Xung đột phiên làm việc",
    description: "Ca bệnh đã bị thay đổi hoặc đang được một phiên thi giữ chỗ. Vui lòng tải lại trang.",
  },
  "Document changed; retry with the latest version": {
    title: "Dữ liệu đã thay đổi",
    description: "Dữ liệu ca bệnh đã được cập nhật bởi một thao tác khác. Vui lòng tải lại và thử lại.",
  },
  "Published or archived documents cannot return to DRAFT; copy a new version": {
    title: "Không thể chuyển về Bản nháp",
    description: "Tài liệu đã ban hành hoặc lưu trữ không thể quay lại DRAFT. Vui lòng tạo phiên bản mới.",
  },
  "Code already exists or topic already has an active test": {
    title: "Trùng lặp mã hoặc xung đột đề thi",
    description: "Mã định danh đã tồn tại trong hệ thống hoặc chuyên đề này đã có đề thi đang kích hoạt.",
  },
  "Each criterion topic must share a competency with the criterion": {
    title: "Lệch chuẩn năng lực tiêu chí",
    description: "Mỗi chuyên đề của tiêu chí phải thuộc cùng chuẩn năng lực với tiêu chí được chọn.",
  },
  "Each item topic must share a competency with the item": {
    title: "Lệch chuẩn năng lực câu hỏi",
    description: "Mỗi chuyên đề phải có cùng chuẩn năng lực tương ứng với câu hỏi.",
  },
  "Document changed; reload and retry": {
    title: "Xung đột phiên làm việc",
    description: "Dữ liệu đã bị thay đổi bởi phiên làm việc khác. Vui lòng tải lại trang và thử lại.",
  },
  "A new code is required because this resource has unique codes": {
    title: "Yêu cầu mã định danh mới",
    description: "Vui lòng nhập một mã mới không trùng lặp để nhân bản phiên bản.",
  },
  "All questions must exist and be active": {
    title: "Danh sách câu hỏi không hợp lệ",
    description: "Tất cả các câu hỏi được chọn phải tồn tại và đang ở trạng thái hoạt động.",
  },
  "Cannot delete or modify used rubric": {
    title: "Không thể chỉnh sửa Rubric",
    description: "Rubric này đang được sử dụng trong ca bệnh lâm sàng và không thể thay đổi.",
  },
  "Invalid ObjectId": {
    title: "Mã định danh không hợp lệ",
    description: "Mã ID tài nguyên không đúng định dạng.",
  },
  "Document not found": {
    title: "Không tìm thấy dữ liệu",
    description: "Bản ghi yêu cầu không tồn tại hoặc đã bị xóa khỏi hệ thống.",
  },
  "Code/version already exists": {
    title: "Mã hoặc phiên bản đã tồn tại",
    description: "Mã hoặc số phiên bản bạn yêu cầu đã tồn tại trong hệ thống.",
  },
  "Item topics must exist": {
    title: "Chuyên đề không tồn tại",
    description: "Các chuyên đề được liên kết không tìm thấy trên hệ thống.",
  },
};

export function formatAdminError(err: unknown, fallbackTitle = "Thao tác thất bại"): FormattedAdminError {
  let raw = "";

  if (err instanceof Error) {
    raw = err.message;
  } else if (typeof err === "string") {
    raw = err;
  } else if (err && typeof err === "object") {
    const obj = err as Record<string, unknown>;
    raw = String(obj.detail || obj.message || JSON.stringify(err));
  } else {
    raw = "Đã xảy ra lỗi không xác định";
  }

  for (const [key, mapping] of Object.entries(ERROR_TRANSLATIONS)) {
    if (raw.includes(key)) {
      if (key === "Each criterion topic must share a competency with the criterion" && raw.includes(`${key}: `)) {
        return { ...mapping, description: raw.split(`${key}: `)[1] };
      }
      return mapping;
    }
  }

  return {
    title: fallbackTitle,
    description: raw || "Vui lòng thử lại hoặc liên hệ quản trị viên hệ thống.",
  };
}

export function notifyAdminError(err: unknown, fallbackTitle = "Thao tác thất bại") {
  const { title, description } = formatAdminError(err, fallbackTitle);
  toast.error(title, {
    description,
    duration: 6500,
  });
}

export function notifyAdminSuccess(message: string, description?: string) {
  toast.success(message, {
    description,
    duration: 4000,
  });
}

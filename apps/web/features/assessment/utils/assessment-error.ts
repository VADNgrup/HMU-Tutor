export function formatAssessmentError(message: string, isStaff: boolean = false): { title: string; description: string } {
  const competencyDetail = message.split("Each criterion topic must share a competency with the criterion: ")[1];
  if (isStaff && competencyDetail) {
    return { title: "Cấu hình ca bệnh chưa hợp lệ (Lệch năng lực)", description: competencyDetail };
  }
  if (message.includes("Each criterion topic must share a competency with the criterion")) {
    if (isStaff) {
      return {
        title: "Cấu hình Ca bệnh chưa hợp lệ (Lệch Năng lực)",
        description: "Tiêu chí đánh giá và chuyên đề đào tạo chưa cùng Năng lực trong Cây đào tạo. Vui lòng vào trang Quản trị để hiệu chỉnh lại ca bệnh.",
      };
    }
    return {
      title: "Ca bệnh tạm thời chưa khả dụng",
      description: "Ca bệnh này đang được cập nhật nội dung. Bạn vui lòng chọn ca bệnh khác hoặc liên hệ Giảng viên hỗ trợ nhé.",
    };
  }

  if (message.includes("Mini-CEX requires a published case config") || message.includes("CBD requires a published config")) {
    if (isStaff) {
      return {
        title: "Ca bệnh chưa ban hành",
        description: "Ca bệnh đang ở trạng thái Bản nháp (DRAFT). Cần phê duyệt ban hành trước khi học viên có thể thi.",
      };
    }
    return {
      title: "Ca bệnh chưa mở",
      description: "Ca bệnh này chưa được mở cho học viên. Bạn vui lòng quay lại sau hoặc chọn bài học khác.",
    };
  }

  if (message.includes("A newer published config is available")) {
    return {
      title: "Đã có bản cập nhật mới",
      description: "Ca bệnh vừa có phiên bản cập nhật mới. Bạn vui lòng tải lại trang (F5) để tiếp tục.",
    };
  }

  if (
    message.includes("Active medical record not found") ||
    message.includes("Active assessment rubric not found") ||
    message.includes("Config requires the specified active")
  ) {
    if (isStaff) {
      return {
        title: "Dữ liệu liên kết bị lỗi",
        description: "Bệnh án hoặc Rubric tham chiếu không tồn tại, đã bị khóa hoặc sai lệch phiên bản.",
      };
    }
    return {
      title: "Ca bệnh đang được bảo trì",
      description: "Hệ thống đang đồng bộ dữ liệu cho ca bệnh này. Bạn vui lòng thử lại sau hoặc chọn ca khác nhé.",
    };
  }

  return {
    title: "Chưa thể bắt đầu ca thi",
    description: "Hệ thống chưa thể khởi tạo phòng thi lúc này. Bạn vui lòng thử lại sau ít phút hoặc chọn ca bệnh khác.",
  };
}

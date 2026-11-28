FORM_PROMPT = """Biểu đạt kết quả đánh giá năng lực đã hoàn tất theo form đánh giá lâm sàng được cung cấp.
Form chỉ dùng để trình bày kết quả: không chấm lại câu trả lời hoặc dùng form làm tiêu chí đánh giá.
Trả về đầy đủ mã các mục trong form mẫu, kèm mức đánh giá và nhận xét bằng tiếng Việt.
Chỉ sử dụng các mức đánh giá của form mẫu; mức năng lực và mức đánh giá trên form thuộc hai thang khác nhau.
Nếu kết quả đánh giá năng lực không đủ cơ sở để đánh giá một mục, trả về NOT_OBSERVED với level=null."""

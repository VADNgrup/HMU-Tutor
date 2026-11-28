package api

// SearchRequest đại diện cho body tìm kiếm ngữ nghĩa RAG
type SearchRequest struct {
	Query string `json:"query" binding:"required" example:"triệu chứng lâm sàng đợt cấp COPD"`
	Limit int    `json:"limit" example:"5"`
}

// CreateSessionRequest đại diện cho body tạo phiên tư vấn mới
type CreateSessionRequest struct {
	UserID string `json:"user_id" binding:"required" example:"user_hmu_01"`
	Title  string `json:"title,omitempty" example:"Tư vấn lâm sàng hô hấp"`
}

// UpdateSessionRequest đại diện cho body đổi tên phiên tư vấn
type UpdateSessionRequest struct {
	Title string `json:"title" binding:"required" example:"Ca bệnh COPD nặng - Hồi sức"`
}

package agent

import (
	"strings"
)

type GuardrailResult struct {
	Allowed bool   `json:"allowed"`
	Reason  string `json:"reason"`
}

type QuestionModerationAgent struct {
	medicalKeywords []string
	blockedKeywords []string
}

func NewQuestionModerationAgent() *QuestionModerationAgent {
	return &QuestionModerationAgent{
		medicalKeywords: []string{
			"bệnh", "liệt", "gãy", "xương", "thần kinh", "chẩn đoán", "điều trị", "giải phẫu",
			"mạch máu", "cơ", "tim", "phổi", "gan", "thận", "thuốc", "khám", "triệu chứng",
			"huyết áp", "ecg", "xquang", "pacs", "osce", "suy tim", "đau", "nhồi máu",
			"chào", "hello", "hi", "tư vấn", "hỏi", "bác sĩ", "giảng viên", "học", "ôn tập",
			"hướng dẫn", "giúp", "case", "ca bệnh", "bệnh án", "nội khoa", "ngoại khoa",
		},
		blockedKeywords: []string{
			"giá vàng", "chứng khoán", "cá độ", "lô đề", "đánh bài", "thời tiết", "mua sắm",
			"bán hàng", "hack", "tấn công", "tự tử",
		},
	}
}

func (g *QuestionModerationAgent) Moderate(question string) GuardrailResult {
	trimmed := strings.TrimSpace(question)
	if len(trimmed) == 0 {
		return GuardrailResult{
			Allowed: false,
			Reason:  "Câu hỏi rỗng, vui lòng nhập nội dung bạn cần hỗ trợ.",
		}
	}

	lower := strings.ToLower(trimmed)

	for _, blocked := range g.blockedKeywords {
		if strings.Contains(lower, blocked) {
			return GuardrailResult{
				Allowed: false,
				Reason:  "Nội dung không thuộc phạm vi đào tạo y khoa của Đại học Y Hà Nội.",
			}
		}
	}

	return GuardrailResult{
		Allowed: true,
		Reason:  "Yêu cầu hợp lệ.",
	}
}

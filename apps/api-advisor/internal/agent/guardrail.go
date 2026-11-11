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
		},
		blockedKeywords: []string{
			"giá vàng", "chứng khoán", "cá độ", "lô đề", "đánh bài", "thời tiết", "mua sắm",
		},
	}
}

func (g *QuestionModerationAgent) Moderate(question string) GuardrailResult {
	trimmed := strings.TrimSpace(question)
	if len(trimmed) == 0 {
		return GuardrailResult{
			Allowed: false,
			Reason:  "Câu hỏi rỗng, vui lòng nhập nội dung ca bệnh hoặc tình huống lâm sàng.",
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

	for _, med := range g.medicalKeywords {
		if strings.Contains(lower, med) {
			return GuardrailResult{
				Allowed: true,
				Reason:  "Câu hỏi y khoa hợp lệ.",
			}
		}
	}

	if len([]rune(trimmed)) >= 10 {
		return GuardrailResult{
			Allowed: true,
			Reason:  "Câu hỏi được tiếp nhận để phân tích lâm sàng.",
		}
	}

	return GuardrailResult{
		Allowed: false,
		Reason:  "Vui lòng cung cấp thêm ngữ cảnh hoặc triệu chứng lâm sàng chi tiết hơn.",
	}
}

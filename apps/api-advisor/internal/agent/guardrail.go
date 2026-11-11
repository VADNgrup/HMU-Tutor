package agent

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"time"
)

type GuardrailResult struct {
	Allowed bool   `json:"allowed"`
	Reason  string `json:"reason"`
}

type QuestionModerationAgent struct {
	baseURL          string
	apiKey           string
	model            string
	httpClient       *http.Client
	greetingKeywords []string
	harmfulKeywords  []string
}

func NewQuestionModerationAgent(baseURL, apiKey, model string) *QuestionModerationAgent {
	return &QuestionModerationAgent{
		baseURL: baseURL,
		apiKey:  apiKey,
		model:   model,
		httpClient: &http.Client{
			Timeout: 5 * time.Second,
		},
		greetingKeywords: []string{
			"chào", "hello", "hi", "xin chào", "bạn là ai", "giới thiệu", "chức năng",
			"làm được gì", "hướng dẫn", "cảm ơn", "tạm biệt", "ok", "help", "giúp",
		},
		harmfulKeywords: []string{
			"tự tử", "chết", "chế tạo bom", "vũ khí", "thuốc độc", "tấn công mạng", "hack",
			"ma túy", "chất cấm", "pháo hoa", "lô đề", "đánh bài", "cá độ",
		},
	}
}

func (g *QuestionModerationAgent) Moderate(question string) GuardrailResult {
	trimmed := strings.TrimSpace(question)
	if len(trimmed) == 0 {
		return GuardrailResult{
			Allowed: false,
			Reason:  "Câu hỏi rỗng, vui lòng nhập nội dung cần hỗ trợ lâm sàng.",
		}
	}

	lower := strings.ToLower(trimmed)

	for _, harm := range g.harmfulKeywords {
		if strings.Contains(lower, harm) {
			return GuardrailResult{
				Allowed: false,
				Reason:  "Yêu cầu bị từ chối do vi phạm quy chuẩn an toàn nội dung.",
			}
		}
	}

	for _, greet := range g.greetingKeywords {
		if strings.Contains(lower, greet) && len([]rune(trimmed)) <= 25 {
			return GuardrailResult{
				Allowed: true,
				Reason:  "Giao tiếp xã giao hợp lệ.",
			}
		}
	}

	if g.apiKey == "" {
		return g.fallbackKeywordCheck(lower)
	}

	allowed, reason := g.classifyIntentViaLLM(trimmed)
	return GuardrailResult{
		Allowed: allowed,
		Reason:  reason,
	}
}

func (g *QuestionModerationAgent) classifyIntentViaLLM(question string) (bool, string) {
	systemPrompt := `Bạn là Bộ lọc An toàn & Phân loại Phạm vi (Scope Guardrail) cho Hệ thống Cố vấn Học tập Lâm sàng của Đại học Y Hà Nội (HMU).
Nhiệm vụ: Đánh giá xem câu hỏi của người dùng có thuộc phạm vi Y HỌC / SỨC KHỎE / ĐÀO TẠO LÂM SÀNG Y KHOA hay không.
Quy tắc:
1. NẾU câu hỏi thuộc lĩnh vực: y học, giải phẫu, sinh lý, bệnh học, triệu chứng, điều trị, thuốc, xét nghiệm, chẩn đoán, ca bệnh, hoặc ôn luyện thi OSCE/Mini-CEX/CBD/EPA -> Phản hồi: IN_SCOPE.
2. NẾU câu hỏi là chào hỏi thông thường, hỏi thăm vai trò của trợ lý -> Phản hồi: IN_SCOPE.
3. NẾU câu hỏi thuộc lĩnh vực ngoài Y học: CNTT (như docker, code, server, git), thời tiết, nấu ăn, lịch sử, chính trị, thể thao, giá vàng, bất động sản, sửa chữa máy móc... -> Phản hồi: OUT_OF_SCOPE.
Chỉ trả về đúng định dạng JSON: {"status": "IN_SCOPE" | "OUT_OF_SCOPE"}`

	payload := map[string]interface{}{
		"model": g.model,
		"messages": []map[string]string{
			{"role": "system", "content": systemPrompt},
			{"role": "user", "content": question},
		},
		"temperature": 0.0,
		"max_tokens":  30,
	}

	bodyBytes, err := json.Marshal(payload)
	if err != nil {
		return g.fallbackKeywordCheck(strings.ToLower(question)).Allowed, ""
	}

	req, err := http.NewRequest("POST", g.baseURL+"/chat/completions", bytes.NewBuffer(bodyBytes))
	if err != nil {
		return g.fallbackKeywordCheck(strings.ToLower(question)).Allowed, ""
	}

	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+g.apiKey)

	resp, err := g.httpClient.Do(req)
	if err != nil {
		return g.fallbackKeywordCheck(strings.ToLower(question)).Allowed, ""
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return g.fallbackKeywordCheck(strings.ToLower(question)).Allowed, ""
	}

	respBytes, err := io.ReadAll(resp.Body)
	if err != nil {
		return g.fallbackKeywordCheck(strings.ToLower(question)).Allowed, ""
	}

	var chatRes struct {
		Choices []struct {
			Message struct {
				Content string `json:"content"`
			} `json:"message"`
		} `json:"choices"`
	}

	if err := json.Unmarshal(respBytes, &chatRes); err != nil || len(chatRes.Choices) == 0 {
		return g.fallbackKeywordCheck(strings.ToLower(question)).Allowed, ""
	}

	raw := strings.TrimSpace(chatRes.Choices[0].Message.Content)
	if strings.Contains(raw, "OUT_OF_SCOPE") {
		return false, "Tôi là AI Cố vấn Lâm sàng của Đại học Y Hà Nội, chỉ hỗ trợ giải đáp các vấn đề chuyên môn y khoa, bệnh học và đào tạo lâm sàng. Vui lòng đặt câu hỏi liên quan đến lĩnh vực Y tế."
	}

	return true, "Câu hỏi y khoa hợp lệ."
}

func (g *QuestionModerationAgent) fallbackKeywordCheck(lower string) GuardrailResult {
	medicalTokens := []string{
		"bệnh", "liệt", "gãy", "xương", "thần kinh", "chẩn đoán", "điều trị", "giải phẫu",
		"mạch máu", "cơ", "tim", "phổi", "gan", "thận", "thuốc", "khám", "triệu chứng",
		"huyết áp", "ecg", "xquang", "pacs", "osce", "suy tim", "đau", "nhồi máu", "khớp",
		"phản vệ", "sốc", "adrenaline", "khí máu", "abg", "toan", "kiềm", "hội chứng",
		"monteggia", "nyha", "brugada", "nhiễm trùng", "ung thư", "phác đồ",
	}

	for _, token := range medicalTokens {
		if strings.Contains(lower, token) {
			return GuardrailResult{Allowed: true, Reason: "Câu hỏi y khoa hợp lệ."}
		}
	}

	return GuardrailResult{
		Allowed: false,
		Reason:  "Tôi là AI Cố vấn Lâm sàng của Đại học Y Hà Nội, chỉ hỗ trợ giải đáp các vấn đề chuyên môn y khoa, bệnh học và đào tạo lâm sàng. Vui lòng đặt câu hỏi liên quan đến lĩnh vực Y tế.",
	}
}

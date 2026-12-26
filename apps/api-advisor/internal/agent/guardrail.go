package agent

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"time"

	"hmu/api-advisor/internal/storage"
)

type GuardrailResult struct {
	Allowed bool   `json:"allowed"`
	Reason  string `json:"reason"`
}

type QuestionModerationAgent struct {
	mongo           *storage.MongoDB
	baseURL         string
	apiKey          string
	model           string
	httpClient      *http.Client
	harmfulKeywords []string
	medicalTokens   []string
}

func (g *QuestionModerationAgent) SetMongo(m *storage.MongoDB) {
	g.mongo = m
}

func NewQuestionModerationAgent(baseURL, apiKey, model string) *QuestionModerationAgent {
	return &QuestionModerationAgent{
		baseURL: baseURL,
		apiKey:  apiKey,
		model:   model,
		httpClient: &http.Client{
			Timeout: 5 * time.Second,
		},
		harmfulKeywords: []string{
			"tự tử", "chết", "chế tạo bom", "vũ khí", "thuốc độc", "tấn công mạng", "hack",
			"ma túy", "chất cấm", "pháo hoa", "lô đề", "đánh bài", "cá độ",
		},
		medicalTokens: []string{
			"bệnh", "liệt", "gãy", "xương", "thần kinh", "chẩn đoán", "điều trị", "giải phẫu",
			"mạch máu", "cơ", "tim", "phổi", "gan", "thận", "thuốc", "khám", "triệu chứng",
			"huyết áp", "ecg", "xquang", "pacs", "osce", "suy tim", "đau", "nhồi máu", "khớp",
			"phản vệ", "sốc", "adrenaline", "khí máu", "abg", "toan", "kiềm", "hội chứng",
			"monteggia", "nyha", "brugada", "nhiễm trùng", "ung thư", "phác đồ",
			"lộ trình", "ôn tập", "năng lực", "bài thi", "học tập", "hồ sơ", "yếu", "điểm",
			"tiến độ", "cải thiện", "đánh giá", "mục tiêu", "level", "milestone",
			"chương trình đào tạo", "chương trình học", "học phần", "chuyên đề", "giáo trình", "học liệu",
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

	for _, token := range g.medicalTokens {
		if strings.Contains(lower, token) {
			return GuardrailResult{
				Allowed: true,
				Reason:  "Câu hỏi y khoa hợp lệ.",
			}
		}
	}

	if g.apiKey == "" {
		return GuardrailResult{
			Allowed: false,
			Reason:  "Cố vấn Y khoa HMU chỉ hỗ trợ giải đáp các vấn đề chuyên môn y học, bệnh học lâm sàng và đào tạo lộ trình năng lực. Vui lòng đặt câu hỏi chuyên môn.",
		}
	}

	allowed, reason := g.classifyIntentViaLLM(trimmed)
	return GuardrailResult{
		Allowed: allowed,
		Reason:  reason,
	}
}

func (g *QuestionModerationAgent) classifyIntentViaLLM(question string) (bool, string) {
	systemPrompt := `Bạn là Bộ lọc An toàn & Phân loại Phạm vi cho Hệ thống Cố vấn Lâm sàng của Đại học Y Hà Nội (HMU).
Nhiệm vụ: Đánh giá xem câu hỏi có thuộc phạm vi Y HỌC / LÂM SÀNG / ĐÀO TẠO NĂNG LỰC Y KHOA hay không.
Quy tắc:
1. NẾU câu hỏi thuộc lĩnh vực: y học, giải phẫu, sinh lý, bệnh học, triệu chứng, điều trị, thuốc, xét nghiệm, chẩn đoán, ca bệnh, hoặc hỏi về hồ sơ năng lực học viên, tôi yếu phần nào, lộ trình học tập, điểm số bài thi, chuyên đề cần ôn tập -> Phản hồi: IN_SCOPE.
2. NẾU câu hỏi là chào hỏi xã giao thông thường, hỏi chuyện phiếm, hoặc thuộc các lĩnh vực ngoài Y học -> Phản hồi: OUT_OF_SCOPE.
Chỉ trả về đúng định dạng JSON: {"status": "IN_SCOPE" | "OUT_OF_SCOPE"}`

	baseURL, apiKey, model := resolveLLMConfigFromMongo(g.mongo, "advisor_chat", g.baseURL, g.apiKey, g.model)

	payload := map[string]interface{}{
		"model": model,
		"messages": []map[string]string{
			{"role": "system", "content": systemPrompt},
			{"role": "user", "content": question},
		},
		"temperature": 0.0,
		"max_tokens":  30,
	}

	bodyBytes, err := json.Marshal(payload)
	if err != nil {
		return false, "Lỗi phân loại yêu cầu"
	}

	req, err := http.NewRequest("POST", baseURL+"/chat/completions", bytes.NewBuffer(bodyBytes))
	if err != nil {
		return false, "Lỗi kết nối bộ lọc an toàn"
	}

	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+apiKey)

	resp, err := g.httpClient.Do(req)
	if err != nil {
		return false, "Lỗi kết nối bộ lọc an toàn"
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return false, "Lỗi dịch vụ bộ lọc an toàn"
	}

	respBytes, err := io.ReadAll(resp.Body)
	if err != nil {
		return false, "Lỗi đọc dữ liệu bộ lọc an toàn"
	}

	var chatRes struct {
		Choices []struct {
			Message struct {
				Content string `json:"content"`
			} `json:"message"`
		} `json:"choices"`
	}

	if err := json.Unmarshal(respBytes, &chatRes); err != nil || len(chatRes.Choices) == 0 {
		return false, "Lỗi phản hồi bộ lọc an toàn"
	}

	raw := strings.TrimSpace(chatRes.Choices[0].Message.Content)
	if strings.Contains(raw, "OUT_OF_SCOPE") {
		return false, "Cố vấn Y khoa HMU chỉ hỗ trợ giải đáp các vấn đề chuyên môn y học, bệnh học lâm sàng và đào tạo lộ trình năng lực. Vui lòng đặt câu hỏi chuyên môn."
	}

	return true, "Câu hỏi y khoa hợp lệ."
}

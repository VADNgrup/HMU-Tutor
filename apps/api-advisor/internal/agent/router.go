package agent

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"time"
)

type RouteIntent string

const (
	IntentKnowledge    RouteIntent = "KNOWLEDGE"
	IntentLearningPath RouteIntent = "LEARNING_PATH"
	IntentCurriculum   RouteIntent = "CURRICULUM"
)

type RouterDecision struct {
	Intent         RouteIntent `json:"intent"`
	Entities       []string    `json:"entities"`
	NeedsWebSearch bool        `json:"needs_web_search"`
	Confidence     float64     `json:"confidence"`
	Reasoning      string      `json:"reasoning"`
}

type TutorRouter struct {
	baseURL    string
	apiKey     string
	model      string
	httpClient *http.Client
}

func NewTutorRouter(baseURL, apiKey, model string) *TutorRouter {
	return &TutorRouter{
		baseURL: baseURL,
		apiKey:  apiKey,
		model:   model,
		httpClient: &http.Client{
			Timeout: 8 * time.Second,
		},
	}
}

func (r *TutorRouter) Classify(question string, historySummary string) RouterDecision {
	trimmed := strings.TrimSpace(question)
	if trimmed == "" {
		return RouterDecision{
			Intent:     IntentKnowledge,
			Confidence: 1.0,
			Reasoning:  "empty query",
		}
	}

	if r.apiKey == "" {
		return r.fallbackRuleClassify(trimmed)
	}

	decision, err := r.classifyViaLLM(trimmed, historySummary)
	if err != nil {
		return r.fallbackRuleClassify(trimmed)
	}
	return decision
}

func (r *TutorRouter) fallbackRuleClassify(question string) RouterDecision {
	lower := strings.ToLower(question)

	learningKeywords := []string{
		"yếu", "điểm", "lộ trình", "tiến độ", "ôn tập", "kết quả",
		"bài thi", "năng lực", "khuyên", "cải thiện", "đánh giá",
		"mục tiêu", "level", "milestone", "hồ sơ", "chưa đạt", "học gì tiếp",
	}
	for _, kw := range learningKeywords {
		if strings.Contains(lower, kw) {
			return RouterDecision{
				Intent:         IntentLearningPath,
				Entities:       []string{kw},
				NeedsWebSearch: false,
				Confidence:     0.85,
				Reasoning:      "matched learning path keyword",
			}
		}
	}

	curriculumKeywords := []string{
		"chương trình học", "chương trình đào tạo", "học phần", "chuyên đề",
		"giáo trình", "sách giáo khoa", "tài liệu", "kho học liệu", "môn học",
	}
	for _, kw := range curriculumKeywords {
		if strings.Contains(lower, kw) {
			return RouterDecision{
				Intent:         IntentCurriculum,
				Entities:       []string{kw},
				NeedsWebSearch: false,
				Confidence:     0.85,
				Reasoning:      "matched curriculum/textbook keyword",
			}
		}
	}

	return RouterDecision{
		Intent:         IntentKnowledge,
		Entities:       []string{question},
		NeedsWebSearch: false,
		Confidence:     0.8,
		Reasoning:      "default clinical knowledge inquiry",
	}
}

func (r *TutorRouter) classifyViaLLM(question string, historySummary string) (RouterDecision, error) {
	systemPrompt := `Bạn là Bộ điều phối ý định và phân loại thực thể cho Cố vấn Y khoa Đại học Y Hà Nội (HMU).
Nhiệm vụ: Phân loại câu hỏi của người học vào đúng 1 trong 3 nhóm ý định nghiệp vụ:

1. "LEARNING_PATH": Câu hỏi xoay quanh hồ sơ, năng lực cá nhân và lộ trình học tập của học viên:
   - Điểm số bài thi, chuyên đề yếu, lỗ hổng kiến thức, tiến độ học hiện tại, level năng lực.
   - Hỏi nên học bài gì tiếp theo, gợi ý lộ trình ôn thi, phương pháp cải thiện kỹ năng.

2. "CURRICULUM": Câu hỏi về chương trình đào tạo, danh sách học phần, chuyên đề, khung năng lực, giáo trình, sách/tài liệu có trong hệ thống HMU.

3. "KNOWLEDGE": Câu hỏi về tri thức y khoa, cơ chế sinh bệnh, triệu chứng, giải phẫu, phác đồ điều trị, dược lý, cận lâm sàng, biện luận chẩn đoán ca bệnh.

Đồng thời trích xuất danh sách thực thể chính (entities). Luôn đặt needs_web_search = false (chỉ dùng nguồn nội bộ KG/DB).

Bắt buộc trả về đúng định dạng JSON:
{"intent": "KNOWLEDGE" | "LEARNING_PATH" | "CURRICULUM", "entities": ["tên_thực_thể"], "needs_web_search": false, "confidence": 0.95, "reasoning": "ngắn gọn"}`

	userPrompt := question
	if historySummary != "" {
		userPrompt = "Lịch sử hội thoại trước:\n" + historySummary + "\n\nCâu hỏi hiện tại:\n" + question
	}

	payload := map[string]interface{}{
		"model": r.model,
		"messages": []map[string]string{
			{"role": "system", "content": systemPrompt},
			{"role": "user", "content": userPrompt},
		},
		"temperature": 0.0,
		"response_format": map[string]string{
			"type": "json_object",
		},
	}

	reqBytes, err := json.Marshal(payload)
	if err != nil {
		return RouterDecision{}, err
	}

	httpReq, err := http.NewRequest("POST", r.baseURL+"/chat/completions", bytes.NewBuffer(reqBytes))
	if err != nil {
		return RouterDecision{}, err
	}
	httpReq.Header.Set("Content-Type", "application/json")
	httpReq.Header.Set("Authorization", "Bearer "+r.apiKey)

	resp, err := r.httpClient.Do(httpReq)
	if err != nil {
		return RouterDecision{}, err
	}
	defer resp.Body.Close()

	bodyBytes, err := io.ReadAll(resp.Body)
	if err != nil {
		return RouterDecision{}, err
	}

	var chatResp struct {
		Choices []struct {
			Message struct {
				Content string `json:"content"`
			} `json:"message"`
		} `json:"choices"`
	}

	if err := json.Unmarshal(bodyBytes, &chatResp); err != nil {
		return RouterDecision{}, err
	}

	if len(chatResp.Choices) == 0 {
		return RouterDecision{}, io.ErrUnexpectedEOF
	}

	var result RouterDecision
	content := strings.TrimSpace(chatResp.Choices[0].Message.Content)
	if err := json.Unmarshal([]byte(content), &result); err != nil {
		return RouterDecision{}, err
	}

	if result.Intent != IntentKnowledge && result.Intent != IntentLearningPath && result.Intent != IntentCurriculum {
		result.Intent = IntentKnowledge
	}

	return result, nil
}

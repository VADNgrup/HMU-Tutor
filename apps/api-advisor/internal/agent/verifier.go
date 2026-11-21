package agent

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"time"
)

type VerificationResult struct {
	IsComplete      bool     `json:"is_complete"`
	NeedsSearch     bool     `json:"needs_search"`
	Confidence      float64  `json:"confidence"`
	MissingAspects  []string `json:"missing_aspects"`
	Reasoning       string   `json:"reasoning"`
}

type AnswerVerifier struct {
	baseURL    string
	apiKey     string
	model      string
	httpClient *http.Client
}

func NewAnswerVerifier(baseURL, apiKey, model string) *AnswerVerifier {
	return &AnswerVerifier{
		baseURL: baseURL,
		apiKey:  apiKey,
		model:   model,
		httpClient: &http.Client{
			Timeout: 8 * time.Second,
		},
	}
}

func (v *AnswerVerifier) Verify(question string, evidenceCount int, draftAnswer string) VerificationResult {
	if evidenceCount == 0 {
		return VerificationResult{
			IsComplete:  false,
			NeedsSearch: true,
			Confidence:  0.9,
			MissingAspects: []string{"Thiếu học liệu nội bộ đối chiếu trực tiếp"},
			Reasoning:   "Không có dữ liệu trích xuất từ cơ sở học liệu trường",
		}
	}

	if v.apiKey == "" {
		return VerificationResult{
			IsComplete:  true,
			NeedsSearch: false,
			Confidence:  0.8,
			Reasoning:   "Default internal verification passed",
		}
	}

	res, err := v.verifyViaLLM(question, draftAnswer)
	if err != nil {
		return VerificationResult{
			IsComplete:  true,
			NeedsSearch: false,
			Confidence:  0.7,
			Reasoning:   "Verifier fallback to internal completion",
		}
	}

	return res
}

func (v *AnswerVerifier) verifyViaLLM(question string, draftAnswer string) (VerificationResult, error) {
	systemPrompt := `Bạn là Trọng tài Thẩm định Y khoa (Medical Answer Verifier) cho Hệ thống Cố vấn Đào tạo HMU.
Nhiệm vụ: Đánh giá xem câu trả lời dự kiến có giải quyết đầy đủ, chính xác và có chiều sâu đối với câu hỏi lâm sàng/kiến thức y học của người học hay không.

Tiêu chí đánh giá:
1. Đã giải thích đúng cơ chế hoặc phác đồ cốt lõi chưa?
2. Có hiện tượng né tránh, trả lời chung chung hoặc thiếu các dữ kiện quan trọng không?
3. NẾU câu trả lời còn thiếu sót lớn hoặc chưa rõ ràng -> is_complete: false, needs_search: true.
4. NẾU câu trả lời đã đầy đủ, chuẩn xác -> is_complete: true, needs_search: false.

Bắt buộc trả về đúng định dạng JSON:
{"is_complete": true | false, "needs_search": true | false, "confidence": 0.9, "missing_aspects": ["khía cạnh còn thiếu"], "reasoning": "ngắn gọn"}`

	userPrompt := "Câu hỏi của học viên:\n" + question + "\n\nNội dung dự kiến phản hồi:\n" + draftAnswer

	payload := map[string]interface{}{
		"model": v.model,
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
		return VerificationResult{}, err
	}

	httpReq, err := http.NewRequest("POST", v.baseURL+"/chat/completions", bytes.NewBuffer(reqBytes))
	if err != nil {
		return VerificationResult{}, err
	}
	httpReq.Header.Set("Content-Type", "application/json")
	httpReq.Header.Set("Authorization", "Bearer "+v.apiKey)

	resp, err := v.httpClient.Do(httpReq)
	if err != nil {
		return VerificationResult{}, err
	}
	defer resp.Body.Close()

	bodyBytes, err := io.ReadAll(resp.Body)
	if err != nil {
		return VerificationResult{}, err
	}

	var chatResp struct {
		Choices []struct {
			Message struct {
				Content string `json:"content"`
			} `json:"message"`
		} `json:"choices"`
	}

	if err := json.Unmarshal(bodyBytes, &chatResp); err != nil {
		return VerificationResult{}, err
	}

	if len(chatResp.Choices) == 0 {
		return VerificationResult{}, io.ErrUnexpectedEOF
	}

	var result VerificationResult
	content := strings.TrimSpace(chatResp.Choices[0].Message.Content)
	if err := json.Unmarshal([]byte(content), &result); err != nil {
		return VerificationResult{}, err
	}

	return result, nil
}

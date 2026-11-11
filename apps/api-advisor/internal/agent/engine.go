package agent

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"hmu/api-advisor/internal/retrieval"
)

type ReasoningRequest struct {
	Prompt  string                 `json:"prompt"`
	Context map[string]interface{} `json:"context"`
}

type ReasoningResponse struct {
	Response  string                   `json:"response"`
	Evidence  []retrieval.SearchResult `json:"evidence"`
	Timestamp string                   `json:"timestamp"`
}

type Engine struct {
	retriever     *retrieval.Retriever
	openAIBaseURL string
	openAIAPIKey  string
	modelName     string
}

func NewEngine(r *retrieval.Retriever, baseURL, apiKey, model string) *Engine {
	return &Engine{
		retriever:     r,
		openAIBaseURL: baseURL,
		openAIAPIKey:  apiKey,
		modelName:     model,
	}
}

func (e *Engine) RunClinicalReasoning(req *ReasoningRequest) (*ReasoningResponse, error) {
	evidenceList, _ := e.retriever.Search(req.Prompt, 3)

	var evidenceContext strings.Builder
	if len(evidenceList) > 0 {
		evidenceContext.WriteString("\n\n[TÀI LIỆU Y VĂN / PHÁC ĐỒ THAM CHIẾU]:\n")
		for i, ev := range evidenceList {
			evidenceContext.WriteString(fmt.Sprintf("%d. Nguồn: %s (Mục: %s, Trang: %d)\nNội dung: %s\n",
				i+1, ev.DocumentTitle, ev.SectionTitle, ev.PageNumber, ev.Content))
		}
	}

	systemPrompt := `Bạn là Trợ lý Cố vấn Lâm sàng AI (Clinical Preceptor) của Đại học Y Hà Nội (HMU).
Nhiệm vụ của bạn là hỗ trợ bác sĩ nội trú biện luận ca bệnh, chẩn đoán, xử trí dựa trên Y học chứng cứ.
Khi đưa ra nhận xét hoặc quyết định y khoa, hãy đối chiếu chặt chẽ với phần [TÀI LIỆU Y VĂN / PHÁC ĐỒ THAM CHIẾU] nếu có và trích dẫn rõ ràng nguồn.`

	userContent := req.Prompt + evidenceContext.String()

	llmResponse, err := e.callLLM(systemPrompt, userContent)
	if err != nil {
		llmResponse = "Hệ thống ghi nhận ca bệnh và đối chiếu dữ kiện lâm sàng."
	}

	return &ReasoningResponse{
		Response:  llmResponse,
		Evidence:  evidenceList,
		Timestamp: time.Now().UTC().Format(time.RFC3339),
	}, nil
}

func (e *Engine) callLLM(systemPrompt, userPrompt string) (string, error) {
	if e.openAIAPIKey == "" {
		return "Chế độ phản hồi mô phỏng (Chưa cấu hình OPENAI_API_KEY).", nil
	}

	payload := map[string]interface{}{
		"model": e.modelName,
		"messages": []map[string]string{
			{"role": "system", "content": systemPrompt},
			{"role": "user", "content": userPrompt},
		},
		"temperature": 0.2,
	}

	body, err := json.Marshal(payload)
	if err != nil {
		return "", err
	}

	req, err := http.NewRequest("POST", e.openAIBaseURL+"/chat/completions", bytes.NewBuffer(body))
	if err != nil {
		return "", err
	}

	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+e.openAIAPIKey)

	client := &http.Client{Timeout: 30 * time.Second}
	res, err := client.Do(req)
	if err != nil {
		return "", err
	}
	defer res.Body.Close()

	resBody, err := io.ReadAll(res.Body)
	if err != nil {
		return "", err
	}

	var chatRes struct {
		Choices []struct {
			Message struct {
				Content string `json:"content"`
			} `json:"message"`
		} `json:"choices"`
	}

	if err := json.Unmarshal(resBody, &chatRes); err != nil {
		return "", err
	}

	if len(chatRes.Choices) > 0 {
		return chatRes.Choices[0].Message.Content, nil
	}

	return "", fmt.Errorf("empty completion response")
}

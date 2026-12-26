package agent

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"net/url"
	"strings"
	"time"

	"go.mongodb.org/mongo-driver/bson"
	"hmu/api-advisor/internal/retrieval"
	"hmu/api-advisor/internal/storage"
)

type ReasoningRequest struct {
	Prompt  string                 `json:"prompt" example:"Chẩn đoán phân biệt hội chứng suy hô hấp cấp"`
	Context map[string]interface{} `json:"context,omitempty"`
}

type ReasoningResponse struct {
	Response  string                   `json:"response"`
	Evidence  []retrieval.SearchResult `json:"evidence"`
	Timestamp string                   `json:"timestamp"`
}

type Engine struct {
	retriever     *retrieval.Retriever
	mongo         *storage.MongoDB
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

func (e *Engine) SetMongo(m *storage.MongoDB) {
	e.mongo = m
}

func (e *Engine) resolveLLMConfig() (baseURL, apiKey, model string) {
	return resolveLLMConfigFromMongo(e.mongo, "advisor_chat", e.openAIBaseURL, e.openAIAPIKey, e.modelName)
}

func isEndpointReachable(rawURL string) bool {
	u, err := url.Parse(rawURL)
	if err != nil || u.Host == "" {
		return false
	}
	hostPort := u.Host
	if _, _, err := net.SplitHostPort(hostPort); err != nil {
		if u.Scheme == "https" {
			hostPort = net.JoinHostPort(u.Hostname(), "443")
		} else {
			hostPort = net.JoinHostPort(u.Hostname(), "80")
		}
	}
	conn, err := net.DialTimeout("tcp", hostPort, 800*time.Millisecond)
	if err != nil {
		return false
	}
	_ = conn.Close()
	return true
}

func resolveLLMConfigFromMongo(m *storage.MongoDB, fnName, fallbackBaseURL, fallbackAPIKey, fallbackModel string) (baseURL, apiKey, model string) {
	baseURL = fallbackBaseURL
	apiKey = fallbackAPIKey
	model = fallbackModel

	if m == nil || m.Database == nil {
		return
	}

	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()

	var doc struct {
		Config map[string]struct {
			InheritDefault bool   `bson:"inherit_default"`
			ModelName      string `bson:"model_name"`
			APIKey         string `bson:"api_key"`
			BaseURL        string `bson:"base_url"`
		} `bson:"config"`
	}

	err := m.Database.Collection("web_setting").FindOne(ctx, bson.M{"name": "llm-provider-config"}).Decode(&doc)
	if err != nil || doc.Config == nil {
		return
	}

	fnCfg, ok := doc.Config[fnName]
	if !ok || fnCfg.InheritDefault {
		fnCfg = doc.Config["default"]
	}

	cfgKey := apiKey
	if fnCfg.APIKey != "" {
		cfgKey = fnCfg.APIKey
	} else if defCfg, hasDef := doc.Config["default"]; hasDef && defCfg.APIKey != "" {
		cfgKey = defCfg.APIKey
	}

	cfgModel := model
	if fnCfg.ModelName != "" {
		cfgModel = fnCfg.ModelName
	} else if defCfg, hasDef := doc.Config["default"]; hasDef && defCfg.ModelName != "" {
		cfgModel = defCfg.ModelName
	}

	cfgBase := baseURL
	if fnCfg.BaseURL != "" {
		cfgBase = strings.TrimRight(fnCfg.BaseURL, "/")
	} else if defCfg, hasDef := doc.Config["default"]; hasDef && defCfg.BaseURL != "" {
		cfgBase = strings.TrimRight(defCfg.BaseURL, "/")
	}

	if cfgBase != "" && cfgBase != strings.TrimRight(fallbackBaseURL, "/") && !isEndpointReachable(cfgBase) {
		log.Printf("[LLM Config] Endpoint %s from web_setting is unreachable from this host; using fallback .env endpoint %s (%s)", cfgBase, fallbackBaseURL, fallbackModel)
		return fallbackBaseURL, fallbackAPIKey, fallbackModel
	}

	return cfgBase, cfgKey, cfgModel
}

func (e *Engine) RunClinicalReasoning(req *ReasoningRequest) (*ReasoningResponse, error) {
	evidenceList, _ := e.retriever.Search(req.Prompt, 3)

	var evidenceContext strings.Builder
	var imageURLs []string
	if len(evidenceList) > 0 {
		evidenceContext.WriteString("\n\n[TÀI LIỆU Y VĂN / PHÁC ĐỒ THAM CHIẾU]:\n")
		for i, ev := range evidenceList {
			evidenceContext.WriteString(fmt.Sprintf("%d. Nguồn: %s (Mục: %s, Trang: %d)\nNội dung: %s\n",
				i+1, ev.DocumentTitle, ev.SectionTitle, ev.PageNumber, ev.Content))
			for _, img := range ev.Images {
				if img.URL != "" {
					imageURLs = append(imageURLs, img.URL)
				}
			}
		}
	}

	systemPrompt := `Bạn là Trợ lý Cố vấn Lâm sàng AI (Clinical Preceptor) của Đại học Y Hà Nội (HMU).
Nhiệm vụ của bạn là hỗ trợ bác sĩ nội trú biện luận ca bệnh, chẩn đoán, giải phẫu và xử trí dựa trên Y học chứng cứ.
Nếu có hình ảnh y khoa đính kèm từ tài liệu, hãy quan sát và đưa ra nhận xét, liên hệ trực tiếp với tổn thương/đặc điểm lâm sàng trong ảnh.
Quy tắc nguồn tham chiếu:
Ở cuối phản hồi, luôn tạo một mục riêng theo định dạng Markdown để trích dẫn nguồn dựa trên ngữ cảnh đã cung cấp:
---
**Nguồn tham khảo:**
- Nếu có tài liệu nội bộ: trích dẫn rõ ràng, ví dụ: Giáo trình/Tài liệu: [Tên tài liệu], Mục: [Tên mục], Trang [Trang].
- Nếu có thông tin tham khảo ngoài: trích dẫn rõ ràng nguồn y văn/khuyến cáo (ví dụ: Khuyến cáo chuyên môn: Bộ Y Tế / PubMed / Hội Tim Mạch Học...).
- Nếu có suy luận từ đồ thị tri thức: trích dẫn mối liên hệ bệnh học rõ ràng (ví dụ: Cơ chế liên quan: [Tên thực thể A] liên kết [Tên thực thể B]).
Tuyệt đối không tự bịa đặt nguồn ngoài ngữ cảnh được cung cấp. Trả lời rõ ràng, logic, có căn cứ khoa học.`

	userContent := req.Prompt + evidenceContext.String()

	llmResponse, err := e.callLLM(systemPrompt, userContent, imageURLs...)
	if err != nil {
		llmResponse = "Hệ thống ghi nhận ca bệnh và đối chiếu dữ kiện lâm sàng."
	}

	return &ReasoningResponse{
		Response:  llmResponse,
		Evidence:  evidenceList,
		Timestamp: time.Now().UTC().Format(time.RFC3339),
	}, nil
}

func (e *Engine) callLLM(systemPrompt, userPrompt string, imageURLs ...string) (string, error) {
	if e.openAIAPIKey == "" {
		return "Chế độ phản hồi mô phỏng (Chưa cấu hình OPENAI_API_KEY).", nil
	}

	var userMessageContent interface{} = userPrompt
	if len(imageURLs) > 0 {
		parts := []map[string]interface{}{
			{"type": "text", "text": userPrompt},
		}
		for _, imgURL := range imageURLs {
			if strings.TrimSpace(imgURL) != "" {
				parts = append(parts, map[string]interface{}{
					"type": "image_url",
					"image_url": map[string]string{
						"url": imgURL,
					},
				})
			}
		}
		userMessageContent = parts
	}

	payload := map[string]interface{}{
		"model": e.modelName,
		"messages": []map[string]interface{}{
			{"role": "system", "content": systemPrompt},
			{"role": "user", "content": userMessageContent},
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

func (e *Engine) StreamLLM(systemPrompt, userPrompt string, onDelta func(string) error, imageURLs ...string) error {
	if e.openAIAPIKey == "" {
		mockText := "Hệ thống đang hoạt động ở chế độ mô phỏng. Đây là phản hồi lâm sàng dựa trên dữ liệu đối chiếu."
		words := strings.Fields(mockText)
		for _, w := range words {
			if err := onDelta(w + " "); err != nil {
				return err
			}
			time.Sleep(30 * time.Millisecond)
		}
		return nil
	}

	var userMessageContent interface{} = userPrompt
	if len(imageURLs) > 0 {
		parts := []map[string]interface{}{
			{"type": "text", "text": userPrompt},
		}
		for _, imgURL := range imageURLs {
			if strings.TrimSpace(imgURL) != "" {
				parts = append(parts, map[string]interface{}{
					"type": "image_url",
					"image_url": map[string]string{
						"url": imgURL,
					},
				})
			}
		}
		userMessageContent = parts
	}

	baseURL, apiKey, model := e.resolveLLMConfig()

	payload := map[string]interface{}{
		"model": model,
		"messages": []map[string]interface{}{
			{"role": "system", "content": systemPrompt},
			{"role": "user", "content": userMessageContent},
		},
		"temperature": 0.2,
		"stream":      true,
	}

	body, err := json.Marshal(payload)
	if err != nil {
		return err
	}

	req, err := http.NewRequest("POST", baseURL+"/chat/completions", bytes.NewBuffer(body))
	if err != nil {
		return err
	}

	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+apiKey)

	client := &http.Client{Timeout: 60 * time.Second}
	res, err := client.Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()

	if res.StatusCode != http.StatusOK {
		resBody, _ := io.ReadAll(res.Body)
		_ = onDelta("Đã có sự cố khi kết nối tới dịch vụ AI. Vui lòng thử lại sau.")
		return fmt.Errorf("openai error status: %d, body: %s", res.StatusCode, string(resBody))
	}

	reader := bufio.NewReader(res.Body)
	for {
		line, err := reader.ReadString('\n')
		if err != nil {
			if err == io.EOF {
				break
			}
			return err
		}

		line = strings.TrimSpace(line)
		if line == "" {
			continue
		}

		if !strings.HasPrefix(line, "data: ") {
			continue
		}

		dataStr := strings.TrimPrefix(line, "data: ")
		if dataStr == "[DONE]" {
			break
		}

		var streamChunk struct {
			Choices []struct {
				Delta struct {
					Content string `json:"content"`
				} `json:"delta"`
			} `json:"choices"`
		}

		if err := json.Unmarshal([]byte(dataStr), &streamChunk); err != nil {
			continue
		}

		if len(streamChunk.Choices) > 0 && streamChunk.Choices[0].Delta.Content != "" {
			if err := onDelta(streamChunk.Choices[0].Delta.Content); err != nil {
				return err
			}
		}
	}

	return nil
}

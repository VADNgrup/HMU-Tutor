package agent

import (
	"context"
	"fmt"
	"strings"
	"sync"
	"time"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo/options"

	"hmu/api-advisor/internal/graph"
	"hmu/api-advisor/internal/mcp"
	"hmu/api-advisor/internal/retrieval"
	"hmu/api-advisor/internal/storage"
)

type MultiAgentConsultationRequest struct {
	SessionID string                 `json:"session_id,omitempty" example:"sess_123"`
	UserID    string                 `json:"user_id" binding:"required" example:"user_hmu_01"`
	Question  string                 `json:"question" binding:"required" example:"Bệnh nhân nam 65 tuổi khó thở, rale ẩm hai đáy phổi. Cần xử trí và chẩn đoán phân biệt gì?"`
	Context   map[string]interface{} `json:"-" swaggerignore:"true"`
	Mode      string                 `json:"mode,omitempty"`
	Stream    bool                   `json:"stream,omitempty" example:"false"`
}

type MultiAgentConsultationResponse struct {
	SessionID       string                   `json:"session_id"`
	Question        string                   `json:"question"`
	Moderation      GuardrailResult          `json:"moderation"`
	Route           RouterDecision           `json:"route"`
	GraphRelations  []graph.GraphRelation    `json:"graph_relations"`
	DatabaseChunks  []retrieval.SearchResult `json:"database_chunks"`
	WebSources      []WebSearchResult        `json:"web_sources"`
	ThirdPartyMCP   *mcp.JSONRPCResponse     `json:"mcp,omitempty"`
	AdvisorAnalysis string                   `json:"advisor_analysis"`
	Timestamp       string                   `json:"timestamp"`
}

type StreamCallback func(eventType string, data interface{}) error

type OrchestratorAgent struct {
	moderator *QuestionModerationAgent
	router    *TutorRouter
	verifier  *AnswerVerifier
	kgAgent   *graph.KnowledgeGraphAgent
	retriever *retrieval.Retriever
	webAgent  *WebSearchAgent
	mcpAgent  *MCPAgent
	advisor   *Engine
	mongo     *storage.MongoDB
}

func NewOrchestratorAgent(
	mod *QuestionModerationAgent,
	router *TutorRouter,
	verifier *AnswerVerifier,
	kg *graph.KnowledgeGraphAgent,
	ret *retrieval.Retriever,
	web *WebSearchAgent,
	mcp *MCPAgent,
	adv *Engine,
	mongo *storage.MongoDB,
) *OrchestratorAgent {
	return &OrchestratorAgent{
		moderator: mod,
		router:    router,
		verifier:  verifier,
		kgAgent:   kg,
		retriever: ret,
		webAgent:  web,
		mcpAgent:  mcp,
		advisor:   adv,
		mongo:     mongo,
	}
}

func (o *OrchestratorAgent) buildSynthesisContext(
	graphRels []graph.GraphRelation,
	dbChunks []retrieval.SearchResult,
	webSources []WebSearchResult,
	mcpRes *mcp.JSONRPCResponse,
) string {
	var sb strings.Builder

	if len(graphRels) > 0 {
		sb.WriteString("\n[ĐỒ THỊ TRI THỨC GIẢI PHẪU / BỆNH HỌC (KNOWLEDGE GRAPH)]:\n")
		for _, gr := range graphRels {
			sb.WriteString(fmt.Sprintf("- (%s) --[%s]--> (%s)\n", gr.Source, gr.Relation, gr.Target))
		}
	}

	if len(dbChunks) > 0 {
		sb.WriteString("\n[TÀI LIỆU Y VĂN / SÁCH GIÁO KHOA NỘI BỘ (MONGODB)]:\n")
		for _, ch := range dbChunks {
			sb.WriteString(fmt.Sprintf("- [%s, Mục: %s, Trang %d]: %s\n", ch.DocumentTitle, ch.SectionTitle, ch.PageNumber, ch.Content))
		}
	}

	if len(webSources) > 0 {
		sb.WriteString("\n[THÔNG TIN THAM KHẢO NGOÀI (Y HỌC CHỨNG CỨ / BỘ Y TẾ / PUBMED)]:\n")
		for _, ws := range webSources {
			sb.WriteString(fmt.Sprintf("- Nguồn: %s (%s)\n  Tóm tắt: %s\n", ws.Source, ws.Title, ws.Snippet))
		}
	}

	if mcpRes != nil && mcpRes.Result != nil {
		systemName, _ := mcpRes.Result["system"].(string)
		sb.WriteString(fmt.Sprintf("\n[DỮ LIỆU BỔ TRỢ TỪ %s]: %v\n", systemName, mcpRes.Result["findings"]))
	}

	return sb.String()
}

func (o *OrchestratorAgent) fetchRecentChatHistory(sessionID string) string {
	if o.mongo == nil || o.mongo.Messages == nil || strings.TrimSpace(sessionID) == "" {
		return ""
	}

	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	opts := options.Find().SetSort(bson.D{{Key: "created_at", Value: -1}}).SetLimit(6)
	cursor, err := o.mongo.Messages.Find(ctx, bson.M{"session_id": sessionID}, opts)
	if err != nil {
		return ""
	}
	defer cursor.Close(ctx)

	var msgs []storage.ChatMessage
	if err := cursor.All(ctx, &msgs); err != nil || len(msgs) == 0 {
		return ""
	}

	// Đảo lại thứ tự thời gian từ cũ đến mới
	for i, j := 0, len(msgs)-1; i < j; i, j = i+1, j-1 {
		msgs[i], msgs[j] = msgs[j], msgs[i]
	}

	var sb strings.Builder
	sb.WriteString("\n[LỊCH SỬ TRAO ĐỔI TRONG PHIÊN HIỆN TẠI]:\n")
	for _, m := range msgs {
		role := "Bác sĩ / Học viên"
		if m.Sender == "ai" {
			role = "Cố vấn AI"
		}
		text := strings.TrimSpace(m.Text)
		if len(text) > 400 {
			text = text[:400] + "..."
		}
		sb.WriteString(fmt.Sprintf("- %s: %s\n", role, text))
	}

	return sb.String()
}

func (o *OrchestratorAgent) fetchLearningProfileContext(userID string) string {
	if o.mongo == nil || o.mongo.Database == nil {
		return ""
	}

	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	var filter bson.M
	if oid, err := primitive.ObjectIDFromHex(userID); err == nil {
		filter = bson.M{"user_id": oid}
	} else if strings.TrimSpace(userID) != "" && userID != "guest_learner" {
		filter = bson.M{"user_id": userID}
	}

	var profileDoc bson.M
	var err error
	if len(filter) > 0 {
		err = o.mongo.Database.Collection("tutor_learning_profiles").FindOne(ctx, filter).Decode(&profileDoc)
	}
	if err != nil || len(profileDoc) == 0 {
		_ = o.mongo.Database.Collection("tutor_learning_profiles").FindOne(ctx, bson.M{}).Decode(&profileDoc)
	}
	if len(profileDoc) == 0 {
		return ""
	}

	var sb strings.Builder
	sb.WriteString("\n[HỒ SƠ NĂNG LỰC & LỖ HỔNG KIẾN THỨC CỦA HỌC VIÊN]:\n")

	if specialty, ok := profileDoc["specialty_code"].(string); ok && specialty != "" {
		sb.WriteString(fmt.Sprintf("- Chuyên khoa: %s\n", specialty))
	}

	if steps, ok := profileDoc["path_steps"].(primitive.A); ok && len(steps) > 0 {
		sb.WriteString("- Các chuyên đề và năng lực cần củng cố ưu tiên:\n")
		for i, st := range steps {
			if i >= 4 {
				break
			}
			if stepMap, ok := st.(primitive.M); ok {
				if content, ok := stepMap["content"].(primitive.M); ok {
					title, _ := content["title"].(string)
					topic, _ := content["topic"].(string)
					desc, _ := content["description"].(string)
					sb.WriteString(fmt.Sprintf("  + %s (Chủ đề: %s): %s\n", title, topic, desc))
				}
			}
		}
	}

	return sb.String()
}

func (o *OrchestratorAgent) fetchFastResources(question string) ([]graph.GraphRelation, []retrieval.SearchResult) {
	var (
		wg        sync.WaitGroup
		graphRels []graph.GraphRelation
		dbChunks  []retrieval.SearchResult
		mu        sync.Mutex
	)

	wg.Add(2)

	go func() {
		defer wg.Done()
		if o.kgAgent != nil {
			rels, _ := o.kgAgent.MultiHopSearch(question)
			mu.Lock()
			graphRels = rels
			mu.Unlock()
		}
	}()

	go func() {
		defer wg.Done()
		if o.retriever != nil {
			chunks, _ := o.retriever.Search(question, 3)
			mu.Lock()
			dbChunks = chunks
			mu.Unlock()
		}
	}()

	wg.Wait()
	return graphRels, dbChunks
}

func (o *OrchestratorAgent) fetchDeepResources(question string, needsWeb bool) (
	[]graph.GraphRelation,
	[]retrieval.SearchResult,
	[]WebSearchResult,
	*mcp.JSONRPCResponse,
) {
	var (
		wg         sync.WaitGroup
		graphRels  []graph.GraphRelation
		dbChunks   []retrieval.SearchResult
		webResults []WebSearchResult
		mcpRes     *mcp.JSONRPCResponse
		mu         sync.Mutex
	)

	wg.Add(2)

	go func() {
		defer wg.Done()
		if o.kgAgent != nil {
			rels, _ := o.kgAgent.MultiHopSearch(question)
			mu.Lock()
			graphRels = rels
			mu.Unlock()
		}
	}()

	go func() {
		defer wg.Done()
		if o.retriever != nil {
			chunks, _ := o.retriever.Search(question, 3)
			mu.Lock()
			dbChunks = chunks
			mu.Unlock()
		}
	}()

	wg.Wait()

	if o.verifier != nil {
		verifyRes := o.verifier.Verify(question, len(dbChunks), "")
		if verifyRes.NeedsSearch {
			needsWeb = true
		}
	} else if len(dbChunks) == 0 {
		needsWeb = true
	}

	if needsWeb && o.webAgent != nil {
		webResults, _ = o.webAgent.Search(question, 3)
	}

	return graphRels, dbChunks, webResults, mcpRes
}

func (o *OrchestratorAgent) Consult(req *MultiAgentConsultationRequest) (*MultiAgentConsultationResponse, error) {
	modResult := o.moderator.Moderate(req.Question)
	if !modResult.Allowed {
		return &MultiAgentConsultationResponse{
			SessionID:       req.SessionID,
			Question:        req.Question,
			Moderation:      modResult,
			AdvisorAnalysis: modResult.Reason,
			Timestamp:       time.Now().Format(time.RFC3339),
		}, nil
	}

	routeDecision := o.router.Classify(req.Question, "")

	if routeDecision.Intent == IntentLearningPath {
		profileContext := o.fetchLearningProfileContext(req.UserID)
		systemPrompt := `Bạn là Trợ lý Cố vấn Học tập Lâm sàng AI của Đại học Y Hà Nội (HMU).
Nhiệm vụ: Phân tích hồ sơ năng lực, đánh giá các chuyên đề học viên còn yếu và đề xuất kế hoạch/lộ trình ôn tập cụ thể, thực tế.
Dựa trên thông tin hồ sơ được cung cấp, đưa ra lời khuyên y khoa chuẩn xác, mang tính khích lệ và định hướng thực hành lâm sàng.`

		userContent := req.Question
		if profileContext != "" {
			userContent = req.Question + "\n" + profileContext
		}

		analysisText, err := o.advisor.callLLM(systemPrompt, userContent)
		if err != nil || analysisText == "" {
			analysisText = "Hệ thống đã ghi nhận yêu cầu tư vấn lộ trình học tập của bạn. Hãy tiếp tục hoàn thành các bài thi lượng giá để hệ thống cập nhật ma trận năng lực chi tiết."
		}

		return &MultiAgentConsultationResponse{
			SessionID:       req.SessionID,
			Question:        req.Question,
			Moderation:      modResult,
			Route:           routeDecision,
			AdvisorAnalysis: analysisText,
			Timestamp:       time.Now().Format(time.RFC3339),
		}, nil
	}

	chatHistory := o.fetchRecentChatHistory(req.SessionID)

	mode := strings.ToLower(strings.TrimSpace(req.Mode))
	if mode == "reasoning" {
		graphRels, dbChunks, webResults, mcpRes := o.fetchDeepResources(req.Question, routeDecision.NeedsWebSearch)
		synthesisContext := o.buildSynthesisContext(graphRels, dbChunks, webResults, mcpRes)

		reasoningSystem := `Bạn là Trợ lý Cố vấn Lâm sàng AI (Clinical Preceptor) của Đại học Y Hà Nội (HMU).
Nhiệm vụ của bạn là hỗ trợ bác sĩ nội trú biện luận ca bệnh, chẩn đoán phân biệt và xử trí dựa trên Y học chứng cứ và ngữ cảnh được cung cấp:
1. Phân tích triệu chứng, cơ chế giải phẫu - sinh lý bệnh.
2. Đề xuất các chẩn đoán phân biệt khả dĩ và xét nghiệm cận lâm sàng cần thiết.
3. Rà soát dấu hiệu cảnh báo (Red Flags) và hướng dẫn phác đồ điều trị an toàn.
Quy tắc nguồn tham chiếu:
Ở cuối phản hồi, luôn tạo một mục riêng theo định dạng Markdown để trích dẫn nguồn dựa trên ngữ cảnh đã cung cấp:
---
**Nguồn tham khảo:**
- Nếu có tài liệu nội bộ: trích dẫn rõ ràng, ví dụ: Giáo trình/Tài liệu: [Tên tài liệu], Mục: [Tên mục], Trang [Trang].
- Nếu có thông tin tham khảo ngoài: trích dẫn rõ ràng nguồn y văn/khuyến cáo (ví dụ: Khuyến cáo chuyên môn: Bộ Y Tế / PubMed / Hội Tim Mạch Học...).
- Nếu có suy luận từ đồ thị tri thức: trích dẫn mối liên hệ bệnh học rõ ràng (ví dụ: Cơ chế liên quan: [Tên thực thể A] liên kết [Tên thực thể B]).
Tuyệt đối không tự bịa đặt nguồn ngoài ngữ cảnh được cung cấp. Trả lời rõ ràng, logic, có căn cứ khoa học.`
		userContent := req.Question
		if chatHistory != "" {
			userContent = chatHistory + "\n[CÂU HỎI MỚI NHẤT HIỆN TẠI]:\n" + req.Question
		}
		userContent = userContent + "\n" + synthesisContext
		analysisText, err := o.advisor.callLLM(reasoningSystem, userContent)
		if err != nil || analysisText == "" {
			analysisText = "Tác tử Cố vấn đã tiếp nhận đầy đủ dữ liệu từ các nguồn để sẵn sàng phản hồi học viên."
		}

		return &MultiAgentConsultationResponse{
			SessionID:       req.SessionID,
			Question:        req.Question,
			Moderation:      modResult,
			Route:           routeDecision,
			WebSources:      webResults,
			ThirdPartyMCP:   mcpRes,
			AdvisorAnalysis: analysisText,
			Timestamp:       time.Now().Format(time.RFC3339),
		}, nil
	}

	graphRels, dbChunks := o.fetchFastResources(req.Question)
	var webResults []WebSearchResult
	if len(dbChunks) == 0 && o.webAgent != nil {
		webResults, _ = o.webAgent.Search(req.Question, 3)
	}

	synthesisContext := o.buildSynthesisContext(graphRels, dbChunks, webResults, nil)
	systemPrompt := `Bạn là Trợ lý Cố vấn Lâm sàng AI (Clinical Preceptor) của Đại học Y Hà Nội (HMU).
Nhiệm vụ của bạn là giải đáp súc tích, chính xác cho bác sĩ nội trú dựa trên dữ liệu đồ thị tri thức và y văn được cung cấp.
Quy tắc nguồn tham chiếu:
Ở cuối phản hồi, luôn tạo một mục riêng theo định dạng Markdown để trích dẫn nguồn dựa trên ngữ cảnh đã cung cấp:
---
**Nguồn tham khảo:**
- Nếu có tài liệu nội bộ: trích dẫn rõ ràng, ví dụ: Giáo trình/Tài liệu: [Tên tài liệu], Mục: [Tên mục], Trang [Trang].
- Nếu có thông tin tham khảo ngoài: trích dẫn rõ ràng nguồn y văn/khuyến cáo (ví dụ: Khuyến cáo chuyên môn: Bộ Y Tế / PubMed / Hội Tim Mạch Học...).
- Nếu có suy luận từ đồ thị tri thức: trích dẫn mối liên hệ bệnh học rõ ràng (ví dụ: Cơ chế liên quan: [Tên thực thể A] liên kết [Tên thực thể B]).
Tuyệt đối không tự bịa đặt nguồn ngoài ngữ cảnh được cung cấp. Trả lời rõ ràng, mạch lạc, đúng trọng tâm câu hỏi.`
	userContent := req.Question
	if chatHistory != "" {
		userContent = chatHistory + "\n[CÂU HỎI MỚI NHẤT HIỆN TẠI]:\n" + req.Question
	}
	userContent = userContent + "\n" + synthesisContext

	analysisText, err := o.advisor.callLLM(systemPrompt, userContent)
	if err != nil || analysisText == "" {
		analysisText = "Tác tử Cố vấn đã tiếp nhận đầy đủ dữ liệu từ các nguồn để sẵn sàng phản hồi học viên."
	}

	return &MultiAgentConsultationResponse{
		SessionID:       req.SessionID,
		Question:        req.Question,
		Moderation:      modResult,
		Route:           routeDecision,
		WebSources:      webResults,
		AdvisorAnalysis: analysisText,
		Timestamp:       time.Now().Format(time.RFC3339),
	}, nil
}

func (o *OrchestratorAgent) ConsultStream(req *MultiAgentConsultationRequest, emit StreamCallback) (*MultiAgentConsultationResponse, error) {
	chatHistory := o.fetchRecentChatHistory(req.SessionID)

	_ = emit("status", "Đang phân tích yêu cầu lâm sàng...")

	modResult := o.moderator.Moderate(req.Question)
	if !modResult.Allowed {
		res := &MultiAgentConsultationResponse{
			SessionID:       req.SessionID,
			Question:        req.Question,
			Moderation:      modResult,
			AdvisorAnalysis: modResult.Reason,
			Timestamp:       time.Now().Format(time.RFC3339),
		}
		_ = emit("status", "Kiểm tra yêu cầu...")
		_ = emit("delta", map[string]string{"content": modResult.Reason})
		_ = emit("done", res)
		return res, nil
	}

	routeDecision := o.router.Classify(req.Question, "")

	if routeDecision.Intent == IntentLearningPath {
		_ = emit("status", "Đang tra cứu hồ sơ năng lực học viên...")
		profileContext := o.fetchLearningProfileContext(req.UserID)

		_ = emit("status", "Đang xây dựng đề xuất lộ trình ôn tập...")
		systemPrompt := `Bạn là Trợ lý Cố vấn Học tập Lâm sàng AI của Đại học Y Hà Nội (HMU).
Nhiệm vụ: Phân tích hồ sơ năng lực, đánh giá các chuyên đề học viên còn yếu và đề xuất kế hoạch/lộ trình ôn tập cụ thể, thực tế.
Dựa trên thông tin hồ sơ được cung cấp, đưa ra lời khuyên y khoa chuẩn xác, mang tính khích lệ và định hướng thực hành lâm sàng.`

		userContent := req.Question
		if profileContext != "" {
			userContent = req.Question + "\n" + profileContext
		}

		var fullAnalysis strings.Builder
		err := o.advisor.StreamLLM(systemPrompt, userContent, func(delta string) error {
			fullAnalysis.WriteString(delta)
			return emit("delta", map[string]string{"content": delta})
		})
		if err != nil && fullAnalysis.Len() == 0 {
			fallback := "Hệ thống đã ghi nhận yêu cầu tư vấn lộ trình học tập của bạn. Hãy tiếp tục hoàn thành các bài thi lượng giá để hệ thống cập nhật ma trận năng lực chi tiết."
			fullAnalysis.WriteString(fallback)
			_ = emit("delta", map[string]string{"content": fallback})
		}

		res := &MultiAgentConsultationResponse{
			SessionID:       req.SessionID,
			Question:        req.Question,
			Moderation:      modResult,
			Route:           routeDecision,
			AdvisorAnalysis: fullAnalysis.String(),
			Timestamp:       time.Now().Format(time.RFC3339),
		}
		_ = emit("done", res)
		return res, nil
	}

	mode := strings.ToLower(strings.TrimSpace(req.Mode))
	if mode == "reasoning" {
		_ = emit("status", "Đang tra cứu đồ thị tri thức và giáo trình Y khoa...")
		graphRels, dbChunks, webResults, mcpRes := o.fetchDeepResources(req.Question, routeDecision.NeedsWebSearch)

		if len(webResults) > 0 {
			_ = emit("status", "Đang bổ sung thông tin từ nguồn tham khảo...")
		}

		_ = emit("context", map[string]interface{}{
			"web_sources":     webResults,
			"third_party_mcp": mcpRes,
		})

		_ = emit("status", "Đang hoàn thiện phản hồi lâm sàng...")
		synthesisContext := o.buildSynthesisContext(graphRels, dbChunks, webResults, mcpRes)

		var chunkImageURLs []string
		for _, ch := range dbChunks {
			for _, img := range ch.Images {
				if img.URL != "" {
					chunkImageURLs = append(chunkImageURLs, img.URL)
				}
			}
		}

		reasoningSystem := `Bạn là Trợ lý Cố vấn Lâm sàng AI (Clinical Preceptor) của Đại học Y Hà Nội (HMU).
Nhiệm vụ của bạn là hỗ trợ bác sĩ nội trú biện luận ca bệnh, chẩn đoán phân biệt và xử trí dựa trên Y học chứng cứ và ngữ cảnh được cung cấp:
1. Phân tích triệu chứng, cơ chế giải phẫu - sinh lý bệnh.
2. Đề xuất các chẩn đoán phân biệt khả dĩ và xét nghiệm cận lâm sàng cần thiết.
3. Rà soát dấu hiệu cảnh báo (Red Flags) và hướng dẫn phác đồ điều trị an toàn.
4. Nếu có hình ảnh minh họa đính kèm từ tài liệu, hãy quan sát và trực tiếp phân tích đặc điểm, tổn thương trên hình ảnh.
Quy tắc nguồn tham chiếu:
Ở cuối phản hồi, luôn tạo một mục riêng theo định dạng Markdown để trích dẫn nguồn dựa trên ngữ cảnh đã cung cấp:
---
**Nguồn tham khảo:**
- Nếu có tài liệu nội bộ: trích dẫn rõ ràng, ví dụ: Giáo trình/Tài liệu: [Tên tài liệu], Mục: [Tên mục], Trang [Trang].
- Nếu có thông tin tham khảo ngoài: trích dẫn rõ ràng nguồn y văn/khuyến cáo (ví dụ: Khuyến cáo chuyên môn: Bộ Y Tế / PubMed / Hội Tim Mạch Học...).
- Nếu có suy luận từ đồ thị tri thức: trích dẫn mối liên hệ bệnh học rõ ràng (ví dụ: Cơ chế liên quan: [Tên thực thể A] liên kết [Tên thực thể B]).
Tuyệt đối không tự bịa đặt nguồn ngoài ngữ cảnh được cung cấp. Trả lời rõ ràng, logic, có căn cứ khoa học.`
		userContent := req.Question
		if chatHistory != "" {
			userContent = chatHistory + "\n[CÂU HỎI MỚI NHẤT HIỆN TẠI]:\n" + req.Question
		}
		userContent = userContent + "\n" + synthesisContext

		var fullAnalysis strings.Builder
		err := o.advisor.StreamLLM(reasoningSystem, userContent, func(delta string) error {
			fullAnalysis.WriteString(delta)
			return emit("delta", map[string]string{"content": delta})
		}, chunkImageURLs...)
		if err != nil && fullAnalysis.Len() == 0 {
			fallback := "Tác tử Cố vấn đã tiếp nhận đầy đủ dữ liệu từ các nguồn để sẵn sàng phản hồi học viên."
			fullAnalysis.WriteString(fallback)
			_ = emit("delta", map[string]string{"content": fallback})
		}

		res := &MultiAgentConsultationResponse{
			SessionID:       req.SessionID,
			Question:        req.Question,
			Moderation:      modResult,
			Route:           routeDecision,
			GraphRelations:  graphRels,
			DatabaseChunks:  dbChunks,
			WebSources:      webResults,
			ThirdPartyMCP:   mcpRes,
			AdvisorAnalysis: fullAnalysis.String(),
			Timestamp:       time.Now().Format(time.RFC3339),
		}
		_ = emit("done", res)
		return res, nil
	}

	_ = emit("status", "Đang tra cứu đồ thị tri thức và giáo trình Y khoa...")
	graphRels, dbChunks := o.fetchFastResources(req.Question)

	var webResults []WebSearchResult
	if len(dbChunks) == 0 && o.webAgent != nil {
		_ = emit("status", "Đang bổ sung thông tin từ nguồn tham khảo...")
		webResults, _ = o.webAgent.Search(req.Question, 3)
	}

	var chunkImageURLs []string
	for _, ch := range dbChunks {
		for _, img := range ch.Images {
			if img.URL != "" {
				chunkImageURLs = append(chunkImageURLs, img.URL)
			}
		}
	}

	_ = emit("context", map[string]interface{}{})
	_ = emit("status", "Đang hoàn thiện phản hồi lâm sàng...")
	synthesisContext := o.buildSynthesisContext(graphRels, dbChunks, webResults, nil)

	systemPrompt := `Bạn là Trợ lý Cố vấn Lâm sàng AI (Clinical Preceptor) của Đại học Y Hà Nội (HMU).
Nhiệm vụ của bạn là giải đáp súc tích, chính xác cho bác sĩ nội trú dựa trên dữ liệu đồ thị tri thức và y văn được cung cấp.
Nếu có hình ảnh minh họa đính kèm từ tài liệu, hãy quan sát và trực tiếp đối chiếu tổn thương trên hình ảnh.
Quy tắc nguồn tham chiếu:
Ở cuối phản hồi, luôn tạo một mục riêng theo định dạng Markdown để trích dẫn nguồn dựa trên ngữ cảnh đã cung cấp:
---
**Nguồn tham khảo:**
- Nếu có tài liệu nội bộ: trích dẫn rõ ràng, ví dụ: Giáo trình/Tài liệu: [Tên tài liệu], Mục: [Tên mục], Trang [Trang].
- Nếu có thông tin tham khảo ngoài: trích dẫn rõ ràng nguồn y văn/khuyến cáo (ví dụ: Khuyến cáo chuyên môn: Bộ Y Tế / PubMed / Hội Tim Mạch Học...).
- Nếu có suy luận từ đồ thị tri thức: trích dẫn mối liên hệ bệnh học rõ ràng (ví dụ: Cơ chế liên quan: [Tên thực thể A] liên kết [Tên thực thể B]).
Tuyệt đối không tự bịa đặt nguồn ngoài ngữ cảnh được cung cấp. Trả lời rõ ràng, mạch lạc, đúng trọng tâm câu hỏi.`
	userContent := req.Question
	if chatHistory != "" {
		userContent = chatHistory + "\n[CÂU HỎI MỚI NHẤT HIỆN TẠI]:\n" + req.Question
	}
	userContent = userContent + "\n" + synthesisContext

	var fullAnalysis strings.Builder
	err := o.advisor.StreamLLM(systemPrompt, userContent, func(delta string) error {
		fullAnalysis.WriteString(delta)
		return emit("delta", map[string]string{"content": delta})
	}, chunkImageURLs...)
	if err != nil && fullAnalysis.Len() == 0 {
		fallback := "Tác tử Cố vấn đã tiếp nhận đầy đủ dữ liệu từ các nguồn để sẵn sàng phản hồi học viên."
		fullAnalysis.WriteString(fallback)
		_ = emit("delta", map[string]string{"content": fallback})
	}

	res := &MultiAgentConsultationResponse{
		SessionID:       req.SessionID,
		Question:        req.Question,
		Moderation:      modResult,
		Route:           routeDecision,
		GraphRelations:  graphRels,
		DatabaseChunks:  dbChunks,
		WebSources:      webResults,
		AdvisorAnalysis: fullAnalysis.String(),
		Timestamp:       time.Now().Format(time.RFC3339),
	}
	_ = emit("done", res)
	return res, nil
}

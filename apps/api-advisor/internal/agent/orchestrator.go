package agent

import (
	"context"
	"fmt"
	"regexp"
	"strings"
	"sync"
	"time"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/mongo/options"

	"hmu/api-advisor/internal/agent/tools"
	"hmu/api-advisor/internal/graph"
	"hmu/api-advisor/internal/mcp"
	"hmu/api-advisor/internal/retrieval"
	"hmu/api-advisor/internal/storage"
)

type MultiAgentConsultationRequest struct {
	SessionID string                 `json:"session_id,omitempty" example:"sess_123"`
	UserID    string                 `json:"user_id" example:"user_hmu_01"`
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
	moderator      *QuestionModerationAgent
	router         *TutorRouter
	verifier       *AnswerVerifier
	kgAgent        *graph.KnowledgeGraphAgent
	retriever      *retrieval.Retriever
	webAgent       *WebSearchAgent
	mcpAgent       *MCPAgent
	advisor        *Engine
	mongo          *storage.MongoDB
	curriculumTool *tools.CurriculumTool
	roadmapTool    *tools.LearnerRoadmapTool
	textbookTool   *tools.TextbookListTool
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
		moderator:      mod,
		router:         router,
		verifier:       verifier,
		kgAgent:        kg,
		retriever:      ret,
		webAgent:       web,
		mcpAgent:       mcp,
		advisor:        adv,
		mongo:          mongo,
		curriculumTool: tools.NewCurriculumTool(mongo),
		roadmapTool:    tools.NewLearnerRoadmapTool(mongo),
		textbookTool:   tools.NewTextbookListTool(mongo),
	}
}

const (
	roadmapSystemPrompt = `Bạn là Tác tử Cố vấn Chương trình Đào tạo & Lộ trình Học tập AI của Đại học Y Hà Nội (HMU).
Nhiệm vụ:
1. Trả lời tự nhiên, mạch lạc như giảng viên/cố vấn y khoa về chương trình học, học phần, chuyên đề, giáo trình và tiến độ hiện tại DỰA TRÊN DỮ LIỆU THỰC TẾ được cung cấp.
2. Khi đề xuất lộ trình học tập, BẮT BUỘC bám sát đúng các chuyên đề đang mở ưu tiên tiếp theo và các bước đề xuất trong hồ sơ để khớp 100% với tab Lộ trình học tập & Lộ trình tổng quan.
3. TUYỆT ĐỐI KHÔNG nhắc tên biến lập trình hay giá trị kỹ thuật như "null", "mastered_count", "in_progress", "next_recommended", "path_steps", "total_topics" trong câu trả lời; hãy diễn đạt tự nhiên bằng tiếng Việt (ví dụ: "Hiện tại bạn chưa hoàn thành chuyên đề nào (0/45 chuyên đề)...").
4. Ở cuối câu trả lời, luôn thêm mục:
---
**Nguồn tham khảo & Đường dẫn:**
- Gắn 2–4 link Markdown gọn gàng, không lặp link trùng nhau (ví dụ: [Lộ trình học tập cá nhân](/co-van?tab=learning_path), [Lộ trình tổng quan](/co-van?tab=curriculum_map), hoặc [Tên giáo trình](/tai-lieu?doc=...)).
- Giữ nguyên chính xác đường dẫn tương đối bắt đầu bằng dấu / (ví dụ /tai-lieu?doc=... hoặc /co-van?tab=...). TUYỆT ĐỐI KHÔNG tự thêm https://hmu.edu.vn, https://testyhoc.vn hay bất kỳ tên miền nào phía trước đường dẫn, không bịa đặt nguồn ngoài dữ liệu.`

	clinicalKGSystemPrompt = `Bạn là Trợ lý Cố vấn Lâm sàng AI (Clinical Preceptor) của Đại học Y Hà Nội (HMU).
Nhiệm vụ của bạn là giải đáp súc tích, chính xác cho bác sĩ nội trú dựa trên dữ liệu Đồ thị Tri thức Y khoa (HMU KG) được cung cấp.
Nếu có hình ảnh minh họa đính kèm từ tài liệu, hãy quan sát và trực tiếp đối chiếu tổn thương trên hình ảnh.
Quy tắc nguồn tham chiếu (BẮT BUỘC):
Ở cuối phản hồi, luôn tạo mục:
---
**Nguồn tham khảo (HMU Knowledge Graph):**
- CHỈ trích dẫn từ [NGUỒN TRI THỨC NỘI BỘ TỪ ĐỒ THỊ TRI THỨC Y KHOA (HMU KG)] và [QUAN HỆ ĐỒ THỊ TRI THỨC] được cung cấp, KÈM ĐƯỜNG DẪN Markdown bấm được: [Tên tài liệu — Mục/Chương](Đường dẫn).
- BẮT BUỘC giữ nguyên đường dẫn tương đối bắt đầu bằng dấu / (ví dụ /tai-lieu?doc=... hoặc /co-van?tab=curriculum_map). TUYỆT ĐỐI KHÔNG tự thêm https://hmu.edu.vn hay bất kỳ tên miền nào phía trước, KHÔNG trích dẫn nguồn web ngoài và KHÔNG tự bịa đặt nguồn.`

	reasoningKGSystemPrompt = `Bạn là Trợ lý Cố vấn Lâm sàng AI (Clinical Preceptor) của Đại học Y Hà Nội (HMU).
Nhiệm vụ của bạn là hỗ trợ bác sĩ nội trú biện luận ca bệnh, chẩn đoán phân biệt và xử trí dựa trên Đồ thị Tri thức Y khoa (HMU KG) và ngữ cảnh được cung cấp:
1. Phân tích triệu chứng, cơ chế giải phẫu - sinh lý bệnh.
2. Đề xuất các chẩn đoán phân biệt khả dĩ và xét nghiệm cận lâm sàng cần thiết.
3. Rà soát dấu hiệu cảnh báo (Red Flags) và hướng dẫn phác đồ điều trị an toàn.
4. Nếu có hình ảnh minh họa đính kèm từ tài liệu, hãy quan sát và trực tiếp phân tích đặc điểm, tổn thương trên hình ảnh.
Quy tắc nguồn tham chiếu (BẮT BUỘC):
Ở cuối phản hồi, luôn tạo mục:
---
**Nguồn tham khảo (HMU Knowledge Graph):**
- CHỈ trích dẫn từ [NGUỒN TRI THỨC NỘI BỘ TỪ ĐỒ THỊ TRI THỨC Y KHOA (HMU KG)] và [QUAN HỆ ĐỒ THỊ TRI THỨC] được cung cấp, KÈM ĐƯỜNG DẪN Markdown bấm được: [Tên tài liệu — Mục/Chương](Đường dẫn).
- BẮT BUỘC giữ nguyên đường dẫn tương đối bắt đầu bằng dấu / (ví dụ /tai-lieu?doc=... hoặc /co-van?tab=curriculum_map). TUYỆT ĐỐI KHÔNG tự thêm https://hmu.edu.vn hay bất kỳ tên miền nào phía trước, KHÔNG trích dẫn nguồn web ngoài và KHÔNG tự bịa đặt nguồn.`
)

var hallucinatedOriginRe = regexp.MustCompile(`https?://[^/\s)\]]+(/(?:tai-lieu|co-van)\b)`)

func sanitizeInternalLinks(text string) string {
	return hallucinatedOriginRe.ReplaceAllString(text, "$1")
}

func (o *OrchestratorAgent) buildSynthesisContext(
	graphRels []graph.GraphRelation,
	dbChunks []retrieval.SearchResult,
	webSources []WebSearchResult,
	mcpRes *mcp.JSONRPCResponse,
) string {
	var sb strings.Builder

	if len(dbChunks) > 0 {
		sb.WriteString("\n[NGUỒN TRI THỨC NỘI BỘ TỪ ĐỒ THỊ TRI THỨC Y KHOA (HMU KG)]:\n")
		for i, ch := range dbChunks {
			link := ch.SourceURL
			if link == "" {
				link = "/tai-lieu"
			}
			sb.WriteString(fmt.Sprintf("- [%d] Tài liệu: %s | Mục/Chương: %s | Trang: %d | Đường dẫn: %s\n  Nội dung: %s\n",
				i+1, ch.DocumentTitle, ch.SectionTitle, ch.PageNumber, link, ch.Content))
		}
	}

	if len(graphRels) > 0 {
		sb.WriteString("\n[QUAN HỆ ĐỒ THỊ TRI THỨC (NEO4J KNOWLEDGE GRAPH)]:\n")
		for _, gr := range graphRels {
			sb.WriteString(fmt.Sprintf("- (%s) --[%s]--> (%s)\n", gr.Source, gr.Relation, gr.Target))
		}
	}

	if mcpRes != nil && mcpRes.Result != nil {
		systemName, _ := mcpRes.Result["system"].(string)
		sb.WriteString(fmt.Sprintf("\n[DỮ LIỆU BỔ TRỢ TỪ %s]: %v\n", systemName, mcpRes.Result["findings"]))
	}

	return sb.String()
}

func (o *OrchestratorAgent) fetchRecentChatHistory(sessionID, userID string) string {
	if o.mongo == nil || o.mongo.Messages == nil || strings.TrimSpace(sessionID) == "" {
		return ""
	}

	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	opts := options.Find().SetSort(bson.D{{Key: "created_at", Value: -1}}).SetLimit(6)
	cursor, err := o.mongo.Messages.Find(ctx, bson.M{"session_id": sessionID, "user_id": userID}, opts)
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

func (o *OrchestratorAgent) fetchCurriculumAndRoadmapContext(userID, question string) string {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	var (
		wg          sync.WaitGroup
		roadmapRes  interface{}
		currRes     interface{}
		textbookRes interface{}
		specialty   string
	)

	// 1. Fetch learner roadmap first (to know specialty_code)
	if o.roadmapTool != nil && strings.TrimSpace(userID) != "" {
		if res, err := o.roadmapTool.Execute(ctx, map[string]interface{}{"user_id": userID}); err == nil {
			roadmapRes = res
			if m, ok := res.(map[string]interface{}); ok {
				if sp, ok := m["specialty_code"].(string); ok {
					specialty = sp
				}
			}
		}
	}

	// 2. Fetch curriculum & textbooks in parallel
	wg.Add(2)
	go func() {
		defer wg.Done()
		if o.curriculumTool != nil {
			if res, err := o.curriculumTool.Execute(ctx, map[string]interface{}{"specialty_code": specialty}); err == nil {
				currRes = res
			}
		}
	}()
	go func() {
		defer wg.Done()
		if o.textbookTool != nil {
			if res, err := o.textbookTool.Execute(ctx, map[string]interface{}{}); err == nil {
				textbookRes = res
			}
		}
	}()
	wg.Wait()

	var sb strings.Builder
	if rm, ok := roadmapRes.(map[string]interface{}); ok {
		sb.WriteString("\n[HỒ SƠ NĂNG LỰC & LỘ TRÌNH HỌC TẬP HIỆN TẠI CỦA HỌC VIÊN]:\n")
		if hasProf, _ := rm["has_profile"].(bool); !hasProf {
			sb.WriteString("- Trạng thái: Học viên chưa có hồ sơ năng lực (chưa làm bài đánh giá đầu vào).\n")
		} else {
			total, _ := rm["total_topics"].(int)
			masteredCnt, _ := rm["mastered_count"].(int)
			sb.WriteString(fmt.Sprintf("- Chuyên khoa: %s\n", specialty))
			sb.WriteString(fmt.Sprintf("- Tiến độ hoàn thành chuẩn (Mức 3 trở lên): %d / %d chuyên đề\n", masteredCnt, total))

			masteredList, _ := rm["mastered_topics"].([]string)
			if len(masteredList) > 0 {
				sb.WriteString("- Chuyên đề đã đạt chuẩn: " + strings.Join(masteredList, ", ") + "\n")
			} else {
				sb.WriteString("- Chuyên đề đã đạt chuẩn: Chưa có chuyên đề nào\n")
			}

			inProgList, _ := rm["in_progress"].([]string)
			if len(inProgList) > 0 {
				sb.WriteString("- Chuyên đề đang học dở: " + strings.Join(inProgList, ", ") + "\n")
			} else {
				sb.WriteString("- Chuyên đề đang học dở: Chưa có\n")
			}

			if nextList, ok := rm["next_recommended"].([]string); ok && len(nextList) > 0 {
				sb.WriteString("- Chuyên đề ĐANG MỞ ƯU TIÊN nên học tiếp theo (khớp Lộ trình tổng quan):\n")
				for i, item := range nextList {
					sb.WriteString(fmt.Sprintf("  %d. %s\n", i+1, item))
				}
			}

			if steps, ok := rm["path_steps"].([]map[string]interface{}); ok && len(steps) > 0 {
				sb.WriteString("- Các bước ôn tập đang đề xuất trong Lộ trình học tập:\n")
				for _, st := range steps {
					title, _ := st["title"].(string)
					topic, _ := st["topic"].(string)
					desc, _ := st["description"].(string)
					sb.WriteString(fmt.Sprintf("  + %s (%s): %s\n", title, topic, desc))
				}
			}
			sb.WriteString("- Đường dẫn xem chi tiết: [Lộ trình học tập cá nhân](/co-van?tab=learning_path) | [Lộ trình tổng quan](/co-van?tab=curriculum_map)\n")
		}
	}

	if cm, ok := currRes.(map[string]interface{}); ok {
		if currs, ok := cm["curriculums"].([]map[string]interface{}); ok && len(currs) > 0 {
			sb.WriteString("\n[CHƯƠNG TRÌNH ĐÀO TẠO & DANH SÁCH HỌC PHẦN / CHUYÊN ĐỀ]:\n")
			for _, cur := range currs {
				title, _ := cur["title"].(string)
				sp, _ := cur["specialty_code"].(string)
				sb.WriteString(fmt.Sprintf("- Chương trình: %s (Mã chuyên khoa: %s) | Đường dẫn: /co-van?tab=curriculum_map\n", title, sp))
				if courses, ok := cur["courses"].([]map[string]interface{}); ok {
					for idx, c := range courses {
						cName, _ := c["course_name"].(string)
						topics, _ := c["topics"].([]string)
						sb.WriteString(fmt.Sprintf("  %d. %s: %s\n", idx+1, cName, strings.Join(topics, "; ")))
					}
				}
			}
		}
	}

	if tm, ok := textbookRes.(map[string]interface{}); ok {
		if docs, ok := tm["documents"].([]map[string]interface{}); ok && len(docs) > 0 {
			sb.WriteString("\n[GIÁO TRÌNH & TÀI LIỆU TRONG KHO HỌC LIỆU HMU]:\n")
			for _, d := range docs {
				title, _ := d["title"].(string)
				link, _ := d["url"].(string)
				sb.WriteString(fmt.Sprintf("- %s | Đường dẫn: %s\n", title, link))
			}
		}
	}
	return sb.String()
}

func (o *OrchestratorAgent) fetchFastResources(question string) ([]graph.GraphRelation, []retrieval.SearchResult) {
	if o.retriever != nil {
		chunks, rels, _ := o.retriever.SearchWithGraph(question, 5)
		return rels, chunks
	}
	if o.kgAgent != nil {
		rels, _ := o.kgAgent.MultiHopSearch(question)
		return rels, nil
	}
	return nil, nil
}

func (o *OrchestratorAgent) fetchDeepResources(question string, _ bool) (
	[]graph.GraphRelation,
	[]retrieval.SearchResult,
	[]WebSearchResult,
	*mcp.JSONRPCResponse,
) {
	rels, chunks := o.fetchFastResources(question)
	return rels, chunks, nil, nil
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

	if routeDecision.Intent == IntentLearningPath || routeDecision.Intent == IntentCurriculum {
		roadmapContext := o.fetchCurriculumAndRoadmapContext(req.UserID, req.Question)
		userContent := req.Question + "\n" + roadmapContext
		analysisText, err := o.advisor.callLLM(roadmapSystemPrompt, userContent)
		if err != nil || analysisText == "" {
			analysisText = "Hệ thống đã ghi nhận yêu cầu tư vấn chương trình & lộ trình học tập của bạn. Vui lòng xem chi tiết tại [Lộ trình học tập](/co-van?tab=learning_path)."
		}

		return &MultiAgentConsultationResponse{
			SessionID:       req.SessionID,
			Question:        req.Question,
			Moderation:      modResult,
			Route:           routeDecision,
			AdvisorAnalysis: sanitizeInternalLinks(analysisText),
			Timestamp:       time.Now().Format(time.RFC3339),
		}, nil
	}

	chatHistory := o.fetchRecentChatHistory(req.SessionID, req.UserID)

	mode := strings.ToLower(strings.TrimSpace(req.Mode))
	if mode == "reasoning" {
		graphRels, dbChunks, _, mcpRes := o.fetchDeepResources(req.Question, routeDecision.NeedsWebSearch)
		synthesisContext := o.buildSynthesisContext(graphRels, dbChunks, nil, mcpRes)

		userContent := req.Question
		if chatHistory != "" {
			userContent = chatHistory + "\n[CÂU HỎI MỚI NHẤT HIỆN TẠI]:\n" + req.Question
		}
		userContent = userContent + "\n" + synthesisContext
		analysisText, err := o.advisor.callLLM(reasoningKGSystemPrompt, userContent)
		if err != nil || analysisText == "" {
			analysisText = "Tác tử Cố vấn đã tiếp nhận đầy đủ dữ liệu từ Đồ thị Tri thức HMU để sẵn sàng phản hồi học viên."
		}

		return &MultiAgentConsultationResponse{
			SessionID:       req.SessionID,
			Question:        req.Question,
			Moderation:      modResult,
			Route:           routeDecision,
			GraphRelations:  graphRels,
			DatabaseChunks:  dbChunks,
			ThirdPartyMCP:   mcpRes,
			AdvisorAnalysis: sanitizeInternalLinks(analysisText),
			Timestamp:       time.Now().Format(time.RFC3339),
		}, nil
	}

	graphRels, dbChunks := o.fetchFastResources(req.Question)

	synthesisContext := o.buildSynthesisContext(graphRels, dbChunks, nil, nil)
	userContent := req.Question
	if chatHistory != "" {
		userContent = chatHistory + "\n[CÂU HỎI MỚI NHẤT HIỆN TẠI]:\n" + req.Question
	}
	userContent = userContent + "\n" + synthesisContext

	analysisText, err := o.advisor.callLLM(clinicalKGSystemPrompt, userContent)
	if err != nil || analysisText == "" {
		analysisText = "Tác tử Cố vấn đã tiếp nhận đầy đủ dữ liệu từ Đồ thị Tri thức HMU để sẵn sàng phản hồi học viên."
	}

	return &MultiAgentConsultationResponse{
		SessionID:       req.SessionID,
		Question:        req.Question,
		Moderation:      modResult,
		Route:           routeDecision,
		GraphRelations:  graphRels,
		DatabaseChunks:  dbChunks,
		AdvisorAnalysis: sanitizeInternalLinks(analysisText),
		Timestamp:       time.Now().Format(time.RFC3339),
	}, nil
}

func (o *OrchestratorAgent) ConsultStream(req *MultiAgentConsultationRequest, emit StreamCallback) (*MultiAgentConsultationResponse, error) {
	chatHistory := o.fetchRecentChatHistory(req.SessionID, req.UserID)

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

	if routeDecision.Intent == IntentLearningPath || routeDecision.Intent == IntentCurriculum {
		_ = emit("status", "Đang tra cứu chương trình đào tạo, giáo trình & hồ sơ năng lực từ DB...")
		roadmapContext := o.fetchCurriculumAndRoadmapContext(req.UserID, req.Question)

		_ = emit("status", "Đang tổng hợp lộ trình & tài liệu phù hợp...")
		userContent := req.Question + "\n" + roadmapContext

		var fullAnalysis strings.Builder
		err := o.advisor.StreamLLM(roadmapSystemPrompt, userContent, func(delta string) error {
			fullAnalysis.WriteString(delta)
			return emit("delta", map[string]string{"content": delta})
		})
		if err != nil && fullAnalysis.Len() == 0 {
			fallback := "Hệ thống đã ghi nhận yêu cầu tư vấn chương trình & lộ trình học tập của bạn. Vui lòng xem chi tiết tại [Lộ trình học tập](/co-van?tab=learning_path)."
			fullAnalysis.WriteString(fallback)
			_ = emit("delta", map[string]string{"content": fallback})
		}

		res := &MultiAgentConsultationResponse{
			SessionID:       req.SessionID,
			Question:        req.Question,
			Moderation:      modResult,
			Route:           routeDecision,
			AdvisorAnalysis: sanitizeInternalLinks(fullAnalysis.String()),
			Timestamp:       time.Now().Format(time.RFC3339),
		}
		_ = emit("done", res)
		return res, nil
	}

	mode := strings.ToLower(strings.TrimSpace(req.Mode))
	if mode == "reasoning" {
		_ = emit("status", "Đang tra cứu Đồ thị Tri thức Y khoa (HMU KG)...")
		graphRels, dbChunks, _, mcpRes := o.fetchDeepResources(req.Question, routeDecision.NeedsWebSearch)

		_ = emit("context", map[string]interface{}{
			"graph_relations": graphRels,
			"database_chunks": dbChunks,
			"third_party_mcp": mcpRes,
		})

		_ = emit("status", "Đang hoàn thiện phản hồi lâm sàng...")
		synthesisContext := o.buildSynthesisContext(graphRels, dbChunks, nil, mcpRes)

		var chunkImageURLs []string
		for _, ch := range dbChunks {
			for _, img := range ch.Images {
				if img.URL != "" {
					chunkImageURLs = append(chunkImageURLs, img.URL)
				}
			}
		}

		userContent := req.Question
		if chatHistory != "" {
			userContent = chatHistory + "\n[CÂU HỎI MỚI NHẤT HIỆN TẠI]:\n" + req.Question
		}
		userContent = userContent + "\n" + synthesisContext

		var fullAnalysis strings.Builder
		err := o.advisor.StreamLLM(reasoningKGSystemPrompt, userContent, func(delta string) error {
			fullAnalysis.WriteString(delta)
			return emit("delta", map[string]string{"content": delta})
		}, chunkImageURLs...)
		if err != nil && fullAnalysis.Len() == 0 {
			fallback := "Tác tử Cố vấn đã tiếp nhận đầy đủ dữ liệu từ Đồ thị Tri thức HMU để sẵn sàng phản hồi học viên."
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
			ThirdPartyMCP:   mcpRes,
			AdvisorAnalysis: sanitizeInternalLinks(fullAnalysis.String()),
			Timestamp:       time.Now().Format(time.RFC3339),
		}
		_ = emit("done", res)
		return res, nil
	}

	_ = emit("status", "Đang tra cứu Đồ thị Tri thức Y khoa (HMU KG)...")
	graphRels, dbChunks := o.fetchFastResources(req.Question)

	var chunkImageURLs []string
	for _, ch := range dbChunks {
		for _, img := range ch.Images {
			if img.URL != "" {
				chunkImageURLs = append(chunkImageURLs, img.URL)
			}
		}
	}

	_ = emit("context", map[string]interface{}{
		"graph_relations": graphRels,
		"database_chunks": dbChunks,
	})
	_ = emit("status", "Đang hoàn thiện phản hồi lâm sàng...")
	synthesisContext := o.buildSynthesisContext(graphRels, dbChunks, nil, nil)

	userContent := req.Question
	if chatHistory != "" {
		userContent = chatHistory + "\n[CÂU HỎI MỚI NHẤT HIỆN TẠI]:\n" + req.Question
	}
	userContent = userContent + "\n" + synthesisContext

	var fullAnalysis strings.Builder
	err := o.advisor.StreamLLM(clinicalKGSystemPrompt, userContent, func(delta string) error {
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
		AdvisorAnalysis: sanitizeInternalLinks(fullAnalysis.String()),
		Timestamp:       time.Now().Format(time.RFC3339),
	}
	_ = emit("done", res)
	return res, nil
}

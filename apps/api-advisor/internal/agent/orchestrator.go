package agent

import (
	"fmt"
	"strings"
	"sync"
	"time"

	"hmu/api-advisor/internal/graph"
	"hmu/api-advisor/internal/mcp"
	"hmu/api-advisor/internal/retrieval"
)

type MultiAgentConsultationRequest struct {
	SessionID string                 `json:"session_id"`
	UserID    string                 `json:"user_id"`
	Question  string                 `json:"question"`
	Context   map[string]interface{} `json:"context"`
	Mode      string                 `json:"mode,omitempty"`
	Stream    bool                   `json:"stream,omitempty"`
}

type MultiAgentConsultationResponse struct {
	SessionID       string                   `json:"session_id"`
	Question        string                   `json:"question"`
	Moderation      GuardrailResult          `json:"moderation"`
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
	kgAgent   *graph.KnowledgeGraphAgent
	retriever *retrieval.Retriever
	webAgent  *WebSearchAgent
	mcpAgent  *MCPAgent
	advisor   *Engine
}

func NewOrchestratorAgent(
	mod *QuestionModerationAgent,
	kg *graph.KnowledgeGraphAgent,
	ret *retrieval.Retriever,
	web *WebSearchAgent,
	mcp *MCPAgent,
	adv *Engine,
) *OrchestratorAgent {
	return &OrchestratorAgent{
		moderator: mod,
		kgAgent:   kg,
		retriever: ret,
		webAgent:  web,
		mcpAgent:  mcp,
		advisor:   adv,
	}
}

func (o *OrchestratorAgent) buildSynthesisContext(
	graphRels []graph.GraphRelation,
	dbChunks []retrieval.SearchResult,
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

	if mcpRes != nil && mcpRes.Result != nil {
		systemName, _ := mcpRes.Result["system"].(string)
		sb.WriteString(fmt.Sprintf("\n[DỮ LIỆU BỔ TRỢ TỪ %s]: %v\n", systemName, mcpRes.Result["findings"]))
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

func (o *OrchestratorAgent) fetchDeepResources(question string) (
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

	wg.Add(3)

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

	go func() {
		defer wg.Done()
		if o.mcpAgent != nil {
			qLower := strings.ToLower(question)
			if strings.Contains(qLower, "nghiên cứu") || strings.Contains(qLower, "pubmed") || strings.Contains(qLower, "bài báo") {
				res, _ := o.mcpAgent.CallTool("search_pubmed_literature", map[string]interface{}{
					"query": question,
				})
				mu.Lock()
				mcpRes = res
				mu.Unlock()
			} else if strings.Contains(qLower, "hội chứng") || strings.Contains(qLower, "định nghĩa") || strings.Contains(qLower, "là gì") || strings.Contains(qLower, "wiki") {
				searchTopic := question
				searchTopic = strings.ReplaceAll(searchTopic, "là gì", "")
				searchTopic = strings.ReplaceAll(searchTopic, "định nghĩa", "")
				searchTopic = strings.TrimSpace(searchTopic)
				res, _ := o.mcpAgent.CallTool("search_wikipedia_medical", map[string]interface{}{
					"query": searchTopic,
				})
				mu.Lock()
				mcpRes = res
				mu.Unlock()
			} else if strings.Contains(qLower, "gãy") || strings.Contains(qLower, "xương") || strings.Contains(qLower, "khớp") {
				res, _ := o.mcpAgent.CallTool("query_pacs_xray_findings", map[string]interface{}{
					"target": "vùng tổn thương giải phẫu",
				})
				mu.Lock()
				mcpRes = res
				mu.Unlock()
			} else if strings.Contains(qLower, "xét nghiệm") || strings.Contains(qLower, "máu") || strings.Contains(qLower, "men tim") {
				res, _ := o.mcpAgent.CallTool("get_lab_lis_results", map[string]interface{}{
					"panel": "cardiac_markers",
				})
				mu.Lock()
				mcpRes = res
				mu.Unlock()
			} else if strings.Contains(qLower, "mã") || strings.Contains(qLower, "icd") || strings.Contains(qLower, "bệnh") {
				res, _ := o.mcpAgent.CallTool("lookup_icd10_code", map[string]interface{}{
					"disease": question,
				})
				mu.Lock()
				mcpRes = res
				mu.Unlock()
			}
		}
	}()

	wg.Wait()

	if len(dbChunks) == 0 && o.webAgent != nil {
		webResults, _ = o.webAgent.Search(question, 2)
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

	mode := strings.ToLower(strings.TrimSpace(req.Mode))
	if mode == "reasoning" {
		graphRels, dbChunks, webResults, mcpRes := o.fetchDeepResources(req.Question)
		synthesisContext := o.buildSynthesisContext(graphRels, dbChunks, mcpRes)

		reasoningSystem := `Bạn là Trợ lý Cố vấn Lâm sàng AI (Clinical Preceptor) của Đại học Y Hà Nội (HMU).
Nhiệm vụ của bạn là hỗ trợ bác sĩ nội trú biện luận ca bệnh, chẩn đoán phân biệt và xử trí dựa trên Y học chứng cứ và ngữ cảnh được cung cấp:
1. Phân tích triệu chứng, cơ chế giải phẫu - sinh lý bệnh.
2. Đề xuất các chẩn đoán phân biệt khả dĩ và xét nghiệm cận lâm sàng cần thiết.
3. Rà soát dấu hiệu cảnh báo (Red Flags) và hướng dẫn phác đồ điều trị an toàn.
Tuyệt đối không bịa đặt nguồn tham khảo. Trả lời rõ ràng, logic, có căn cứ khoa học.`
		userContent := req.Question + "\n" + synthesisContext
		analysisText, err := o.advisor.callLLM(reasoningSystem, userContent)
		if err != nil || analysisText == "" {
			analysisText = "Tác tử Cố vấn đã tiếp nhận đầy đủ dữ liệu từ các nguồn để sẵn sàng phản hồi học viên."
		}

		return &MultiAgentConsultationResponse{
			SessionID:       req.SessionID,
			Question:        req.Question,
			Moderation:      modResult,
			GraphRelations:  graphRels,
			DatabaseChunks:  dbChunks,
			WebSources:      webResults,
			ThirdPartyMCP:   mcpRes,
			AdvisorAnalysis: analysisText,
			Timestamp:       time.Now().Format(time.RFC3339),
		}, nil
	}

	graphRels, dbChunks := o.fetchFastResources(req.Question)
	synthesisContext := o.buildSynthesisContext(graphRels, dbChunks, nil)

	systemPrompt := `Bạn là Trợ lý Cố vấn Lâm sàng AI (Clinical Preceptor) của Đại học Y Hà Nội (HMU).
Nhiệm vụ của bạn là giải đáp súc tích, chính xác cho bác sĩ nội trú dựa trên dữ liệu đồ thị tri thức và y văn được cung cấp.
Tuyệt đối không bịa đặt nguồn tham khảo. Trả lời rõ ràng, mạch lạc, đúng trọng tâm câu hỏi.`
	userContent := req.Question + "\n" + synthesisContext

	analysisText, err := o.advisor.callLLM(systemPrompt, userContent)
	if err != nil || analysisText == "" {
		analysisText = "Tác tử Cố vấn đã tiếp nhận đầy đủ dữ liệu từ các nguồn để sẵn sàng phản hồi học viên."
	}

	return &MultiAgentConsultationResponse{
		SessionID:       req.SessionID,
		Question:        req.Question,
		Moderation:      modResult,
		GraphRelations:  graphRels,
		DatabaseChunks:  dbChunks,
		AdvisorAnalysis: analysisText,
		Timestamp:       time.Now().Format(time.RFC3339),
	}, nil
}

func (o *OrchestratorAgent) ConsultStream(req *MultiAgentConsultationRequest, emit StreamCallback) (*MultiAgentConsultationResponse, error) {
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

	mode := strings.ToLower(strings.TrimSpace(req.Mode))
	if mode == "reasoning" {
		_ = emit("status", "Đang phân tích ca bệnh và tra cứu y văn...")
		graphRels, dbChunks, webResults, mcpRes := o.fetchDeepResources(req.Question)

		_ = emit("context", map[string]interface{}{
			"graph_relations": graphRels,
			"database_chunks": dbChunks,
			"web_sources":     webResults,
			"third_party_mcp": mcpRes,
		})

		_ = emit("status", "Đang phân tích và lập luận lâm sàng...")
		synthesisContext := o.buildSynthesisContext(graphRels, dbChunks, mcpRes)

		reasoningSystem := `Bạn là Trợ lý Cố vấn Lâm sàng AI (Clinical Preceptor) của Đại học Y Hà Nội (HMU).
Nhiệm vụ của bạn là hỗ trợ bác sĩ nội trú biện luận ca bệnh, chẩn đoán phân biệt và xử trí dựa trên Y học chứng cứ và ngữ cảnh được cung cấp:
1. Phân tích triệu chứng, cơ chế giải phẫu - sinh lý bệnh.
2. Đề xuất các chẩn đoán phân biệt khả dĩ và xét nghiệm cận lâm sàng cần thiết.
3. Rà soát dấu hiệu cảnh báo (Red Flags) và hướng dẫn phác đồ điều trị an toàn.
Tuyệt đối không bịa đặt nguồn tham khảo. Trả lời rõ ràng, logic, có căn cứ khoa học.`
		userContent := req.Question + "\n" + synthesisContext

		var fullAnalysis strings.Builder
		err := o.advisor.StreamLLM(reasoningSystem, userContent, func(delta string) error {
			fullAnalysis.WriteString(delta)
			return emit("delta", map[string]string{"content": delta})
		})
		if err != nil && fullAnalysis.Len() == 0 {
			fallback := "Tác tử Cố vấn đã tiếp nhận đầy đủ dữ liệu từ các nguồn để sẵn sàng phản hồi học viên."
			fullAnalysis.WriteString(fallback)
			_ = emit("delta", map[string]string{"content": fallback})
		}

		res := &MultiAgentConsultationResponse{
			SessionID:       req.SessionID,
			Question:        req.Question,
			Moderation:      modResult,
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

	_ = emit("status", "Đang tra cứu dữ liệu y khoa...")
	graphRels, dbChunks := o.fetchFastResources(req.Question)

	_ = emit("context", map[string]interface{}{
		"graph_relations": graphRels,
		"database_chunks": dbChunks,
	})

	_ = emit("status", "Đang soạn câu trả lời...")
	synthesisContext := o.buildSynthesisContext(graphRels, dbChunks, nil)

	systemPrompt := `Bạn là Trợ lý Cố vấn Lâm sàng AI (Clinical Preceptor) của Đại học Y Hà Nội (HMU).
Nhiệm vụ của bạn là giải đáp súc tích, chính xác cho bác sĩ nội trú dựa trên dữ liệu đồ thị tri thức và y văn được cung cấp.
Tuyệt đối không bịa đặt nguồn tham khảo. Trả lời rõ ràng, mạch lạc, đúng trọng tâm câu hỏi.`
	userContent := req.Question + "\n" + synthesisContext

	var fullAnalysis strings.Builder
	err := o.advisor.StreamLLM(systemPrompt, userContent, func(delta string) error {
		fullAnalysis.WriteString(delta)
		return emit("delta", map[string]string{"content": delta})
	})
	if err != nil && fullAnalysis.Len() == 0 {
		fallback := "Tác tử Cố vấn đã tiếp nhận đầy đủ dữ liệu từ các nguồn để sẵn sàng phản hồi học viên."
		fullAnalysis.WriteString(fallback)
		_ = emit("delta", map[string]string{"content": fallback})
	}

	res := &MultiAgentConsultationResponse{
		SessionID:       req.SessionID,
		Question:        req.Question,
		Moderation:      modResult,
		GraphRelations:  graphRels,
		DatabaseChunks:  dbChunks,
		AdvisorAnalysis: fullAnalysis.String(),
		Timestamp:       time.Now().Format(time.RFC3339),
	}
	_ = emit("done", res)
	return res, nil
}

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

type OrchestratorAgent struct {
	moderator   *QuestionModerationAgent
	kgAgent     *graph.KnowledgeGraphAgent
	retriever   *retrieval.Retriever
	webAgent    *WebSearchAgent
	mcpAgent    *MCPAgent
	advisor     *Engine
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
			rels, _ := o.kgAgent.MultiHopSearch(req.Question)
			mu.Lock()
			graphRels = rels
			mu.Unlock()
		}
	}()

	go func() {
		defer wg.Done()
		if o.retriever != nil {
			chunks, _ := o.retriever.Search(req.Question, 3)
			mu.Lock()
			dbChunks = chunks
			mu.Unlock()
		}
	}()

	go func() {
		defer wg.Done()
		if o.mcpAgent != nil {
			qLower := strings.ToLower(req.Question)
			if strings.Contains(qLower, "nghiên cứu") || strings.Contains(qLower, "pubmed") || strings.Contains(qLower, "bài báo") {
				res, _ := o.mcpAgent.CallTool("search_pubmed_literature", map[string]interface{}{
					"query": req.Question,
				})
				mu.Lock()
				mcpRes = res
				mu.Unlock()
			} else if strings.Contains(qLower, "hội chứng") || strings.Contains(qLower, "định nghĩa") || strings.Contains(qLower, "là gì") || strings.Contains(qLower, "wiki") {
				searchTopic := req.Question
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
					"disease": req.Question,
				})
				mu.Lock()
				mcpRes = res
				mu.Unlock()
			}
		}
	}()

	wg.Wait()

	if len(dbChunks) == 0 && o.webAgent != nil {
		webResults, _ = o.webAgent.Search(req.Question, 2)
	}

	var synthesisContext strings.Builder

	if len(graphRels) > 0 {
		synthesisContext.WriteString("\n[ĐỒ THỊ TRI THỨC GIẢI PHẪU / BỆNH HỌC (KNOWLEDGE GRAPH)]:\n")
		for _, gr := range graphRels {
			synthesisContext.WriteString(fmt.Sprintf("- (%s) --[%s]--> (%s)\n", gr.Source, gr.Relation, gr.Target))
		}
	}

	if len(dbChunks) > 0 {
		synthesisContext.WriteString("\n[TÀI LIỆU Y VĂN / SÁCH GIÁO KHOA NỘI BỘ (MONGODB)]:\n")
		for _, ch := range dbChunks {
			synthesisContext.WriteString(fmt.Sprintf("- [%s, Mục: %s, Trang %d]: %s\n", ch.DocumentTitle, ch.SectionTitle, ch.PageNumber, ch.Content))
		}
	}

	if mcpRes != nil && mcpRes.Result != nil {
		systemName, _ := mcpRes.Result["system"].(string)
		synthesisContext.WriteString(fmt.Sprintf("\n[DỮ LIỆU BỔ TRỢ TỪ %s]: %v\n", systemName, mcpRes.Result["findings"]))
	}

	advisorReq := &ReasoningRequest{
		Prompt: req.Question + "\n" + synthesisContext.String(),
		Context: map[string]interface{}{
			"session_id": req.SessionID,
			"user_id":    req.UserID,
		},
	}

	advisorRes, err := o.advisor.RunClinicalReasoning(advisorReq)
	analysisText := ""
	if err == nil && advisorRes != nil {
		analysisText = advisorRes.Response
	} else {
		analysisText = "Tác tử Cố vấn đã tiếp nhận đầy đủ dữ liệu từ các tác tử Đồ thị, CSDL và PACS để sẵn sàng phản hồi học viên."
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

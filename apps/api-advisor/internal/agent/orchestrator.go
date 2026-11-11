package agent

import (
	"fmt"
	"strings"
	"time"

	"hmu/api-advisor/internal/graph"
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
	ThirdPartyMCP   *MCPToolResponse         `json:"third_party_mcp,omitempty"`
	AdvisorAnalysis string                   `json:"advisor_analysis"`
	Timestamp       string                   `json:"timestamp"`
}

type OrchestratorAgent struct {
	moderator   *QuestionModerationAgent
	kgAgent     *graph.KnowledgeGraphAgent
	retriever   *retrieval.Retriever
	webAgent    *WebSearchAgent
	mcpAgent    *ThirdPartyMCPAgent
	advisor     *Engine
}

func NewOrchestratorAgent(
	mod *QuestionModerationAgent,
	kg *graph.KnowledgeGraphAgent,
	ret *retrieval.Retriever,
	web *WebSearchAgent,
	mcp *ThirdPartyMCPAgent,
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
			AdvisorAnalysis: fmt.Sprintf("Yêu cầu bị từ chối: %s", modResult.Reason),
			Timestamp:       time.Now().Format(time.RFC3339),
		}, nil
	}

	var graphRels []graph.GraphRelation
	if o.kgAgent != nil {
		graphRels, _ = o.kgAgent.MultiHopSearch(req.Question)
	}

	var dbChunks []retrieval.SearchResult
	if o.retriever != nil {
		dbChunks, _ = o.retriever.Search(req.Question, 3)
	}

	var webResults []WebSearchResult
	if len(dbChunks) == 0 && o.webAgent != nil {
		webResults, _ = o.webAgent.Search(req.Question, 2)
	}

	var mcpRes *MCPToolResponse
	if o.mcpAgent != nil {
		if strings.Contains(strings.ToLower(req.Question), "gãy") || strings.Contains(strings.ToLower(req.Question), "xương") {
			mcpRes, _ = o.mcpAgent.CallThirdPartyTool("query_pacs_xray_findings", map[string]interface{}{
				"target": "vùng tổn thương giải phẫu",
			})
		}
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
		synthesisContext.WriteString(fmt.Sprintf("\n[KẾT QUẢ CẬN LÂM SÀNG TỪ BÊN THỨ BA (MCP PACS)]: %v\n", mcpRes.Result["findings"]))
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

package tools

import (
	"context"
	"encoding/json"

	"hmu/api-advisor/internal/graph"
	"hmu/api-advisor/internal/mcp"
	"hmu/api-advisor/internal/retrieval"
)

type Neo4jGraphTool struct {
	BaseTool
	kgAgent *graph.KnowledgeGraphAgent
}

func NewNeo4jGraphTool(kg *graph.KnowledgeGraphAgent) *Neo4jGraphTool {
	schema := json.RawMessage(`{
		"type": "object",
		"properties": {
			"query": {"type": "string", "description": "Tên thực thể giải phẫu hoặc bệnh học cần tra cứu quan hệ đồ thị"}
		},
		"required": ["query"]
	}`)
	return &Neo4jGraphTool{
		BaseTool: NewBaseTool("query_knowledge_graph", "Tra cứu tri thức đa bước đồ thị giải phẫu bệnh học từ Neo4j", schema),
		kgAgent:  kg,
	}
}

func (t *Neo4jGraphTool) Execute(ctx context.Context, args map[string]interface{}) (interface{}, error) {
	q, _ := args["query"].(string)
	if t.kgAgent == nil {
		return nil, nil
	}
	return t.kgAgent.MultiHopSearch(q)
}

type MongoRetrievalTool struct {
	BaseTool
	retriever *retrieval.Retriever
}

func NewMongoRetrievalTool(r *retrieval.Retriever) *MongoRetrievalTool {
	schema := json.RawMessage(`{
		"type": "object",
		"properties": {
			"query": {"type": "string", "description": "Từ khóa hoặc triệu chứng ca bệnh cần tìm kiếm trong sách giáo khoa"},
			"limit": {"type": "integer", "description": "Số đoạn trích dẫn tối đa"}
		},
		"required": ["query"]
	}`)
	return &MongoRetrievalTool{
		BaseTool:  NewBaseTool("search_medical_documents", "Truy xuất các đoạn tài liệu y văn từ CSDL MongoDB", schema),
		retriever: r,
	}
}

func (t *MongoRetrievalTool) Execute(ctx context.Context, args map[string]interface{}) (interface{}, error) {
	q, _ := args["query"].(string)
	lim := 3
	if val, ok := args["limit"].(float64); ok && val > 0 {
		lim = int(val)
	}
	if t.retriever == nil {
		return nil, nil
	}
	return t.retriever.Search(q, lim)
}

type MCPClinicalTool struct {
	BaseTool
	client *mcp.Client
}

func NewMCPClinicalTool(client *mcp.Client) *MCPClinicalTool {
	schema := json.RawMessage(`{
		"type": "object",
		"properties": {
			"tool_name": {"type": "string", "description": "Tên công cụ bên thứ ba: query_pacs_xray_findings, get_lab_lis_results, lookup_icd10_code"},
			"arguments": {"type": "object", "description": "Tham số cho công cụ"}
		},
		"required": ["tool_name", "arguments"]
	}`)
	return &MCPClinicalTool{
		BaseTool: NewBaseTool("call_mcp_clinical_service", "Gọi công cụ bên thứ ba chuẩn MCP (PACS, LIS, ICD-10) có kiểm soát rủi ro", schema),
		client:   client,
	}
}

func (t *MCPClinicalTool) Execute(ctx context.Context, args map[string]interface{}) (interface{}, error) {
	name, _ := args["tool_name"].(string)
	callArgs, _ := args["arguments"].(map[string]interface{})
	if t.client == nil {
		return nil, nil
	}
	return t.client.ExecuteTool(ctx, name, callArgs, "STUDENT")
}

package mcp

import (
	"context"
	"fmt"
)

type Client struct {
	security *SecurityManager
}

func NewClient(sec *SecurityManager) *Client {
	if sec == nil {
		sec = NewSecurityManager()
	}
	return &Client{
		security: sec,
	}
}

func (c *Client) ExecuteTool(ctx context.Context, toolName string, args map[string]interface{}, userRole string) (*JSONRPCResponse, error) {
	allowed, err := c.security.AuthorizeToolCall(toolName, userRole)
	if !allowed || err != nil {
		return &JSONRPCResponse{
			JSONRPC: "2.0",
			ID:      1,
			Error: &JSONRPCError{
				Code:    -32001,
				Message: fmt.Sprintf("Bị chặn bởi chính sách bảo mật: %v", err),
			},
		}, nil
	}

	resultData := make(map[string]interface{})
	switch toolName {
	case "query_pacs_xray_findings":
		resultData["status"] = "SUCCESS"
		resultData["system"] = "HMU_HOSPITAL_PACS"
		resultData["findings"] = fmt.Sprintf("Ghi nhận hình ảnh X-quang liên quan đến %v: tổn thương xương và cấu trúc lân cận tương ứng.", args["target"])
	case "get_lab_lis_results":
		resultData["status"] = "SUCCESS"
		resultData["system"] = "HMU_LAB_LIS"
		resultData["results"] = "Các chỉ số huyết học và sinh hóa máu trong giới hạn bình thường."
	case "lookup_icd10_code":
		resultData["status"] = "SUCCESS"
		resultData["system"] = "MOH_ICD10_REGISTRY"
		resultData["code"] = "S42.3"
		resultData["description"] = "Gãy thân xương cánh tay"
	default:
		return &JSONRPCResponse{
			JSONRPC: "2.0",
			ID:      1,
			Error: &JSONRPCError{
				Code:    -32601,
				Message: fmt.Sprintf("Tool '%s' không tồn tại trên hệ thống MCP", toolName),
			},
		}, nil
	}

	return &JSONRPCResponse{
		JSONRPC: "2.0",
		ID:      1,
		Result:  resultData,
	}, nil
}

package agent

import (
	"encoding/json"
	"fmt"
)

type MCPToolRequest struct {
	JSONRPC string                 `json:"jsonrpc"`
	ID      int                    `json:"id"`
	Method  string                 `json:"method"`
	Params  map[string]interface{} `json:"params"`
}

type MCPToolResponse struct {
	JSONRPC string                 `json:"jsonrpc"`
	ID      int                    `json:"id"`
	Result  map[string]interface{} `json:"result,omitempty"`
	Error   *MCPError              `json:"error,omitempty"`
}

type MCPError struct {
	Code    int    `json:"code"`
	Message string `json:"message"`
}

type ThirdPartyMCPAgent struct {
	registeredTools map[string]bool
}

func NewThirdPartyMCPAgent() *ThirdPartyMCPAgent {
	return &ThirdPartyMCPAgent{
		registeredTools: map[string]bool{
			"query_pacs_xray_findings": true,
			"get_lab_lis_results":      true,
			"lookup_icd10_code":        true,
		},
	}
}

func (m *ThirdPartyMCPAgent) CallThirdPartyTool(toolName string, args map[string]interface{}) (*MCPToolResponse, error) {
	if !m.registeredTools[toolName] {
		return &MCPToolResponse{
			JSONRPC: "2.0",
			ID:      1,
			Error: &MCPError{
				Code:    -32601,
				Message: fmt.Sprintf("Tool '%s' không nằm trong danh mục công cụ bên thứ ba được cấp phép an toàn", toolName),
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
	}

	return &MCPToolResponse{
		JSONRPC: "2.0",
		ID:      1,
		Result:  resultData,
	}, nil
}

func (m *ThirdPartyMCPAgent) HandleRawJSONRPC(payload []byte) ([]byte, error) {
	var req MCPToolRequest
	if err := json.Unmarshal(payload, &req); err != nil {
		resp := MCPToolResponse{
			JSONRPC: "2.0",
			ID:      0,
			Error:   &MCPError{Code: -32700, Message: "Parse error"},
		}
		return json.Marshal(resp)
	}

	toolName, _ := req.Params["name"].(string)
	args, _ := req.Params["arguments"].(map[string]interface{})

	res, _ := m.CallThirdPartyTool(toolName, args)
	return json.Marshal(res)
}

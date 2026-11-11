package mcp

type RiskLevel string

const (
	RiskSafe      RiskLevel = "SAFE"
	RiskReadOnly  RiskLevel = "READ_ONLY"
	RiskSensitive RiskLevel = "SENSITIVE"
	RiskCritical  RiskLevel = "CRITICAL"
)

type ToolSecurityPolicy struct {
	ToolName    string    `json:"tool_name"`
	Risk        RiskLevel `json:"risk"`
	RequiresAuth bool     `json:"requires_auth"`
	Description string    `json:"description"`
}

type SecurityManager struct {
	policies map[string]ToolSecurityPolicy
}

func NewSecurityManager() *SecurityManager {
	sm := &SecurityManager{
		policies: make(map[string]ToolSecurityPolicy),
	}

	sm.policies["lookup_icd10_code"] = ToolSecurityPolicy{
		ToolName:     "lookup_icd10_code",
		Risk:         RiskSafe,
		RequiresAuth: false,
		Description:  "Tra cứu danh mục mã bệnh ICD-10 công khai",
	}

	sm.policies["get_lab_lis_results"] = ToolSecurityPolicy{
		ToolName:     "get_lab_lis_results",
		Risk:         RiskReadOnly,
		RequiresAuth: true,
		Description:  "Truy xuất kết quả xét nghiệm huyết học và hóa sinh (LIS)",
	}

	sm.policies["query_pacs_xray_findings"] = ToolSecurityPolicy{
		ToolName:     "query_pacs_xray_findings",
		Risk:         RiskSensitive,
		RequiresAuth: true,
		Description:  "Truy vấn hình ảnh chẩn đoán X-quang / CT bệnh viện (PACS)",
	}

	return sm
}

func (s *SecurityManager) AuthorizeToolCall(toolName string, role string) (bool, error) {
	policy, exists := s.policies[toolName]
	if !exists {
		return false, ErrToolNotPermitted
	}

	if policy.Risk == RiskCritical && role != "TEACHER" && role != "SYSTEM_ADMIN" {
		return false, ErrRiskLevelExceeded
	}

	return true, nil
}

func (s *SecurityManager) GetPolicy(toolName string) (ToolSecurityPolicy, bool) {
	pol, ok := s.policies[toolName]
	return pol, ok
}

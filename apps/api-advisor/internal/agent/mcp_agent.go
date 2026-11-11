package agent

import (
	"context"

	"hmu/api-advisor/internal/mcp"
)

type MCPAgent struct {
	client *mcp.Client
}

func NewMCPAgent() *MCPAgent {
	sec := mcp.NewSecurityManager()
	return &MCPAgent{
		client: mcp.NewClient(sec),
	}
}

func (m *MCPAgent) CallTool(toolName string, args map[string]interface{}) (*mcp.JSONRPCResponse, error) {
	ctx := context.Background()
	return m.client.ExecuteTool(ctx, toolName, args, "STUDENT")
}

func (m *MCPAgent) GetClient() *mcp.Client {
	return m.client
}

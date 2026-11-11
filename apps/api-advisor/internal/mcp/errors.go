package mcp

import "errors"

var (
	ErrUnsupportedTransport   = errors.New("unsupported MCP transport type")
	ErrNotConnected           = errors.New("MCP client not connected")
	ErrAlreadyConnected       = errors.New("MCP client already connected")
	ErrInitializeFailed       = errors.New("MCP handshake initialize failed")
	ErrToolNotFound           = errors.New("MCP requested tool not found in catalog")
	ErrToolNotPermitted       = errors.New("MCP tool is not permitted by security guardrail")
	ErrRiskLevelExceeded      = errors.New("user role does not have permission to execute high-risk clinical tool")
	ErrInvalidJSONRPCResponse = errors.New("invalid JSON-RPC 2.0 response format")
	ErrExecutionTimeout       = errors.New("MCP tool execution timed out")
)

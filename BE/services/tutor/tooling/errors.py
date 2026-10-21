class TutorChatError(Exception):
    code = "tutor_chat_error"

class ConversationNotFoundError(TutorChatError):
    code = "conversation_not_found"

class ConversationPermissionError(TutorChatError):
    code = "conversation_forbidden"

class MessageNotFoundError(TutorChatError):
    code = "message_not_found"

class InvalidToolCallError(TutorChatError):
    code = "invalid_tool_call"

class UnknownToolError(TutorChatError):
    code = "unknown_tool"

class ToolPermissionError(TutorChatError):
    code = "tool_forbidden"

class ToolExecutionTimeoutError(TutorChatError):
    code = "tool_timeout"

class ToolExecutionError(TutorChatError):
    code = "tool_execution_error"

class DuplicateToolCallError(TutorChatError):
    code = "duplicate_tool_call"

class ToolSourceConflictError(ToolPermissionError):
    code = "tool_source_conflict"

class AgentContextLimitError(TutorChatError):
    code = "agent_context_limit"

class AgentBudgetExhaustedError(TutorChatError):
    code = "agent_budget_exhausted"

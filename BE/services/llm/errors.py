class LLMError(Exception):
    code = "llm_error"

class LLMConnectionError(LLMError):
    code = "llm_connection_error"

class LLMTimeoutError(LLMError):
    code = "llm_timeout"

class LLMRateLimitError(LLMError):
    code = "llm_rate_limit"

class LLMInvalidResponseError(LLMError):
    code = "llm_invalid_response"

class LLMCapabilityError(LLMError):
    code = "llm_capability_error"

class StructuredOutputError(LLMError):
    code = "structured_output_error"

    def __init__(
        self,
        message: str,
        *,
        raw_content: str = "",
        attempts: int = 1,
    ) -> None:
        super().__init__(message)
        self.raw_content = raw_content
        self.attempts = attempts
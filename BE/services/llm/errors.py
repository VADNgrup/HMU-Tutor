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

class LLMInputTooLargeError(LLMError):
    code = "llm_input_too_large"

    def __init__(self, *, estimated_tokens: int, max_input_tokens: int) -> None:
        super().__init__(f"Estimated input tokens {estimated_tokens} exceed the request budget {max_input_tokens}")
        
        self.estimated_tokens = estimated_tokens
        self.max_input_tokens = max_input_tokens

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

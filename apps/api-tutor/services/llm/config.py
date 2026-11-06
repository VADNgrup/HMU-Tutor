from pydantic import BaseModel

class LLMCapabilities(BaseModel):
    supports_streaming: bool = True
    supports_tools: bool = False
    supports_json_object: bool = True
    supports_json_schema: bool = False

class LLMConfig(BaseModel):
    model: str
    base_url: str
    api_key: str

    timeout_seconds: float = 180
    max_retries: int = 2
    max_concurrency: int = 1

    context_window: int = 8192
    default_max_tokens: int = 1024
    default_temperature: float = 0.3

    capabilities: LLMCapabilities

def get_llm_config() -> LLMConfig:
    from core.config import settings

    return LLMConfig(
        model=settings.LLM_MODEL,
        base_url=settings.LLM_BASE_URL,
        api_key=settings.LLM_API_KEY,
        timeout_seconds=settings.LLM_TIMEOUT_SECONDS,
        max_retries=settings.LLM_MAX_RETRIES,
        max_concurrency=settings.LLM_MAX_CONCURRENCY,
        context_window=settings.LLM_CONTEXT_WINDOW,
        default_max_tokens=settings.LLM_DEFAULT_MAX_TOKENS,
        default_temperature=settings.LLM_DEFAULT_TEMPERATURE,
        capabilities=LLMCapabilities(
            supports_streaming=settings.LLM_SUPPORTS_STREAMING,
            supports_tools=settings.LLM_SUPPORTS_TOOLS,
            supports_json_object=settings.LLM_SUPPORTS_JSON_OBJECT,
            supports_json_schema=settings.LLM_SUPPORTS_JSON_SCHEMA,
        ),
    )

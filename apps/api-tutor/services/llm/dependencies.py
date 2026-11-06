from services.llm.client import LLMClient
from services.llm.config import get_llm_config
from services.llm.openai_compatible import OpenAICompatibleProvider
from services.llm.structured_output import StructuredOutputParser

_llm_client: LLMClient | None = None

def get_llm_client() -> LLMClient:
    global _llm_client
    if _llm_client is None:
        config = get_llm_config()
        provider = OpenAICompatibleProvider(config)

        _llm_client = LLMClient(
            provider=provider,
            config=config,
            parser=StructuredOutputParser(),
        )

    return _llm_client

async def close_llm_client() -> None:
    global _llm_client

    if _llm_client is not None:
        await _llm_client.close()
        _llm_client = None
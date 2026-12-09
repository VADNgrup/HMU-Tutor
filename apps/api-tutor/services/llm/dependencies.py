from services.llm.client import LLMClient
from services.llm.config import get_llm_config, LLMConfig, LLMCapabilities
from services.llm.openai_compatible import OpenAICompatibleProvider
from services.llm.structured_output import StructuredOutputParser

_llm_clients: dict[str, LLMClient] = {}

def get_llm_client(function_name: str = "default") -> LLMClient:
    """
    Lấy LLMClient tương ứng với từng chức năng (Function-Specific Routing).
    Hỗ trợ đọc cấu hình động từ MongoDB WebSetting ('llm-provider-config').
    Nếu chưa cấu hình riêng hoặc kế thừa mặc định thì fallback về 'default' hoặc file .env.
    """
    global _llm_clients

    if function_name in _llm_clients:
        return _llm_clients[function_name]

    config = resolve_llm_config_for_function(function_name)
    provider = OpenAICompatibleProvider(config)
    client = LLMClient(
        provider=provider,
        config=config,
        parser=StructuredOutputParser(),
    )
    _llm_clients[function_name] = client
    return client


def resolve_llm_config_for_function(function_name: str = "default") -> LLMConfig:
    """
    Xác định LLMConfig cho function_name:
    Ưu tiên đọc trực tiếp từ MongoDB WebSetting ('llm-provider-config').
    Chỉ fallback về file .env khi DB chưa có cấu hình.
    """
    from core.config import settings
    fallback = get_llm_config()

    try:
        import pymongo
        client = pymongo.MongoClient(settings.DATABASE_URL, serverSelectionTimeoutMS=2000)
        db = client[settings.DATABASE_NAME]
        doc = db["web_setting"].find_one({"name": "llm-provider-config"})
        client.close()

        if doc and isinstance(doc.get("config"), dict):
            cfg_dict = doc["config"]
            func_cfg = cfg_dict.get(function_name)

            if not func_cfg or func_cfg.get("inherit_default", False) or function_name == "default":
                func_cfg = cfg_dict.get("default", {})

            api_key = func_cfg.get("api_key")
            if not api_key:
                api_key = cfg_dict.get("default", {}).get("api_key") or settings.LLM_API_KEY

            model = func_cfg.get("model_name")
            if not model:
                model = cfg_dict.get("default", {}).get("model_name") or settings.LLM_MODEL

            base_url = func_cfg.get("base_url")
            if not base_url:
                base_url = cfg_dict.get("default", {}).get("base_url") or settings.LLM_BASE_URL

            temperature = float(func_cfg.get("temperature", settings.LLM_DEFAULT_TEMPERATURE))
            max_tokens = int(func_cfg.get("max_tokens", settings.LLM_DEFAULT_MAX_TOKENS))
            timeout = float(func_cfg.get("timeout_seconds", settings.LLM_TIMEOUT_SECONDS))

            return LLMConfig(
                model=model,
                base_url=base_url,
                api_key=api_key,
                timeout_seconds=timeout,
                max_retries=settings.LLM_MAX_RETRIES,
                max_concurrency=settings.LLM_MAX_CONCURRENCY,
                context_window=settings.LLM_CONTEXT_WINDOW,
                default_max_tokens=max_tokens,
                default_temperature=temperature,
                capabilities=LLMCapabilities(
                    supports_streaming=settings.LLM_SUPPORTS_STREAMING,
                    supports_tools=settings.LLM_SUPPORTS_TOOLS,
                    supports_json_object=settings.LLM_SUPPORTS_JSON_OBJECT,
                    supports_json_schema=settings.LLM_SUPPORTS_JSON_SCHEMA,
                ),
            )
    except Exception as e:
        import logging
        logging.getLogger("llm.dependencies").warning(f"Error fetching llm-provider-config from MongoDB: {e}")

    return fallback


async def get_dynamic_llm_config(function_name: str = "default") -> LLMConfig:
    """
    Lấy LLMConfig bất đồng bộ có truy vấn trực tiếp từ MongoDB WebSetting.
    """
    from models.web_setting import WebSetting
    from core.config import settings

    fallback = get_llm_config()

    try:
        setting = await WebSetting.find_one({"name": "llm-provider-config"})
        if not setting or not setting.config:
            return fallback

        cfg_dict = setting.config
        func_cfg = cfg_dict.get(function_name)

        if not func_cfg or func_cfg.get("inherit_default", False) or function_name == "default":
            func_cfg = cfg_dict.get("default", {})

        api_key = func_cfg.get("api_key") or settings.LLM_API_KEY
        model = func_cfg.get("model_name") or settings.LLM_MODEL
        base_url = func_cfg.get("base_url") or settings.LLM_BASE_URL
        temperature = float(func_cfg.get("temperature", settings.LLM_DEFAULT_TEMPERATURE))
        max_tokens = int(func_cfg.get("max_tokens", settings.LLM_DEFAULT_MAX_TOKENS))
        timeout = float(func_cfg.get("timeout_seconds", settings.LLM_TIMEOUT_SECONDS))

        return LLMConfig(
            model=model,
            base_url=base_url,
            api_key=api_key,
            timeout_seconds=timeout,
            max_retries=settings.LLM_MAX_RETRIES,
            max_concurrency=settings.LLM_MAX_CONCURRENCY,
            context_window=settings.LLM_CONTEXT_WINDOW,
            default_max_tokens=max_tokens,
            default_temperature=temperature,
            capabilities=LLMCapabilities(
                supports_streaming=settings.LLM_SUPPORTS_STREAMING,
                supports_tools=settings.LLM_SUPPORTS_TOOLS,
                supports_json_object=settings.LLM_SUPPORTS_JSON_OBJECT,
                supports_json_schema=settings.LLM_SUPPORTS_JSON_SCHEMA,
            ),
        )
    except Exception:
        return fallback


async def get_async_llm_client(function_name: str = "default") -> LLMClient:
    """
    Khởi tạo hoặc reload LLMClient theo đúng cấu hình mới nhất trong DB cho function_name.
    """
    config = await get_dynamic_llm_config(function_name)
    provider = OpenAICompatibleProvider(config)
    return LLMClient(
        provider=provider,
        config=config,
        parser=StructuredOutputParser(),
    )


def reset_llm_cache():
    """Xóa cache LLM clients và reset orchestrator khi Admin cập nhật cấu hình mới trên web."""
    global _llm_clients
    _llm_clients.clear()
    try:
        from runtime.dependencies import reset_execution_orchestrator
        reset_execution_orchestrator()
    except Exception:
        pass


async def close_llm_client() -> None:
    global _llm_clients
    for client in _llm_clients.values():
        try:
            await client.close()
        except Exception:
            pass
    _llm_clients.clear()

import json
import logging
from typing import AsyncIterator, List, Optional, Union

import httpx

from config.config import Settings

logger = logging.getLogger(__name__)


class PatientAgent:
    def __init__(self):
        settings = Settings()
        self.model_name = settings.MODEL_NAME
        self.api_key = settings.MODEL_API_KEY
        self.base_url = settings.MODEL_BASE_URL
        if self.base_url:
            self.base_url = self.base_url.rstrip("/")

    def _resolve_url(self) -> str:
        if not self.base_url:
            raise RuntimeError("LLM service is not configured (missing base URL)")
        url = self.base_url
        if url.endswith("/chat/completions"):
            return url
        if url.endswith("/v1"):
            return f"{url}/chat/completions"
        return f"{url}/v1/chat/completions"

    def _get_headers(self) -> dict:
        headers = {"Content-Type": "application/json"}
        if self.api_key and self.api_key.strip() and self.api_key.strip().lower() not in ("none", "null", "undefined", ""):
            headers["Authorization"] = f"Bearer {self.api_key.strip()}"
        return headers

    async def stream_reply(
        self,
        messages_or_system: Union[List[dict], str],
        context: Optional[str] = None,
        temperature: float = 0.3,
        max_tokens: int = 250,
        completion_prompt: Optional[str] = None,
    ) -> AsyncIterator[str]:
        url = self._resolve_url()
        headers = self._get_headers()
        timeout = httpx.Timeout(60.0, connect=10.0)

        if isinstance(messages_or_system, list):
            messages = messages_or_system
        else:
            messages = [{"role": "system", "content": messages_or_system}]
            if context:
                messages.append({"role": "user", "content": context})

        payload = {
            "model": self.model_name,
            "messages": messages,
            "temperature": temperature,
            "max_tokens": max_tokens,
            "stream": True,
            "chat_template_kwargs": {"enable_thinking": False},
        }

        async with httpx.AsyncClient(timeout=timeout) as client:
            async with client.stream("POST", url, headers=headers, json=payload) as response:
                response.raise_for_status()
                async for line in response.aiter_lines():
                    if not line or not line.startswith("data:"):
                        continue
                    data = line.removeprefix("data:").strip()
                    if data == "[DONE]":
                        break
                    try:
                        event = json.loads(data)
                    except json.JSONDecodeError:
                        continue
                    choices = event.get("choices", [])
                    if not choices:
                        continue
                    delta = choices[0].get("delta", {})
                    chunk = delta.get("content")
                    if chunk:
                        yield chunk

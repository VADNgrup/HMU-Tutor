import json
import logging
from typing import AsyncIterator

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

    async def stream_reply(
        self, system_prompt: str, context: str, temperature: float = 0.6, max_tokens: int = 400
    ) -> AsyncIterator[str]:
        if not self.base_url or not self.api_key:
            raise RuntimeError("LLM chưa được cấu hình (MODEL_BASE_URL/MODEL_API_KEY)")

        timeout = httpx.Timeout(None, connect=20.0)
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }
        payload = {
            "model": self.model_name,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": context},
            ],
            "temperature": temperature,
            "max_tokens": max_tokens,
            "stream": True,
        }

        async with httpx.AsyncClient(timeout=timeout) as client:
            async with client.stream(
                "POST", f"{self.base_url}/chat/completions", headers=headers, json=payload
            ) as response:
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
                    chunk = choices[0].get("delta", {}).get("content")
                    if chunk:
                        yield chunk

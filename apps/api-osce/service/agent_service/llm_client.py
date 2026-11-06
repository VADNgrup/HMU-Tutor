import json
import logging
import re
from typing import Dict, Optional, Sequence

import httpx
from fastapi import HTTPException

from config.config import Settings

logger = logging.getLogger(__name__)


class LLMClient:
    def __init__(self):
        settings = Settings()
        self.model_name = settings.MODEL_NAME
        self.api_key = settings.MODEL_API_KEY
        self.base_url = settings.MODEL_BASE_URL
        if self.base_url:
            self.base_url = self.base_url.rstrip("/")

    async def generate_completion(
        self,
        messages: Sequence[Dict[str, str]],
        temperature: float = 0.0,
        max_tokens: int = 2000,
        response_format: Optional[Dict[str, str]] = None,
    ) -> str:
        if not self.base_url or not self.api_key:
            raise HTTPException(status_code=500, detail="LLM chưa được cấu hình (MODEL_BASE_URL/MODEL_API_KEY)")

        timeout = httpx.Timeout(600.0, connect=20.0)
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }
        payload: Dict[str, object] = {
            "model": self.model_name,
            "messages": list(messages),
            "temperature": temperature,
            "max_tokens": max_tokens,
        }
        if response_format is not None:
            payload["response_format"] = response_format

        async with httpx.AsyncClient(timeout=timeout) as client:
            response = await client.post(f"{self.base_url}/chat/completions", headers=headers, json=payload)
            response.raise_for_status()
            data = response.json()
            return data["choices"][0]["message"]["content"]

    async def generate_json_completion(
        self,
        messages: Sequence[Dict[str, str]],
        temperature: float = 0.0,
        max_tokens: int = 2000,
    ) -> dict:
        content_text = await self.generate_completion(
            messages=messages,
            temperature=temperature,
            max_tokens=max_tokens,
            response_format={"type": "json_object"},
        )
        content_text = self.clean_json_response(content_text)

        try:
            return json.loads(content_text)
        except json.JSONDecodeError:
            retry_max_tokens = min(max_tokens * 2, 8000)
            logger.warning("Model returned invalid JSON, retrying once with max_tokens=%s", retry_max_tokens)
            retry_text = await self.generate_completion(
                messages=messages,
                temperature=temperature,
                max_tokens=retry_max_tokens,
                response_format={"type": "json_object"},
            )
            retry_text = self.clean_json_response(retry_text)
            try:
                return json.loads(retry_text)
            except json.JSONDecodeError as e:
                logger.error("Model returned invalid JSON twice: %s", retry_text[:1000])
                raise HTTPException(status_code=502, detail="Model returned invalid JSON") from e

    @staticmethod
    def clean_json_response(text: str) -> str:
        match = re.search(r"```(?:json)?\s*(.*?)\s*```", text, re.DOTALL)
        return match.group(1).strip() if match else text.strip()

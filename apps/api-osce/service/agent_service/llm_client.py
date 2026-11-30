import json
import logging
import re
from typing import Dict, Optional, Sequence

import httpx
from fastapi import HTTPException

from config.config import Settings

logger = logging.getLogger(__name__)


class LLMClient:
    def __init__(self, function_name: str = "default"):
        settings = Settings()
        self.model_name = settings.MODEL_NAME
        self.api_key = settings.MODEL_API_KEY
        self.base_url = settings.MODEL_BASE_URL

        try:
            import pymongo
            client = pymongo.MongoClient(settings.DATABASE_URL or settings.MONGO_URI, serverSelectionTimeoutMS=1500)
            db = client[settings.DB_NAME]
            doc = db["web_setting"].find_one({"name": "llm-provider-config"})
            client.close()

            if doc and isinstance(doc.get("config"), dict):
                cfg = doc["config"]
                fn_cfg = cfg.get(function_name)
                if not fn_cfg or fn_cfg.get("inherit_default", False) or function_name == "default":
                    fn_cfg = cfg.get("default", {})

                if fn_cfg.get("api_key"):
                    self.api_key = fn_cfg["api_key"]
                if fn_cfg.get("model_name"):
                    self.model_name = fn_cfg["model_name"]
                if fn_cfg.get("base_url"):
                    self.base_url = fn_cfg["base_url"]
        except Exception as e:
            logger.warning(f"Could not load llm-provider-config from DB: {e}")

        if self.base_url:
            self.base_url = self.base_url.rstrip("/")

    def _resolve_url(self) -> str:
        if not self.base_url:
            raise HTTPException(status_code=500, detail="LLM chưa được cấu hình (thiếu MODEL_BASE_URL)")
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

    async def generate_completion(
        self,
        messages: Sequence[Dict[str, str]],
        temperature: float = 0.0,
        max_tokens: int = 3000,
        response_format: Optional[Dict[str, str]] = None,
    ) -> str:
        url = self._resolve_url()
        headers = self._get_headers()
        timeout = httpx.Timeout(600.0, connect=20.0)
        payload: Dict[str, object] = {
            "model": self.model_name,
            "messages": list(messages),
            "temperature": temperature,
            "max_tokens": max_tokens,
        }
        if response_format is not None:
            payload["response_format"] = response_format

        async with httpx.AsyncClient(timeout=timeout) as client:
            response = await client.post(url, headers=headers, json=payload)
            response.raise_for_status()
            data = response.json()
            content = data["choices"][0]["message"]["content"] or ""
            if "</think>" in content:
                content = content.split("</think>")[-1].strip()
            return content

    async def generate_json_completion(
        self,
        messages: Sequence[Dict[str, str]],
        temperature: float = 0.0,
        max_tokens: int = 3000,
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
        if "</think>" in text:
            text = text.split("</think>")[-1].strip()
        match = re.search(r"```(?:json)?\s*(.*?)\s*```", text, re.DOTALL)
        if match:
            return match.group(1).strip()
        first_brace = text.find("{")
        last_brace = text.rfind("}")
        if first_brace != -1 and last_brace != -1 and last_brace > first_brace:
            return text[first_brace : last_brace + 1].strip()
        return text.strip()

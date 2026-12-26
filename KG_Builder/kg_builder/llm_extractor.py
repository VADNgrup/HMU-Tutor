"""Trích xuất MedicalConcept + quan hệ + wikipage bằng LLM."""
from __future__ import annotations

import json
import logging
import re
from typing import Any

import httpx
from tenacity import retry, stop_after_attempt, wait_exponential

log = logging.getLogger(__name__)


CONCEPT_PROMPT = """Bạn là chuyên gia y khoa trích xuất Knowledge Graph từ tài liệu y khoa tiếng Việt.

Cho văn bản sau (trích từ tài liệu "{doc_id}", trang {page_start}-{page_end}, chủ đề "{topic_title}"), hãy:
1. Trích xuất TẤT CẢ MedicalConcept quan trọng, mỗi khái niệm thuộc một category:
   - disease | symptom | drug | test | procedure | anatomy
2. Trích xuất quan hệ giữa các khái niệm đã liệt kê:
   - HAS_SYMPTOM, TREATED_BY, DIAGNOSED_BY, DIFFERENTIAL_OF, CONTRAINDICATED_FOR

Chỉ trả về JSON theo schema (không giải thích):
{{
  "concepts": [
    {{"name": "tên tiếng Việt", "category": "disease", "aliases": [], "description": "", "code": "ICD-10 nếu có"}}
  ],
  "relations": [
    {{"source_name": "tên concept", "target_name": "tên concept", "type": "HAS_SYMPTOM", "evidence": "câu trích ngắn"}}
  ]
}}

Văn bản:
---
{text}
---
"""


WIKIPAGE_PROMPT = """Bạn là giảng viên y khoa biên soạn học liệu cho sinh viên.

Chủ đề: {topic_title}
Tài liệu: {doc_id}, trang {page_start}-{page_end}

Từ nội dung gốc dưới đây, hãy viết một wikipage markdown có cấu trúc:
# Tiêu đề
## Đại cương
## Nguyên nhân / Cơ chế bệnh sinh
## Triệu chứng lâm sàng
## Chẩn đoán (xét nghiệm, hình ảnh)
## Chẩn đoán phân biệt
## Phác đồ điều trị
## Bảng thuốc (nếu có, dạng bảng markdown)
## Tài liệu tham khảo

Trả về JSON (chỉ JSON):
{{
  "title": "Tiêu đề",
  "slug": "url-slug-tieng-viet",
  "summary": "Tóm tắt 2-3 câu",
  "why_reason": "Lý do sư phạm",
  "prerequisites": ["mã chủ đề"],
  "content_markdown": "toàn bộ nội dung markdown"
}}

Nội dung gốc:
---
{text}
---
"""


class LLMError(RuntimeError):
    pass


def normalize_ollama_url(url: str) -> str:
    """Chấp nhận http://host:11434, .../api, .../api/chat hoặc .../v1 -> http://host:11434"""
    url = (url or "http://localhost:11434").strip().rstrip("/")
    for suffix in ("/api/chat", "/api/generate", "/api", "/v1"):
        if url.endswith(suffix):
            url = url[: -len(suffix)]
            break
    return url


def parse_json_loose(content: str) -> dict[str, Any]:
    """Model cục bộ đôi khi bọc JSON trong ```json ... ``` hoặc thêm chữ thừa."""
    content = (content or "").strip()
    if not content:
        return {}
    try:
        data = json.loads(content)
    except json.JSONDecodeError:
        fence = re.search(r"```(?:json)?\s*(.*?)```", content, re.DOTALL)
        candidate = fence.group(1) if fence else content
        start, end = candidate.find("{"), candidate.rfind("}")
        if start < 0 or end <= start:
            raise
        data = json.loads(candidate[start:end + 1])
    return data if isinstance(data, dict) else {}


class LLMExtractor:
    """provider = "ollama" (API gốc /api/chat của Ollama) hoặc "openai" (mọi API tương thích OpenAI)."""

    def __init__(
        self,
        api_key: str = "",
        base_url: str = "",
        model: str = "",
        provider: str = "openai",
        num_ctx: int = 16384,
        timeout: float = 600.0,
        max_chars: int = 20000,
        temperature: float = 0.1,
    ):
        self.provider = provider.lower().strip()
        self.model = model
        self.num_ctx = num_ctx
        self.max_chars = max_chars
        self.temperature = temperature
        if self.provider == "ollama":
            self.base_url = normalize_ollama_url(base_url)
            self.http = httpx.Client(base_url=self.base_url, timeout=timeout)
            self.client = None
        else:
            from openai import OpenAI
            self.base_url = base_url
            self.client = OpenAI(api_key=api_key or "none", base_url=base_url, timeout=timeout)
            self.http = None

    # ------------------------------------------------------------------ #
    def check(self) -> None:
        """Kiểm tra Ollama đang chạy và model đã được pull, báo lỗi rõ ràng nếu không."""
        if self.provider != "ollama":
            return
        try:
            r = self.http.get("/api/tags", timeout=10)
            r.raise_for_status()
        except httpx.HTTPError as exc:
            raise LLMError(
                f"Không kết nối được Ollama tại {self.base_url}. "
                "Hãy mở Ollama (hoặc chạy `ollama serve`) và kiểm tra LLM_BASE_URL trong .env."
            ) from exc
        names = {m.get("name", "") for m in r.json().get("models", [])}
        wanted = self.model if ":" in self.model else f"{self.model}:latest"
        if self.model not in names and wanted not in names:
            raise LLMError(
                f"Ollama chưa có model '{self.model}'. Chạy: ollama pull {self.model} "
                f"(đang có: {', '.join(sorted(names)) or 'không có model nào'})"
            )

    @retry(stop=stop_after_attempt(3), wait=wait_exponential(min=1, max=10), reraise=True)
    def _chat_json(self, user_prompt: str) -> dict[str, Any]:
        messages = [{"role": "user", "content": user_prompt}]
        if self.provider == "ollama":
            r = self.http.post("/api/chat", json={
                "model": self.model,
                "messages": messages,
                "stream": False,
                "format": "json",
                "options": {"temperature": self.temperature, "num_ctx": self.num_ctx},
            })
            r.raise_for_status()
            content = r.json().get("message", {}).get("content", "")
        else:
            resp = self.client.chat.completions.create(
                model=self.model,
                messages=messages,
                temperature=self.temperature,
                response_format={"type": "json_object"},
            )
            content = resp.choices[0].message.content or "{}"
        return parse_json_loose(content)

    @retry(stop=stop_after_attempt(3), wait=wait_exponential(min=1, max=10), reraise=True)
    def chat(self, messages: list[dict[str, str]], temperature: float | None = None) -> str:
        """Gọi chat thường (trả về văn bản, không ép JSON)."""
        temp = self.temperature if temperature is None else temperature
        if self.provider == "ollama":
            r = self.http.post("/api/chat", json={
                "model": self.model,
                "messages": messages,
                "stream": False,
                "options": {"temperature": temp, "num_ctx": self.num_ctx},
            })
            r.raise_for_status()
            return r.json().get("message", {}).get("content", "") or ""
        resp = self.client.chat.completions.create(
            model=self.model, messages=messages, temperature=temp,
        )
        return resp.choices[0].message.content or ""

    def extract_concepts(
        self, text: str, doc_id: str, topic_title: str,
        page_start: int, page_end: int,
    ) -> dict[str, Any]:
        if not text.strip():
            return {"concepts": [], "relations": []}
        prompt = CONCEPT_PROMPT.format(
            doc_id=doc_id, topic_title=topic_title,
            page_start=page_start, page_end=page_end,
            text=text[: self.max_chars],
        )
        try:
            data = self._chat_json(prompt)
        except Exception as exc:
            log.warning("LLM concept extraction failed: %s", exc)
            return {"concepts": [], "relations": []}
        concepts = data.get("concepts", []) or []
        relations = data.get("relations", []) or []
        return {
            "concepts": [c for c in concepts if isinstance(c, dict)],
            "relations": [r for r in relations if isinstance(r, dict)],
        }

    def build_wikipage(
        self, text: str, topic_title: str, doc_id: str,
        page_start: int, page_end: int,
    ) -> dict[str, Any]:
        prompt = WIKIPAGE_PROMPT.format(
            topic_title=topic_title, doc_id=doc_id,
            page_start=page_start, page_end=page_end,
            text=text[: self.max_chars],
        )
        try:
            return self._chat_json(prompt)
        except Exception as exc:
            log.warning("LLM wikipage build failed: %s", exc)
            return {}

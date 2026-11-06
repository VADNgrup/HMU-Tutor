import json
import re
from typing import TypeVar
from pydantic import BaseModel, ValidationError
from services.llm.errors import StructuredOutputError

T = TypeVar("T", bound=BaseModel)

class StructuredOutputParser:

    @staticmethod
    def parse(content: str, schema: type[T]) -> T:
        cleaned = StructuredOutputParser._extract_json(content)
        try:
            data = json.loads(cleaned)
        except json.JSONDecodeError as e:
            raise StructuredOutputError(
                f"Invalid JSON: {e}",
                raw_content=content,
            ) from e
        try:
            return schema.model_validate(data)
        except ValidationError as e:
            raise StructuredOutputError(
                f"Schema validation failed: {e}",
                raw_content=content,
            ) from e

    @staticmethod
    def correction_message(schema: type[BaseModel], invalid_content: str, error: Exception) -> str:
        return (
            "Phản hồi trước không đúng cấu trúc yêu cầu.\n"
            f"Lỗi: {error}\n"
            "Hãy trả về duy nhất một JSON object hợp lệ theo JSON Schema sau:\n"
            f"{json.dumps(schema.model_json_schema(), ensure_ascii=False)}\n"
            "Không dùng markdown fence và không thêm giải thích."
        )

    @staticmethod
    def _extract_json(content: str) -> str:
        text = content.strip()
        if text.startswith("```"):
            text = re.sub(r"^```(?:json)?\s*", "", text)
            text = re.sub(r"\s*```$", "", text)
        start = text.find("{")
        end = text.rfind("}")
        if start < 0 or end < start:
            raise StructuredOutputError(
                "No JSON object found",
                raw_content=content,
            )
        return text[start :  end + 1]
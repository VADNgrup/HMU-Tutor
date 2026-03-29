import asyncio
import json
import logging
from typing import AsyncGenerator, List, Dict

import httpx

from config.config import Settings
from core.http_client import get_http_client

logger = logging.getLogger(__name__)


class QwenService:
    _client: httpx.AsyncClient | None = None

    def __init__(self, model_name: str, base_url: str, api_key: str, http_client: httpx.AsyncClient | None = None):
        """
        Sử dụng http client dùng chung (đã mở ở lifespan) nếu caller không truyền vào.
        """
        self.model_name = model_name
        self.base_url = (base_url or "").rstrip("/")
        self.api_key = api_key
        self.system_prompt = (
            "Bạn là Cố vấn học tập AI chuyên nghiệp của trường Đại học Y Hà Nội (HMU). "
            "Nhiệm vụ: Phân tích năng lực lâm sàng và kiến thức y khoa của sinh viên qua các bài tập OSCE. "
            "Dựa vào lịch sử hội thoại, hãy đưa ra nhận xét chính xác, hỗ trợ sinh viên tiến bộ. "
            "Trả lời bằng tiếng Việt, súc tích và đúng thuật ngữ chuyên môn."
        )

        self.settings = Settings()
        QwenService._client = http_client or QwenService._client or get_http_client()

    async def generate_response(
        self,
        user_text: str,
        image_b64: str,
        history_context: List[Dict[str, str]],
    ) -> AsyncGenerator[str, None]:
        # Chế độ giả lập: không gọi model thật, mô phỏng stream + trễ
        # if self.settings.MOCK_TUTOR_MODEL or not self.base_url:
        #     for chunk in [
        #         "Xin chào, ",
        #         "đây là phản hồi mock. ",
        #         "Model thật đang tắt.",
        #     ]:
        #         await asyncio.sleep(0.1)
        #         yield chunk
        #     return

        if QwenService._client is None:
            QwenService._client = get_http_client()

        messages = [{"role": "system", "content": self.system_prompt}]
        messages.extend(history_context)

        current_user_content = [{"type": "text", "text": user_text}]
        if image_b64:
            current_user_content.append(
                {
                    "type": "image_url",
                    "image_url": {"url": f"data:image/jpeg;base64,{image_b64}"},
                }
            )

        messages.append({"role": "user", "content": current_user_content})

        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }

        endpoint = f"{self.base_url}/chat/completions"

        payload = {
            "model": self.model_name,
            "messages": messages,
            "stream": True,
            "temperature": 0.5,
            "max_tokens": 1500,
        }

        try:
            async with QwenService._client.stream(
                "POST",
                endpoint,
                json=payload,
                headers=headers,
            ) as response:
                if response.status_code != 200:
                    error_detail = await response.aread()
                    yield f"Lỗi Server AI ({response.status_code}): {error_detail.decode()}"
                    return

                async for line in response.aiter_lines():
                    if not line or line.strip() == "":
                        continue

                    if line.startswith("data: "):
                        data_str = line[6:].strip()

                        if data_str == "[DONE]":
                            break

                        try:
                            chunk_json = json.loads(data_str)
                            delta_content = chunk_json["choices"][0]["delta"].get("content", "")
                            if delta_content:
                                yield delta_content
                        except Exception:
                            continue

        except httpx.RequestError as e:
            logger.error(f"Network Error: {str(e)}")
            yield f"Lỗi kết nối mạng: {str(e)}"
        except Exception as e:
            logger.error(f"Unexpected Error: {str(e)}")
            yield f"Lỗi xử lý: {str(e)}"

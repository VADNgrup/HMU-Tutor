import httpx

from config.config import Settings


class STTAgent:
    def __init__(self):
        settings = Settings()
        self.base_url = (settings.AUDIO_STT_BASE_URL or "").rstrip("/")
        self.api_key = settings.AUDIO_STT_API_KEY or settings.GROQ_API_KEY
        self.model = settings.AUDIO_STT_MODEL
        self.path = settings.AUDIO_STT_TRANSCRIPT_PATH
        self.timeout = settings.AUDIO_STT_TIMEOUT

    async def transcribe(self, audio_bytes: bytes, filename: str) -> str:
        if not self.base_url or not self.api_key:
            raise RuntimeError("STT chưa được cấu hình (AUDIO_STT_BASE_URL/AUDIO_STT_API_KEY)")

        headers = {"Authorization": f"Bearer {self.api_key}"}
        data = {"model": self.model, "response_format": "json"}
        files = {"file": (filename, audio_bytes)}

        async with httpx.AsyncClient(timeout=self.timeout) as client:
            response = await client.post(f"{self.base_url}{self.path}", headers=headers, data=data, files=files)
            response.raise_for_status()
            return response.json().get("text", "").strip()

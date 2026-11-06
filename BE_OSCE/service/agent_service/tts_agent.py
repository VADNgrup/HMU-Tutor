import asyncio
import httpx

from config.config import Settings


class TTSAgent:
    def __init__(self):
        settings = Settings()
        self.voice = settings.AUDIO_TTS_VOICE or "vi-VN-HoaiMyNeural"
        self.timeout = settings.AUDIO_TTS_TIMEOUT
        self.base_url = (settings.AUDIO_TTS_BASE_URL or "").rstrip("/")
        self.api_key = settings.AUDIO_TTS_API_KEY
        self.model = settings.AUDIO_TTS_MODEL or "tts-1"

    async def synthesize(self, text: str) -> bytes:
        return await asyncio.wait_for(self._synthesize(text), timeout=self.timeout)

    async def _synthesize(self, text: str) -> bytes:
        if self.base_url:
            headers = {"Content-Type": "application/json"}
            if self.api_key:
                headers["Authorization"] = f"Bearer {self.api_key}"
            payload = {
                "model": self.model,
                "input": text,
                "voice": self.voice,
            }
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                response = await client.post(f"{self.base_url}/audio/speech", headers=headers, json=payload)
                response.raise_for_status()
                return response.content

        import edge_tts

        communicate = edge_tts.Communicate(text, voice=self.voice)
        chunks = []
        async for chunk in communicate.stream():
            if chunk["type"] == "audio":
                chunks.append(chunk["data"])
        return b"".join(chunks)

import asyncio
import logging
from datetime import datetime, timedelta
from typing import AsyncIterator, List, Optional, Tuple

from beanie import PydanticObjectId
from fastapi import HTTPException

from helpers import MessageHelper, PatientProfileHelper, SessionHelper, StationAttemptHelper
from models.enums import MediaType, MessageContentType, MessageSender, SessionStatus, StationType
from models.message import Message, MessageAudio
from models.station_attempt import StationAttempt
from schemas.message import MessageAudioView, MessageItemView, MessagePageView
from service.agent_service import prompts
from service.agent_service.patient_agent import PatientAgent
from service.agent_service.sentence_splitter import SentenceSplitter
from service.agent_service.stt_agent import STTAgent
from service.agent_service.tts_agent import TTSAgent
from service.exam.interview_station_handler import InterviewStationHandler
from service.media.media_service import MediaAssetService
from service.exam.station_snapshot import resolve_patient

logger = logging.getLogger(__name__)

DIALOG_CONTEXT_LIMIT = 10


class MessageService:
    def __init__(self):
        self.session_helper = SessionHelper()
        self.attempt_helper = StationAttemptHelper()
        self.message_helper = MessageHelper()
        self.patient_helper = PatientProfileHelper()
        self.station_handler = InterviewStationHandler()
        self.patient_agent = PatientAgent()
        self.media_service = MediaAssetService()
        self.stt_agent = STTAgent()
        self.tts_agent = TTSAgent()

    async def get_active_interview_attempt(
        self, session_id: PydanticObjectId, user_id: PydanticObjectId
    ) -> StationAttempt:
        session = await self.session_helper.get_by_id(session_id)
        if not session or session.user_id != user_id:
            raise HTTPException(status_code=404, detail="Session not found")
        if session.initialization_state != "READY" or session.status != SessionStatus.IN_PROGRESS:
            raise HTTPException(status_code=409, detail="Phiên không còn ở trạng thái thi.")

        attempt = await self.attempt_helper.get_active(session_id)
        if not attempt or attempt.station_type != StationType.PATIENT_INTERVIEW:
            raise HTTPException(status_code=400, detail="No active interview station")

        if attempt.started_at:
            deadline = attempt.started_at + timedelta(seconds=attempt.time_limit)
            if datetime.utcnow() >= deadline:
                raise HTTPException(status_code=400, detail="Station time is over")

        return attempt

    async def history(self, attempt_id: PydanticObjectId) -> List[Message]:
        return await self.message_helper.list_by_attempt(attempt_id)

    async def get_result_messages(
        self,
        session_id: PydanticObjectId,
        attempt_id: PydanticObjectId,
        owner_id: Optional[PydanticObjectId],
        limit: int,
        after_sequence: Optional[int],
    ) -> MessagePageView:
        session = await self.session_helper.get_by_id(session_id)
        if not session:
            raise HTTPException(status_code=404, detail="Session not found")
        if owner_id is not None and session.user_id != owner_id:
            raise HTTPException(status_code=403, detail="Not your session")
        if session.status == SessionStatus.FINALIZING:
            raise HTTPException(status_code=409, detail="Session results are still being evaluated")
        if session.status != SessionStatus.COMPLETED:
            raise HTTPException(status_code=400, detail="Session is not finished yet")

        attempt = await self.attempt_helper.get_by_id(attempt_id)
        if not attempt or attempt.session_id != session_id:
            raise HTTPException(status_code=404, detail="Station attempt not found in this session")
        if attempt.station_type != StationType.PATIENT_INTERVIEW:
            raise HTTPException(status_code=400, detail="Messages are only available for interview stations")

        messages = await self.message_helper.list_page_by_attempt(
            attempt_id, limit, after_sequence
        )
        has_more = len(messages) > limit
        page = messages[:limit]
        return MessagePageView(
            attempt_id=attempt.id,
            items=[
                MessageItemView(
                    id=message.id,
                    sequence=message.sequence,
                    sender=message.sender,
                    message_type=message.message_type,
                    text=message.text,
                    audio=MessageAudioView(
                        media_asset_id=message.audio.media_asset_id,
                        transcript=message.audio.transcript,
                    ) if message.audio else None,
                    created_at=message.created_at,
                )
                for message in page
            ],
            has_more=has_more,
            next_after_sequence=page[-1].sequence if has_more and page else None,
        )

    async def send_message(self, attempt: StationAttempt, text: str) -> Tuple[Message, AsyncIterator[str]]:
        return await self._persist_and_reply(attempt, text)

    async def send_audio_message(
        self, attempt: StationAttempt, media_asset_id: PydanticObjectId
    ) -> Tuple[Message, AsyncIterator[str]]:
        audio_bytes, asset = await self.media_service.download_audio_bytes(
            media_asset_id, attempt.session_id, attempt.id
        )
        transcript = await self._transcribe(audio_bytes, asset.original_filename)

        return await self._persist_and_reply(
            attempt, transcript,
            message_type=MessageContentType.AUDIO,
            audio=MessageAudio(media_asset_id=media_asset_id, transcript=transcript),
        )

    async def send_audio_bytes(
        self, attempt: StationAttempt, audio_bytes: bytes, mime_type: str
    ) -> Tuple[Message, AsyncIterator[str]]:
        extension = self._audio_extension(mime_type)
        filename = f"{attempt.id}.{extension}"
        transcript_result, asset_result = await asyncio.gather(
            self._transcribe(audio_bytes, filename),
            self.media_service.upload_bytes(
                data=audio_bytes,
                original_filename=filename,
                media_type=MediaType.AUDIO,
                category="session_audio",
                mime_type=mime_type,
                session_id=attempt.session_id,
                attempt_id=attempt.id,
            ),
            return_exceptions=True,
        )
        if isinstance(transcript_result, BaseException):
            raise transcript_result

        audio = None
        message_type = MessageContentType.TEXT
        if isinstance(asset_result, BaseException):
            logger.warning("Failed to persist student audio: %s", asset_result)
        else:
            audio = MessageAudio(media_asset_id=asset_result.id, transcript=transcript_result)
            message_type = MessageContentType.AUDIO

        return await self._persist_and_reply(
            attempt, transcript_result, message_type=message_type, audio=audio
        )

    async def _transcribe(self, audio_bytes: bytes, filename: str) -> str:
        try:
            transcript = await self.stt_agent.transcribe(audio_bytes, filename=filename)
        except Exception as e:
            logger.warning("STT failed: %s", e)
            raise HTTPException(status_code=503, detail=f"STT lỗi: {e}")
        if not transcript or not transcript.strip():
            raise HTTPException(status_code=400, detail="Could not transcribe audio")
        return transcript.strip()

    @staticmethod
    def _audio_extension(mime_type: str) -> str:
        media_type = mime_type.split(";", 1)[0].strip().lower()
        extensions = {
            "audio/webm": "webm",
            "audio/ogg": "ogg",
            "audio/mp4": "m4a",
            "audio/mpeg": "mp3",
            "audio/wav": "wav",
            "audio/x-wav": "wav",
        }
        return extensions.get(media_type, "webm")

    async def stream_voice_reply(
        self, reply_stream: AsyncIterator[str]
    ) -> AsyncIterator[dict]:
        sentence_queue = asyncio.Queue(maxsize=2)
        output_queue = asyncio.Queue(maxsize=4)
        splitter = SentenceSplitter()
        finished = object()
        failed = object()

        async def read_reply():
            try:
                async for chunk in reply_stream:
                    for sentence in splitter.append(chunk):
                        await sentence_queue.put(sentence)

                remaining = splitter.flush()
                if remaining:
                    await sentence_queue.put(remaining)
            except Exception as exc:
                await output_queue.put((failed, exc))
            finally:
                await sentence_queue.put(finished)

        async def synthesize():
            index = 0
            try:
                while True:
                    sentence = await sentence_queue.get()
                    if sentence is finished:
                        break
                    audio = await self._safe_synthesize(sentence)
                    await output_queue.put({
                        "kind": "segment",
                        "index": index,
                        "text": sentence,
                        "audio": audio,
                    })
                    index += 1
            except Exception as exc:
                await output_queue.put((failed, exc))
            finally:
                await output_queue.put(finished)

        reader = asyncio.create_task(read_reply())
        speaker = asyncio.create_task(synthesize())

        try:
            while True:
                item = await output_queue.get()
                if item is finished:
                    break
                if isinstance(item, tuple) and item[0] is failed:
                    raise item[1]
                yield item
        finally:
            for task in (reader, speaker):
                if not task.done():
                    task.cancel()
            await asyncio.gather(reader, speaker, return_exceptions=True)

    async def _safe_synthesize(self, text: str) -> Optional[bytes]:
        try:
            return await self.tts_agent.synthesize(text)
        except Exception as e:
            logger.warning("TTS failed, skipping audio for this sentence: %s", e)
            return None

    async def save_agent_reply(
        self, attempt_id: PydanticObjectId, sequence: int, text: str,
    ) -> Message:
        await self.assert_active(attempt_id)
        return await self.message_helper.create(
            Message(
                attempt_id=attempt_id,
                sequence=sequence,
                sender=MessageSender.PATIENT_AGENT,
                message_type=MessageContentType.TEXT,
                text=text,
            )
        )

    async def _persist_and_reply(
        self, attempt: StationAttempt, text: str,
        message_type: MessageContentType = MessageContentType.TEXT,
        audio: Optional[MessageAudio] = None,
    ) -> Tuple[Message, AsyncIterator[str]]:
        attempt = await self.assert_active(attempt.id)
        station = await self.station_handler.resolve_station(attempt)
        if not station:
            raise HTTPException(status_code=404, detail="Station content not found")

        patient = await resolve_patient(station, self.patient_helper)
        if not patient:
            raise HTTPException(status_code=404, detail="Patient profile not found")

        recent = await self.message_helper.list_recent_by_attempt(attempt.id, limit=DIALOG_CONTEXT_LIMIT - 1)
        sequence = (recent[-1].sequence + 1) if recent else 0

        student_message = await self.message_helper.create(
            Message(
                attempt_id=attempt.id,
                sequence=sequence,
                sender=MessageSender.STUDENT,
                message_type=message_type,
                text=text,
                audio=audio,
            )
        )

        dialog = []
        for m in recent:
            content = m.text or (m.audio.transcript if m.audio else None)
            if not content:
                continue
            dialog.append({"role": "assistant" if m.sender == MessageSender.PATIENT_AGENT else "user", "content": content})
        dialog.append({"role": "user", "content": text})

        context = prompts.format_interview_context(patient, station, dialog)
        llm_messages = prompts.format_interview_messages(patient, station, dialog)
        reply_stream = self.patient_agent.stream_reply(llm_messages, context=context)

        return student_message, reply_stream

    async def assert_active(self, attempt_id):
        attempt = await self.attempt_helper.get_by_id(attempt_id)
        if not attempt: raise HTTPException(status_code=404, detail="Không tìm thấy lượt trạm.")
        session = await self.session_helper.get_by_id(attempt.session_id)
        if not session: raise HTTPException(status_code=404, detail="Không tìm thấy phiên thi.")
        active = await self.get_active_interview_attempt(session.id, session.user_id)
        if active.id != attempt_id: raise HTTPException(status_code=409, detail="Trạm đã được chuyển hoặc nộp.")
        return active

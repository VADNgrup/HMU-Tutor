import asyncio
import base64
import json
import logging
from datetime import datetime, timezone
from typing import Optional
from uuid import uuid4

from beanie import PydanticObjectId
from fastapi import APIRouter, Depends, HTTPException, Query, Response, WebSocket, WebSocketDisconnect

from auth.current_user import get_current_user, require_role
from auth.jwt_handler import decode_jwt
from config.config import Settings
from helpers import StationAttemptHelper, UserHelper
from models.enums import SessionStatus, UserRole
from models.token import RefreshToken
from models.user import User
from schemas.session import StartSessionRequest, StartTimerRequest, SubmitStationRequest, VideoCheckpointRequest, CloseVideoCheckpointRequest
from service.exam.evaluation_service import EvaluationService
from service.exam.message_service import MessageService
from service.exam.session_service import SessionService

logger = logging.getLogger(__name__)

MAX_AUDIO_TURN_BYTES = 10 * 1024 * 1024
SUPPORTED_AUDIO_TYPES = {
    "audio/webm",
    "audio/ogg",
    "audio/mp4",
    "audio/mpeg",
    "audio/wav",
    "audio/x-wav",
}

router = APIRouter()
service = SessionService()
evaluation_service = EvaluationService()
message_service = MessageService()
user_helper = UserHelper()
attempt_helper = StationAttemptHelper()


def _owner_filter(user: User) -> Optional[PydanticObjectId]:
    return None if user.role == UserRole.SYSTEM_ADMIN else user.id


@router.post("")
async def start_session(response: Response, payload: Optional[StartSessionRequest] = None, user: User = Depends(get_current_user)):
    result = await service.start_exam_session(user)
    response.status_code = 202 if result["initialization_state"] == "PREPARING" else 200 if result["resumed"] else 201
    if response.status_code == 202: response.headers["Retry-After"] = "2"
    return result


@router.get("/entry")
async def session_entry(user: User = Depends(get_current_user)):
    return await service.entry(user)


@router.get("")
async def list_sessions(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    status: Optional[SessionStatus] = None,
    user: User = Depends(get_current_user),
):
    return await service.list_sessions(user.id, page, page_size, status=status)


@router.get("/{session_id}")
async def get_session(session_id: PydanticObjectId, user: User = Depends(get_current_user)):
    return await service.get_session(session_id, _owner_filter(user))


@router.get("/{session_id}/current-station")
async def current_station(session_id: PydanticObjectId, user: User = Depends(get_current_user)):
    return await service.current_station(session_id, _owner_filter(user))


@router.post("/{session_id}/current-station/start-timer")
async def start_station_timer(
    session_id: PydanticObjectId,
    payload: Optional[StartTimerRequest] = None,
    user: User = Depends(get_current_user),
):
    attempt_id = payload.attempt_id if payload else None
    return await service.start_station_timer(session_id, attempt_id, _owner_filter(user))


@router.post("/{session_id}/current-station/submit")
async def submit_station(
    session_id: PydanticObjectId,
    payload: SubmitStationRequest,
    sync_eval: Optional[bool] = Query(default=None),
    user: User = Depends(get_current_user),
):
    answers = {str(a.question_id): a.answer_text for a in payload.answers}
    raw_payload: dict = dict(answers)
    if payload.telemetry is not None:
        raw_payload["telemetry"] = payload.telemetry
        raw_payload["answers"] = answers
    if payload.video_position_seconds is not None:
        raw_payload["video_position_seconds"] = payload.video_position_seconds
    return await service.submit_station(
        session_id, payload.attempt_id, raw_payload, _owner_filter(user), sync_eval=sync_eval
    )


@router.post("/{session_id}/finish")
async def finish_session(
    session_id: PydanticObjectId,
    sync_eval: Optional[bool] = Query(default=None),
    user: User = Depends(get_current_user),
):
    return await service.finish_session(session_id, _owner_filter(user), sync_eval=sync_eval)


@router.post("/{session_id}/cancel")
@router.post("/{session_id}/abandon", include_in_schema=False)
async def cancel_session(
    session_id: PydanticObjectId,
    user: User = Depends(get_current_user),
):
    return await service.cancel_session(session_id, _owner_filter(user))


@router.post("/{session_id}/current-station/auto-save")
async def auto_save(
    session_id: PydanticObjectId, payload: SubmitStationRequest, user: User = Depends(get_current_user)
):
    answers = {str(a.question_id): a.answer_text for a in payload.answers}
    raw_payload: dict = dict(answers)
    if payload.telemetry is not None:
        raw_payload["telemetry"] = payload.telemetry
        raw_payload["answers"] = answers
    if payload.video_position_seconds is not None:
        raw_payload["video_position_seconds"] = payload.video_position_seconds
    return await service.auto_save(session_id, payload.attempt_id, raw_payload, _owner_filter(user))


@router.post("/{session_id}/current-station/checkpoints/{checkpoint_id}/open")
async def open_video_checkpoint(session_id: PydanticObjectId, checkpoint_id: PydanticObjectId,
                                payload: VideoCheckpointRequest, user: User = Depends(get_current_user)):
    return await service.video_checkpoint(session_id, payload.attempt_id, checkpoint_id, _owner_filter(user))


@router.post("/{session_id}/current-station/checkpoints/{checkpoint_id}/close")
async def close_video_checkpoint(session_id: PydanticObjectId, checkpoint_id: PydanticObjectId,
                                 payload: CloseVideoCheckpointRequest, user: User = Depends(get_current_user)):
    return await service.video_checkpoint(session_id, payload.attempt_id, checkpoint_id, _owner_filter(user), action=payload.action, answer_text=payload.answer_text)


@router.get("/{session_id}/results")
async def get_results(session_id: PydanticObjectId, user: User = Depends(get_current_user)):
    return await service.get_results(session_id, _owner_filter(user))


@router.get("/{session_id}/attempts/{attempt_id}/messages")
async def get_result_messages(
    session_id: PydanticObjectId,
    attempt_id: PydanticObjectId,
    limit: int = Query(default=30, ge=1, le=100),
    after_sequence: Optional[int] = Query(default=None, ge=0),
    user: User = Depends(get_current_user),
):
    return await message_service.get_result_messages(
        session_id, attempt_id, _owner_filter(user), limit, after_sequence
    )


@router.get("/{session_id}/grading-payload", dependencies=[Depends(require_role(UserRole.SYSTEM_ADMIN))])
async def grading_payload(session_id: PydanticObjectId):
    return await evaluation_service.gather_session_payload(session_id)


@router.post("/{session_id}/evaluate", dependencies=[Depends(require_role(UserRole.SYSTEM_ADMIN))])
async def evaluate_session(session_id: PydanticObjectId):
    await evaluation_service.evaluate_session(session_id)
    return await service.get_session(session_id)


def _message_json(msg) -> dict:
    return {
        "id": str(msg.id),
        "sequence": msg.sequence,
        "sender": msg.sender,
        "message_type": msg.message_type,
        "text": msg.text,
        "audio": {
            "media_asset_id": str(msg.audio.media_asset_id), "transcript": msg.audio.transcript,
        } if msg.audio else None,
        "created_at": msg.created_at.isoformat(),
    }


async def _stream_reply_to_client(websocket, attempt, student_message, reply_stream, enable_voice: bool = False):
    await websocket.send_json({"event": "message", "message": _message_json(student_message)})
    turn_id = uuid4().hex
    await websocket.send_json({"event": "reply_start", "turn_id": turn_id})

    reply_parts = []
    index = 0
    try:
        if enable_voice:
            async for item in message_service.stream_voice_reply(reply_stream):
                reply_parts.append(item["text"])
                audio = item["audio"]
                await websocket.send_json({
                    "event": "reply_segment",
                    "turn_id": turn_id,
                    "index": item["index"],
                    "text": item["text"],
                    "mime_type": "audio/mpeg" if audio else None,
                    "audio_base64": base64.b64encode(audio).decode() if audio else None,
                })
        else:
            async for chunk in reply_stream:
                if not chunk:
                    continue
                reply_parts.append(chunk)
                await websocket.send_json({
                    "event": "reply_segment",
                    "turn_id": turn_id,
                    "index": index,
                    "text": chunk,
                    "mime_type": None,
                    "audio_base64": None,
                })
                index += 1
    except Exception as e:
        logger.error("Patient agent stream failed: %s", e)
        await websocket.send_json({"event": "reply_error", "turn_id": turn_id, "detail": str(e)})
        return

    full_reply = (" ".join(reply_parts) if enable_voice else "".join(reply_parts)).strip()
    if not full_reply:
        await websocket.send_json({"event": "reply_error", "turn_id": turn_id, "detail": "Empty reply"})
        return
    agent_message = await message_service.save_agent_reply(
        attempt.id, student_message.sequence + 1, full_reply,
    )
    await websocket.send_json({
        "event": "reply_end", "turn_id": turn_id, "message": _message_json(agent_message)
    })


@router.websocket("/{session_id}/current-station/chat")
async def chat_websocket(websocket: WebSocket, session_id: str):
    await websocket.accept()

    token = websocket.query_params.get("token")
    user = None
    if token:
        try:
            token_record = await RefreshToken.find_one(
                RefreshToken.token == token,
                RefreshToken.is_revoked == False,
                RefreshToken.expires_at > datetime.now(timezone.utc),
            )
            if token_record:
                user = await User.find_one({"_id": token_record.user_id})
        except Exception:
            user = None

        if not user:
            try:
                payload = decode_jwt(token)
                if payload:
                    user = await user_helper.get_by_id(payload.get("user_id"))
            except Exception:
                user = None

    if not user:
        await websocket.close(code=1008)
        return

    try:
        session_obj_id = PydanticObjectId(session_id)
    except Exception:
        await websocket.close(code=1008)
        return

    try:
        session_doc = await service._get_session_or_404(session_obj_id, _owner_filter(user))
    except HTTPException as e:
        await websocket.send_json({"event": "error", "detail": e.detail})
        await websocket.close(code=1008)
        return

    attempt_id_param = websocket.query_params.get("attempt_id")
    attempt = None
    if attempt_id_param:
        try:
            req_att_id = PydanticObjectId(attempt_id_param)
            target_attempt = await attempt_helper.get_by_id(req_att_id)
            if target_attempt and target_attempt.session_id == session_obj_id:
                attempt = target_attempt
        except Exception:
            attempt = None

    if not attempt:
        try:
            attempt = await message_service.get_active_interview_attempt(session_obj_id, session_doc.user_id)
        except HTTPException as e:
            await websocket.send_json({"event": "error", "detail": e.detail})
            await websocket.close(code=1008)
            return

    history = await message_service.history(attempt.id)
    await websocket.send_json({"event": "history", "messages": [_message_json(m) for m in history]})

    ws_voice_param = websocket.query_params.get("enable_voice")
    if ws_voice_param is not None:
        default_voice = ws_voice_param.strip().lower() in ("true", "1")
    else:
        default_voice = Settings().ENABLE_VOICE_TTS

    audio_buffer = None
    audio_size = 0
    audio_mime_type = "audio/webm"
    turn_lock = asyncio.Lock()

    async def add_audio_chunk(chunk: bytes) -> bool:
        nonlocal audio_buffer, audio_size
        if audio_buffer is None:
            await websocket.send_json({"event": "error", "detail": "audio_start required"})
            return False
        if not chunk:
            return True
        if audio_size + len(chunk) > MAX_AUDIO_TURN_BYTES:
            audio_buffer = None
            audio_size = 0
            await websocket.send_json({"event": "error", "detail": "Audio turn is too large"})
            return False
        audio_buffer.extend(chunk)
        audio_size += len(chunk)
        return True

    try:
        while True:
            incoming = await websocket.receive()
            if incoming["type"] == "websocket.disconnect":
                break

            binary = incoming.get("bytes")
            if binary is not None:
                await add_audio_chunk(binary)
                continue

            raw = incoming.get("text") or ""
            try:
                data = json.loads(raw)
            except json.JSONDecodeError:
                data = {"type": "text", "text": raw}

            msg_type = data.get("type", "text")
            msg_voice = data.get("enable_voice")
            active_voice = bool(msg_voice) if msg_voice is not None else default_voice

            if msg_type == "text":
                text = data.get("text", "")
                if not text or not text.strip():
                    continue

                async with turn_lock:
                    if not attempt:
                        try:
                            attempt = await message_service.get_active_interview_attempt(session_obj_id, user.id)
                        except HTTPException as e:
                            await websocket.send_json({"event": "error", "detail": e.detail})
                            continue

                    try:
                        student_message, reply_stream = await message_service.send_message(attempt, text)
                        await _stream_reply_to_client(websocket, attempt, student_message, reply_stream, enable_voice=active_voice)
                    except HTTPException as e:
                        await websocket.send_json({"event": "error", "detail": e.detail})
                    except Exception as e:
                        logger.error("Failed to process text message: %s", e)
                        await websocket.send_json({"event": "error", "detail": str(e)})

            elif msg_type == "audio":
                media_asset_id = data.get("media_asset_id")
                if not media_asset_id:
                    await websocket.send_json({"event": "error", "detail": "media_asset_id required"})
                    continue
                try:
                    media_asset_id = PydanticObjectId(media_asset_id)
                except Exception:
                    await websocket.send_json({"event": "error", "detail": "invalid media_asset_id"})
                    continue

                async with turn_lock:
                    if not attempt:
                        try:
                            attempt = await message_service.get_active_interview_attempt(session_obj_id, user.id)
                        except HTTPException as e:
                            await websocket.send_json({"event": "error", "detail": e.detail})
                            continue

                    try:
                        student_message, reply_stream = await message_service.send_audio_message(
                            attempt, media_asset_id
                        )
                        await _stream_reply_to_client(websocket, attempt, student_message, reply_stream, enable_voice=active_voice)
                    except HTTPException as e:
                        await websocket.send_json({"event": "error", "detail": e.detail})
                    except Exception as e:
                        logger.error("Failed to process audio message: %s", e)
                        await websocket.send_json({"event": "error", "detail": str(e)})

            elif msg_type == "audio_start":
                requested_type = str(data.get("mime_type") or "audio/webm")
                base_type = requested_type.split(";", 1)[0].strip().lower()
                if base_type not in SUPPORTED_AUDIO_TYPES:
                    await websocket.send_json({"event": "error", "detail": "Unsupported audio mime_type"})
                    continue
                audio_buffer = bytearray()
                audio_size = 0
                audio_mime_type = requested_type
                await websocket.send_json({
                    "event": "audio_ready",
                    "max_bytes": MAX_AUDIO_TURN_BYTES,
                })

            elif msg_type == "audio_chunk":
                encoded = data.get("audio_base64")
                if not isinstance(encoded, str):
                    await websocket.send_json({"event": "error", "detail": "audio_base64 required"})
                    continue
                try:
                    chunk = base64.b64decode(encoded, validate=True)
                except ValueError:
                    audio_buffer = None
                    audio_size = 0
                    await websocket.send_json({"event": "error", "detail": "Invalid audio_base64"})
                    continue
                await add_audio_chunk(chunk)

            elif msg_type == "audio_end":
                if audio_buffer is None:
                    await websocket.send_json({"event": "error", "detail": "audio_start required"})
                    continue
                if not audio_buffer:
                    audio_buffer = None
                    audio_size = 0
                    await websocket.send_json({"event": "error", "detail": "Audio turn is empty"})
                    continue

                audio_bytes = bytes(audio_buffer)
                mime_type = audio_mime_type
                audio_buffer = None
                audio_size = 0

                async with turn_lock:
                    if not attempt:
                        try:
                            attempt = await message_service.get_active_interview_attempt(session_obj_id, user.id)
                        except HTTPException as e:
                            await websocket.send_json({"event": "error", "detail": e.detail})
                            continue

                    await websocket.send_json({"event": "transcription_start"})
                    try:
                        student_message, reply_stream = await message_service.send_audio_bytes(
                            attempt, audio_bytes, mime_type
                        )
                        await _stream_reply_to_client(websocket, attempt, student_message, reply_stream, enable_voice=active_voice)
                    except HTTPException as e:
                        await websocket.send_json({"event": "error", "detail": e.detail})
                    except Exception as e:
                        logger.error("Failed to process audio turn: %s", e)
                        await websocket.send_json({"event": "error", "detail": str(e)})

            else:
                await websocket.send_json({"event": "error", "detail": f"message type '{msg_type}' not supported yet"})

    except WebSocketDisconnect:
        pass

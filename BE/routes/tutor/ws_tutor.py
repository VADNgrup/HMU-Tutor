from fastapi import APIRouter, WebSocket
from starlette.websockets import WebSocketDisconnect
from service.Tutor.history_service import HistoryService
from service.Tutor.model_integration import QwenService
from config.config import Settings
from models.tutor.chatbot_message import Role
from core.http_client import get_http_client
import os
import logging
import asyncio

logger = logging.getLogger(__name__)

MODEL_NAME = Settings().MODEL_NAME
BASE_URL = Settings().MODEL_BASE_URL
API_KEY = Settings().MODEL_API_KEY
MOCK_MODE = Settings().MOCK_TUTOR_MODEL or not BASE_URL

router = APIRouter()
history_service = HistoryService()
qwen_service = QwenService(model_name=MODEL_NAME, base_url=BASE_URL, api_key=API_KEY, http_client=get_http_client())

@router.websocket("/{student_id}")
async def tutor_chat_socket(websocket: WebSocket, student_id: str):
    await websocket.accept()
    mode = "MOCK" if MOCK_MODE else "REAL"
    logger.info(f"WS Connected: {student_id} | Mode={mode}")
    await websocket.send_json({"type": "meta", "content": f"Tutor mode: {mode}"})
    
    try:
        while True:
            # CHỐNG TREO: Timeout 5 phút nếu user không gửi tin
            try:
                data = await asyncio.wait_for(websocket.receive_json(), timeout=300.0)
            except asyncio.TimeoutError:
                logger.warning(f"WS Timeout: {student_id}")
                await websocket.send_json({"type": "error", "content": "Phiên làm việc hết hạn"})
                break
            except WebSocketDisconnect:
                break

            user_text = data.get("text", "")
            image_b64 = data.get("image_b64", None)

            # Xử lý song song: Lấy context và lưu tin user cùng lúc
            context, _ = await asyncio.gather(
                history_service.get_context_for_ai(student_id, limit=10),
                history_service.save_new_message(student_id, Role.STUDENT, user_text, image_b64),
                return_exceptions=True
            )

            if isinstance(context, Exception):
                logger.error(f"Context Error: {context}")
                context = []

            full_response = ""
            try:
                async for chunk in qwen_service.generate_response(user_text, image_b64, context):
                    full_response += chunk
                    await websocket.send_json({"type": "chunk", "content": chunk})
                
                await history_service.save_new_message(student_id, Role.TUTOR, full_response)
                await websocket.send_json({"type": "end"})
            except Exception as e:
                logger.error(f"AI Generation Error: {e}")
                await websocket.send_json({"type": "error", "content": "Lỗi khi tạo câu trả lời"})

    except Exception as e:
        logger.error(f"WS Critical Error {student_id}: {e}")
    finally:
        # BẮT BUỘC: Đóng kết nối để giải phóng tài nguyên
        await websocket.close()
        logger.info(f"WS Closed: {student_id}")

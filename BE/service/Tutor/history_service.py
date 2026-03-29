from models.tutor.chatbot_message import ChatbotMessage, Role
from helpers.tutor.helper_tutor import TutorHelper
import logging

logger = logging.getLogger(__name__)
class HistoryService:
    def __init__(self):
        self.tutor_helper = TutorHelper()

    async def get_context_for_ai(self, student_id: str, limit: int = 10):
        filter_query = {"student_id": student_id}

        messages = await self.tutor_helper.get_all(
            filter_query=filter_query,
            limit=limit,
            sort="-created_at" 
        )
        messages.reverse()
        
        # Map stored roles to OpenAI-style roles expected by the LLM API
        role_map = {
            Role.STUDENT: "user",
            Role.TUTOR: "assistant",
        }
        return [
            {"role": role_map.get(m.role, "user"), "content": m.content}
            for m in messages
        ]


    async def get_paged_history(self, student_id: str, last_message_id: str = None, limit: int = 20):
        filter_query = {"student_id": student_id}

        if last_message_id:
            obj_id = self.tutor_helper._ensure_objectid(last_message_id)
            filter_query["_id"] = {"$lt": obj_id}

        messages = await self.tutor_helper.get_all(
            filter_query=filter_query,
            limit=limit,
            sort="-created_at" 
        )
        return messages

    async def save_new_message(self, student_id: str, role: Role | str, content: str, image_b64: str | None = None):
        role_enum = Role(role) if not isinstance(role, Role) else role

        new_msg = ChatbotMessage(
            student_id=student_id,
            role=role_enum,
            content=content,
            attachments=[image_b64] if image_b64 else None,
        )

        try:
            return await self.tutor_helper.create(new_msg)
        except Exception as e:
            logger.error(f"DB write error: {e}")

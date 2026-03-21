import random
from typing import List, Optional, Dict, Any
from beanie import PydanticObjectId
from models.tutor.chatbot_message import ChatbotMessage
from models.tutor.chatbot_session import ChatbotSession
from fastapi import HTTPException
from datetime import datetime

class TutorHelper:
    @staticmethod
    async def get_recent_context(session_id: str):
        return []
    
    @staticmethod
    async def save_message(session_id: str, role: str, content: str, attachments: list = None):
        new_msg = {
            "session_id": session_id,
            "role": role,
            "content": content,
            "attachments": attachments,
            "times": datetime.utcnow()
        }
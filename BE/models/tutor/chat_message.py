import enum
from datetime import datetime, timezone
from typing import List, Optional, Dict, Any, Annotated
from beanie import Document, Indexed, PydanticObjectId
from pydantic import Field, BaseModel
from services.llm.types import TokenUsage

class MessageRole(str, enum.Enum):
    USER = "user"
    ASSISTANT = "assistant"
    SYSTEM = "system"

class MessageType(str, enum.Enum):
    TEXT = "text"
    VOICE = "voice"
    IMAGE = "image"
    ACTION = "action"  

class MessageStatus(str, enum.Enum):
    PENDING = "pending"
    PROCESSING = "processing"
    COMPLETED = "completed"
    FAILED = "failed"


class Citation(BaseModel):
    source_type: str  
    source_id: Optional[str] = None  
    label: str  
    excerpt: str  # Đoạn trích dẫn
    metadata: Dict[str, Any] = Field(default_factory=dict)  

class ToolExecution(BaseModel):
    name: str  
    status: str  
    argument_summary: Optional[str] = None  # Tóm tắt tham số đầu vào
    result_summary: Optional[str] = None    # Tóm tắt kết quả
    duration_time: Optional[int] = None     

class TutorChatbotMessage(Document):
    conversation_id: Annotated[PydanticObjectId, Indexed()]
    user_id: Annotated[PydanticObjectId, Indexed()]
    generation: int = 0             # Số lần regenerate 
    sequence: int   
    role: MessageRole
    message_type: MessageType = MessageType.TEXT
    status: MessageStatus = MessageStatus.COMPLETED
    content: str 
    parent_message_id: Optional[str] = None  # ID tin nhắn cha (nếu regenerate)
    client_message_id: Optional[str] = None  # ID từ client
    
    # Embedded documents
    citations: List[Citation] = Field(default_factory=list)  # Trích dẫn nguồn
    tool_executions: List[ToolExecution] = Field(default_factory=list)  # Tool calls
    
    # AI metadata
    provider: Optional[str] = None 
    model: Optional[str] = None  
    finish_reason: Optional[str] = None     # "stop", "length", "tool_calls"
    usage: Optional[TokenUsage] = None
    error_code: Optional[str] = None
    error_message: Optional[str] = None
    
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    completed_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    class Settings:
        name = "tutor_chatbot_messages"
        indexes = [
            [("conversation_id", 1), ("generation", 1), ("sequence", 1)],
            [("conversation_id", 1), ("client_message_id", 1)],
        ]

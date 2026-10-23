import asyncio
from core.context import UnifiedContext
from core.stream_bus import StreamBus
from models import MessageStatus
from pipelines.tutor.chat import TutorChatPipeline
from pipelines.result import PipelineResult
from services.llm.client import LLMClient
from services.tutor.chat import chat_message_service as messages

class TutorChatCapability:
    name = "tutor_chat"

    def __init__(self, llm: LLMClient):
        self._llm = llm

    async def execute(self, context: UnifiedContext, stream: StreamBus) -> PipelineResult:
        assistant_id = context.metadata["assistant_message_id"]
        try:
            assistant = await messages.set_status(
                assistant_id, MessageStatus.PROCESSING, execution_id=stream.execution_id,
            )
            if assistant is None:
                raise RuntimeError("Assistant response is no longer pending")
            
            user = await messages.get_by_id(
                context.session_id, context.metadata["user_message_id"], context.user_id,
            )
            context.conversation_history = await messages.recent_history(
                context.session_id, context.user_id, user.sequence,
            )
            context.user_message = user.content
            pipeline = TutorChatPipeline(self._llm)
            result = await pipeline.run(context, stream)
            response = result.private_output.pop("llm_response")
            document = await messages.complete_response(assistant_id, response)
            result.public_output["assistant_message_id"] = str(document.id)
            return result
        
        except asyncio.CancelledError:
            await messages.set_status(assistant_id, MessageStatus.CANCELLED)
            raise

        except Exception:
            await messages.set_status(
                assistant_id, 
                MessageStatus.FAILED,
                error_code="GENERATION_FAILED",
                error_message="Could not generate response"
            )
            raise

from capabilities.clinical import ClinicalAssessmentCapability
from capabilities.clinical.mini_cex import MiniCEXCapability
from capabilities.clinical.cbd import CBDCapability
from capabilities.tutor.chat import TutorChatCapability
from models import AssessmentType
from runtime.execution_manager import ExecutionManager
from runtime.orchestrator import ExecutionOrchestrator
from services.llm.dependencies import get_llm_client

_manager = ExecutionManager()
_orchestrator: ExecutionOrchestrator | None = None

def _get_database():
    from core.database import database

    return database

def get_execution_manager() -> ExecutionManager:
    return _manager

def get_execution_orchestrator() -> ExecutionOrchestrator:
    global _orchestrator
    if _orchestrator is None:
        llm_advisor = get_llm_client("advisor_chat")
        llm_minicex = get_llm_client("minicex_patient")
        llm_cbd = get_llm_client("cbd_exam")

        capabilities = [
            ClinicalAssessmentCapability(
                handlers={
                    AssessmentType.MINI_CEX: MiniCEXCapability(llm_minicex),
                    AssessmentType.CBD: CBDCapability(llm_cbd),
                }
            ),
            TutorChatCapability(llm_advisor),
        ]
        _orchestrator = ExecutionOrchestrator(
            execution_manager=_manager,
            capabilities={capability.name: capability for capability in capabilities},
        )
    return _orchestrator

def reset_execution_orchestrator() -> None:
    """Reset orchestrator instance khi Admin đổi cấu hình LLM trên web."""
    global _orchestrator
    _orchestrator = None

async def shutdown_execution_runtime() -> None:
    await _manager.shutdown()

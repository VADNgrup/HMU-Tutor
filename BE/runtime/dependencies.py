from capabilities.clinical import ClinicalAssessmentCapability
from runtime.execution_manager import ExecutionManager
from runtime.orchestrator import ExecutionOrchestrator
from services.llm.dependencies import get_llm_client
from capabilities.tutor.capability import TutorChatCapability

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
        llm = get_llm_client()
        capabilities = [
            ClinicalAssessmentCapability(llm),
            TutorChatCapability(llm, db_getter=_get_database),
        ]
        _orchestrator = ExecutionOrchestrator(
            execution_manager=_manager,
            capabilities={capability.name: capability for capability in capabilities},
        )
    return _orchestrator

async def shutdown_execution_runtime() -> None:
    await _manager.shutdown()

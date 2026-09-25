from capabilities.clinical import ClinicalAssessmentCapability
from runtime.execution_manager import ExecutionManager
from runtime.orchestrator import ExecutionOrchestrator
from services.llm.dependencies import get_llm_client

_manager = ExecutionManager()
_orchestrator: ExecutionOrchestrator | None = None

def get_execution_manager() -> ExecutionManager:
    return _manager

def get_execution_orchestrator() -> ExecutionOrchestrator:
    global _orchestrator
    if _orchestrator is None:
        capability = ClinicalAssessmentCapability(get_llm_client())
        _orchestrator = ExecutionOrchestrator(
            execution_manager=_manager,
            capabilities={capability.name: capability},
        )
    return _orchestrator

async def shutdown_execution_runtime() -> None:
    await _manager.shutdown()

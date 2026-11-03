from fastapi import APIRouter, Depends, HTTPException

from core.context import UnifiedContext
from core.dependencies import get_current_user
from models.user import User
from runtime.dependencies import get_execution_orchestrator
from runtime.dependencies import get_execution_manager
from runtime.orchestrator import ExecutionOrchestrator
from schemas.clinical.assessment_result import (
    CAResultStatusResponse,
    LearnerReflectionRequest,
    LearnerSelfAssessmentRequest,
    TeacherReviewRequest,
)
from schemas.clinical.assessment_session import CASessionDetailResponse
from schemas.clinical.mini_cex import (
    MiniCEXDraftRequest,
    MiniCEXDraftResponse,
    ActionPlanDecisionRequest,
    CasePresentationRequest,
    FinishEncounterRequest,
    GenerateFeedbackRequest,
    InvestigationRequest,
    PatientMessageRequest,
    PhysicalExamRequest,
    StartEncounterRequest,
)
from schemas.runtime.runtime import ExecutionResponse
from services.clinical import assessment_result_service, assessment_session_service, assessment_timing_service
from services.clinical.errors import AssessmentPermissionError, ClinicalAssessmentError
from services.clinical.mini_cex_policy import MiniCEXAction
from services.clinical.mini_cex_workflow_service import MiniCEXWorkflowService
from .common import actor_type, clinical_http_error

router = APIRouter(
    prefix="/api/v1/clinical-assessment-sessions/{session_id}/mini-cex",
    tags=["Mini-CEX"],
)
workflow = MiniCEXWorkflowService()

async def _start_execution(session_id, action, request, user, orchestrator, content=None):
    reservation = None
    idempotency_key = f"{user.id}:{session_id}:{action.value}:{request.client_request_id}"
    try:
        existing = await get_execution_manager().get_by_idempotency_key(idempotency_key)
        if existing is not None:
            return ExecutionResponse.model_validate(existing)
        session = await assessment_session_service.get_session(session_id)
        reservation = await workflow.reserve(
            session_id=session_id,
            action=action,
            actor_id=str(user.id),
            actor_type=actor_type(user, session),
            expected_version=request.expected_version,
            content=content,
        )
        context = UnifiedContext(
            session_id=session_id,
            user_id=str(user.id),
            user_message=content or "",
            active_capability="clinical_assessment",
            action=action.value,
            metadata={
                "reserved_version": reservation.reserved_version,
                "request_interaction_id": reservation.learner_interaction_id,
            },
        )
        execution = await orchestrator.start(
            context=context,
            idempotency_key=idempotency_key,
        )
        return ExecutionResponse.model_validate(execution)
    except ClinicalAssessmentError as error:
        if reservation is not None:
            await workflow.fail(reservation)
        raise clinical_http_error(error) from error
    except BaseException:
        if reservation is not None:
            await workflow.fail(reservation)
        raise

@router.post("/start", response_model=ExecutionResponse, status_code=202)
async def start(session_id: str, request: StartEncounterRequest, user: User = Depends(get_current_user), orchestrator: ExecutionOrchestrator = Depends(get_execution_orchestrator)):
    return await _start_execution(session_id, MiniCEXAction.START_ENCOUNTER, request, user, orchestrator)

@router.post("/patient-message", response_model=ExecutionResponse, status_code=202)
async def patient_message(session_id: str, request: PatientMessageRequest, user: User = Depends(get_current_user), orchestrator: ExecutionOrchestrator = Depends(get_execution_orchestrator)):
    return await _start_execution(session_id, MiniCEXAction.PATIENT_MESSAGE, request, user, orchestrator, request.content)

@router.post("/physical-exam", response_model=ExecutionResponse, status_code=202)
async def physical_exam(session_id: str, request: PhysicalExamRequest, user: User = Depends(get_current_user), orchestrator: ExecutionOrchestrator = Depends(get_execution_orchestrator)):
    return await _start_execution(session_id, MiniCEXAction.PHYSICAL_EXAM, request, user, orchestrator, request.examination)

@router.post("/investigation", response_model=ExecutionResponse, status_code=202)
async def investigation(session_id: str, request: InvestigationRequest, user: User = Depends(get_current_user), orchestrator: ExecutionOrchestrator = Depends(get_execution_orchestrator)):
    return await _start_execution(session_id, MiniCEXAction.REQUEST_INVESTIGATION, request, user, orchestrator, request.investigation_name)

@router.post("/case-presentation", response_model=ExecutionResponse, status_code=202)
async def case_presentation(session_id: str, request: CasePresentationRequest, user: User = Depends(get_current_user), orchestrator: ExecutionOrchestrator = Depends(get_execution_orchestrator)):
    return await _start_execution(session_id, MiniCEXAction.SUBMIT_CASE_PRESENTATION, request, user, orchestrator, request.content)

@router.post("/generate-feedback", response_model=ExecutionResponse, status_code=202)
async def generate_feedback(session_id: str, request: GenerateFeedbackRequest, user: User = Depends(get_current_user), orchestrator: ExecutionOrchestrator = Depends(get_execution_orchestrator)):
    return await _start_execution(session_id, MiniCEXAction.GENERATE_FEEDBACK, request, user, orchestrator)

async def _reserve_sync(session_id, action, user, expected_version):
    session = await assessment_session_service.get_session(session_id)
    return await workflow.reserve(
        session_id=session_id,
        action=action,
        actor_id=str(user.id),
        actor_type=actor_type(user, session),
        expected_version=expected_version,
    )

@router.post("/finish-encounter", response_model=CASessionDetailResponse)
async def finish_encounter(session_id: str, request: FinishEncounterRequest, user: User = Depends(get_current_user)):
    try:
        reservation = await _reserve_sync(session_id, MiniCEXAction.FINISH_ENCOUNTER, user, request.expected_version)
        return await workflow.complete(reservation)
    except ClinicalAssessmentError as error:
        raise clinical_http_error(error) from error

@router.post("/self-assessment", response_model=CAResultStatusResponse)
async def self_assessment(session_id: str, request: LearnerSelfAssessmentRequest, user: User = Depends(get_current_user)):
    reservation = None
    try:
        reservation = await _reserve_sync(session_id, MiniCEXAction.SUBMIT_SELF_ASSESSMENT, user, request.session_expected_version)
        result = await assessment_result_service.get_result_by_session_id(session_id)
        result = await assessment_result_service.save_self_assessment(result_id=result.id, request=request)
        await workflow.complete(reservation)
        return result
    except ClinicalAssessmentError as error:
        if reservation:
            await workflow.fail(reservation)
        raise clinical_http_error(error) from error

@router.post("/action-plan", response_model=CASessionDetailResponse)
async def action_plan(session_id: str, request: ActionPlanDecisionRequest, user: User = Depends(get_current_user)):
    reservation = None
    try:
        reservation = await _reserve_sync(session_id, MiniCEXAction.ACCEPT_ACTION_PLAN, user, request.expected_version)
        if not request.accepted:
            result = await assessment_result_service.get_result_by_session_id(session_id)
            await assessment_result_service.replace_action_plan(
                result_id=result.id,
                expected_version=request.result_expected_version,
                action_plan=request.revised_action_plan,
            )
        return await workflow.complete(reservation)
    except ClinicalAssessmentError as error:
        if reservation:
            await workflow.fail(reservation)
        raise clinical_http_error(error) from error

@router.post("/reflection", response_model=CAResultStatusResponse)
async def reflection(session_id: str, request: LearnerReflectionRequest, user: User = Depends(get_current_user)):
    reservation = None
    try:
        reservation = await _reserve_sync(session_id, MiniCEXAction.SUBMIT_REFLECTION, user, request.session_expected_version)
        result = await assessment_result_service.get_result_by_session_id(session_id)
        result = await assessment_result_service.save_reflection(result_id=result.id, request=request)
        await workflow.complete(reservation)
        return result
    except ClinicalAssessmentError as error:
        if reservation:
            await workflow.fail(reservation)
        raise clinical_http_error(error) from error

@router.post("/teacher-review", response_model=CAResultStatusResponse)
async def teacher_review(session_id: str, request: TeacherReviewRequest, user: User = Depends(get_current_user)):
    reservation = None
    try:
        reservation = await _reserve_sync(session_id, MiniCEXAction.SUBMIT_TEACHER_REVIEW, user, request.session_expected_version)
        result = await assessment_result_service.get_result_by_session_id(session_id)
        result = await assessment_result_service.finalize_teacher_review(
            result_id=result.id,
            reviewer_id=user.id,
            comment=request.comment,
            criterion_topic_codes=request.criterion_topic_codes,
            expected_version=request.expected_version,
        )
        await workflow.complete(reservation)
        return result
    except ClinicalAssessmentError as error:
        if reservation:
            await workflow.fail(reservation)
        raise clinical_http_error(error) from error

@router.put("/draft", response_model=MiniCEXDraftResponse)
async def save_draft(session_id: str, request: MiniCEXDraftRequest, user: User = Depends(get_current_user)):
    try:
        session = await assessment_session_service.get_session(session_id)
        if str(session.learner_id) != str(user.id):
            raise AssessmentPermissionError("Learner does not own this session")
        return await assessment_timing_service.save_draft(session, request)
    except ClinicalAssessmentError as error:
        raise clinical_http_error(error) from error

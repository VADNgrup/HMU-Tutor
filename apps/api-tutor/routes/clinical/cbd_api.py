import json
from fastapi import APIRouter, Depends

from core.context import UnifiedContext
from core.dependencies import get_current_user
from models.user import User
from models.clinical.enums import AssessmentType, SessionStatus
from runtime.dependencies import get_execution_orchestrator
from runtime.dependencies import get_execution_manager
from runtime.orchestrator import ExecutionOrchestrator
from schemas.clinical.assessment_result import (
    CAResultStatusResponse,
    LearnerSelfAssessmentRequest,
)
from schemas.clinical.assessment_session import CASessionDetailResponse
from schemas.clinical.cbd import CBDCommandRequest, CBDAnswerRequest, CBDCaseStateResponse, CBDDraftRequest, CBDDraftResponse
from schemas.clinical.mini_cex import ActionPlanDecisionRequest, MiniCEXLearnerFeedbackRequest
from services.clinical import cbd_service
from schemas.runtime.runtime import ExecutionResponse
from services.clinical import assessment_result_service, assessment_session_service, assessment_timing_service
from services.clinical.errors import AssessmentPermissionError, AssessmentValidationError, ClinicalAssessmentError
from services.clinical.cbd_policy import CBDAction
from services.clinical.cbd_workflow_service import CBDWorkflowService
from .common import actor_type, clinical_http_error

router = APIRouter(
    prefix="/api/v1/clinical-assessment-sessions/{session_id}/cbd",
    tags=["CBD"],
)
workflow = CBDWorkflowService()


@router.put("/draft", response_model=CBDDraftResponse)
async def save_draft(session_id: str, request: CBDDraftRequest, user: User = Depends(get_current_user)):
    try:
        session = await workflow._get_session(session_id)
        await workflow._check_actor_access(session=session, actor_id=str(user.id), actor_type="LEARNER")
        config = await cbd_service.load_config(session)
        if request.key == "case_discussion":
            questions = [q for c in config.criterias for q in c.questions or []]
            if (session.current_question_index >= len(questions)
                    or request.values["question_code"] != questions[session.current_question_index].code):
                raise AssessmentValidationError("Draft does not match the current CBD question")
        return await assessment_timing_service.save_draft(
            session, request,
            expected_question_index=session.current_question_index if request.key == "case_discussion" else None,
        )
    except ClinicalAssessmentError as error:
        raise clinical_http_error(error) from error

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
async def start(session_id: str, request: CBDCommandRequest, user: User = Depends(get_current_user), orchestrator: ExecutionOrchestrator = Depends(get_execution_orchestrator)):
    return await _start_execution(session_id, CBDAction.START_DISCUSSION, request, user, orchestrator)


@router.get("/case", response_model=CBDCaseStateResponse)
async def get_case(session_id: str, user: User = Depends(get_current_user)):
    try:
        return await cbd_service.get_case(session_id=session_id, learner_id=str(user.id))
    except ClinicalAssessmentError as error:
        raise clinical_http_error(error) from error


@router.post("/answer", response_model=ExecutionResponse, status_code=202)
async def answer(session_id: str, request: CBDAnswerRequest, user: User = Depends(get_current_user), orchestrator: ExecutionOrchestrator = Depends(get_execution_orchestrator)):
    content = json.dumps({"question_code": request.question_code, "content": request.content}, ensure_ascii=False)
    return await _start_execution(session_id, CBDAction.SUBMIT_REASONING_ANSWER, request, user, orchestrator, content)


@router.post("/generate-feedback", response_model=ExecutionResponse, status_code=202)
async def generate_feedback(session_id: str, request: CBDCommandRequest, user: User = Depends(get_current_user), orchestrator: ExecutionOrchestrator = Depends(get_execution_orchestrator)):
    return await _start_execution(session_id, CBDAction.GENERATE_FEEDBACK, request, user, orchestrator)


async def _reserve_sync(session_id, action, user, expected_version):
    session = await assessment_session_service.get_session(session_id)
    return await workflow.reserve(
        session_id=session_id,
        action=action,
        actor_id=str(user.id),
        actor_type=actor_type(user, session),
        expected_version=expected_version,
    )

@router.post("/self-assessment", response_model=CAResultStatusResponse)
async def self_assessment(session_id: str, request: LearnerSelfAssessmentRequest, user: User = Depends(get_current_user)):
    reservation = None
    try:
        reservation = await _reserve_sync(session_id, CBDAction.SUBMIT_SELF_ASSESSMENT, user, request.session_expected_version)
        result = await assessment_result_service.get_result_by_session_id(session_id)
        saved = result.learner_self_assessment
        if saved is None or (saved.performed_well, saved.needs_improvement) != (request.performed_well, request.needs_improvement):
            result = await assessment_result_service.save_self_assessment(result_id=result.id, request=request)
        await workflow.complete(reservation)
        return result
    except ClinicalAssessmentError as error:
        if reservation:
            await workflow.fail(reservation)
        raise clinical_http_error(error) from error
    except BaseException:
        if reservation:
            await workflow.fail(reservation)
        raise

@router.post("/action-plan", response_model=CASessionDetailResponse)
async def action_plan(session_id: str, request: ActionPlanDecisionRequest, user: User = Depends(get_current_user)):
    reservation = None
    try:
        reservation = await _reserve_sync(session_id, CBDAction.ACCEPT_ACTION_PLAN, user, request.expected_version)
        if not request.accepted:
            result = await assessment_result_service.get_result_by_session_id(session_id)
            await assessment_result_service.replace_action_plan(
                result_id=result.id,
                expected_version=request.result_expected_version,
                action_plan=request.revised_action_plan,
            )
        result = await assessment_result_service.get_result_by_session_id(session_id)
        await assessment_result_service.finalize_action_plan(result)
        return await workflow.complete(reservation)
    except ClinicalAssessmentError as error:
        if reservation:
            await workflow.fail(reservation)
        raise clinical_http_error(error) from error
    except BaseException:
        if reservation:
            await workflow.fail(reservation)
        raise

@router.post("/learnerfeedback", response_model=CAResultStatusResponse)
async def learnerfeedback(session_id: str, request: MiniCEXLearnerFeedbackRequest, user: User = Depends(get_current_user)):
    try:
        session = await assessment_session_service.get_session(session_id)
        if str(session.learner_id) != str(user.id):
            raise AssessmentPermissionError("Learner does not own this session")
        if session.assessment_type != AssessmentType.CBD or session.status != SessionStatus.COMPLETED:
            raise AssessmentValidationError("CBD must be completed before commenting")
        result = await assessment_result_service.get_result_by_session_id(session_id)
        return await assessment_result_service.save_learnerfeedback(result, request)
    except ClinicalAssessmentError as error:
        raise clinical_http_error(error) from error

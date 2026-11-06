from fastapi import APIRouter, Depends
from core.dependencies import get_current_user
from models.user import User
from schemas.clinical.assessment_session import CASessionDetailResponse
from schemas.clinical.cbd import (
    CBDCasePresentationRequest, CBDDraftRequest, CBDDraftResponse, CBDStartRequest, CBDStartResponse,
)
from services.clinical import assessment_session_service, assessment_timing_service, cbd_service
from services.clinical.cbd_policy import CBDAction
from services.clinical.cbd_workflow_service import CBDWorkflowService
from services.clinical.errors import ClinicalAssessmentError
from .common import actor_type, clinical_http_error

router = APIRouter(prefix="/api/v1/clinical-assessment-sessions/{session_id}/cbd", tags=["CBD"])
workflow = CBDWorkflowService()

async def _run_sync(session_id, action, request, user):
    reservation = None
    try:
        session = await assessment_session_service.get_session(session_id)
        reservation = await workflow.reserve(
            session_id=session_id, action=action, actor_id=str(user.id),
            actor_type=actor_type(user, session), expected_version=request.expected_version,
            expected_draft_revision=getattr(request, "expected_draft_revision", None),
            presentation_values=(request.presentation.model_dump()
                                 if action == CBDAction.SUBMIT_CASE_PRESENTATION else None),
        )
        case = await cbd_service.build_case(reservation.session) if action == CBDAction.START_CBD else None
        session = await workflow.complete(reservation)
        return CBDStartResponse(session=session, case=case) if case is not None else session
    except BaseException as error:
        if reservation is not None:
            await workflow.fail(reservation)
        if isinstance(error, ClinicalAssessmentError):
            raise clinical_http_error(error) from error
        raise

@router.post("/start", response_model=CBDStartResponse)
async def start(session_id: str, request: CBDStartRequest, user: User = Depends(get_current_user)):
    return await _run_sync(session_id, CBDAction.START_CBD, request, user)


@router.get("/case", response_model=CBDStartResponse)
async def get_case(session_id: str, user: User = Depends(get_current_user)):
    try:
        return await cbd_service.get_case(session_id=session_id, learner_id=str(user.id))
    except ClinicalAssessmentError as error:
        raise clinical_http_error(error) from error


@router.put("/draft", response_model=CBDDraftResponse)
async def save_draft(session_id: str, request: CBDDraftRequest, user: User = Depends(get_current_user)):
    try:
        session = await assessment_session_service.get_session(session_id)
        await workflow.get_allowed_actions(
            session_id=session_id, actor_id=str(user.id), actor_type="LEARNER",
        )
        return await assessment_timing_service.save_draft(session, request)
    except ClinicalAssessmentError as error:
        raise clinical_http_error(error) from error


@router.post("/case-presentation", response_model=CASessionDetailResponse)
async def case_presentation(session_id: str, request: CBDCasePresentationRequest, user: User = Depends(get_current_user)):
    return await _run_sync(session_id, CBDAction.SUBMIT_CASE_PRESENTATION, request, user)

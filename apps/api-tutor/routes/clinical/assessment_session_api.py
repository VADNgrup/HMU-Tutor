from fastapi import APIRouter, Depends
from core.dependencies import get_current_user
from models.user import User, UserRole
from schemas.clinical.assessment_interaction import CAInteractionPublicListResponse
from schemas.clinical.assessment_session import (
    CASessionAllowedActionsResponse,
    CASessionCreateRequest,
    CASessionDetailResponse,
)
from schemas.clinical.assessment_result import CAResultLearnerResponse, CAResultTeacherResponse
from services.clinical import assessment_interaction_service, assessment_session_service, assessment_result_service
from services.clinical.errors import ClinicalAssessmentError
from services.clinical.assessment_workflow_service import get_workflow
from .common import actor_type, clinical_http_error

router = APIRouter(prefix="/api/v1/clinical-assessment-sessions", tags=["Clinical Assessment"])


@router.post("", response_model=CASessionDetailResponse, status_code=201)
async def create_session(request: CASessionCreateRequest, current_user: User = Depends(get_current_user)):
    try:
        return await assessment_session_service.create_session(
            request=request, created_by=str(current_user.id)
        )
    except ClinicalAssessmentError as error:
        raise clinical_http_error(error) from error


@router.get("/{session_id}", response_model=CASessionDetailResponse)
async def get_session(session_id: str, current_user: User = Depends(get_current_user)):
    try:
        session = await assessment_session_service.get_session(session_id)
        await get_workflow(session.assessment_type).get_allowed_actions(
            session_id=session_id,
            actor_id=str(current_user.id),
            actor_type=actor_type(current_user, session),
        )
        return session
    except ClinicalAssessmentError as error:
        raise clinical_http_error(error) from error


@router.get("/{session_id}/allowed-actions", response_model=CASessionAllowedActionsResponse)
async def allowed_actions(session_id: str, current_user: User = Depends(get_current_user)):
    try:
        session = await assessment_session_service.get_session(session_id)
        actions = await get_workflow(session.assessment_type).get_allowed_actions(
            session_id=session_id,
            actor_id=str(current_user.id),
            actor_type=actor_type(current_user, session),
        )
        return CASessionAllowedActionsResponse(
            session_id=session.id,
            phase=session.phase,
            step=session.step,
            allowed_actions=[item.value for item in actions],
        )
    except ClinicalAssessmentError as error:
        raise clinical_http_error(error) from error


@router.get("/{session_id}/interactions", response_model=CAInteractionPublicListResponse)
async def list_interactions(
    session_id: str,
    offset: int = 0,
    limit: int = 100,
    current_user: User = Depends(get_current_user),
):
    try:
        session = await assessment_session_service.get_session(session_id)
        await get_workflow(session.assessment_type).get_allowed_actions(
            session_id=session_id,
            actor_id=str(current_user.id),
            actor_type=actor_type(current_user, session),
        )
        items = await assessment_interaction_service.list_interactions(
            session_id=session_id, offset=offset, limit=limit
        )
        total = await assessment_interaction_service.count_interactions(session_id=session_id)
        return CAInteractionPublicListResponse(
            items=items,
            total=total,
            offset=offset,
            limit=limit,
            last_sequence_number=items[-1].sequence_number if items else None,
        )
    except ClinicalAssessmentError as error:
        raise clinical_http_error(error) from error


@router.get("/{session_id}/result", response_model=CAResultTeacherResponse | CAResultLearnerResponse)
async def get_result(session_id: str, current_user: User = Depends(get_current_user)):
    try:
        session = await assessment_session_service.get_session(session_id)
        await get_workflow(session.assessment_type).get_allowed_actions(
            session_id=session_id,
            actor_id=str(current_user.id),
            actor_type=actor_type(current_user, session),
        )
        session = await assessment_session_service.get_session(session_id)
        result = await assessment_result_service.get_result_by_session_id(session_id)
        if current_user.role in {UserRole.TEACHER, UserRole.SYSTEM_ADMIN}:
            return CAResultTeacherResponse.model_validate(result)
        response = CAResultLearnerResponse.model_validate(result)
        if session.phase.value in {"SELF_ASSESSMENT", "FEEDBACK"}:
            response.criterion_scores = []
            response.final_score = None
        return response
    except ClinicalAssessmentError as error:
        raise clinical_http_error(error) from error

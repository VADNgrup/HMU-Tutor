from fastapi import HTTPException, status
from models.user import User, UserRole
from services.clinical.errors import (
    AssessmentNotFoundError,
    MedicalRecordNotFoundError,
    AssessmentRubricNotFoundError,
    AssessmentPermissionError,
    AssessmentResultNotFoundError,
    AssessmentValidationError,
    AssessmentVersionConflictError,
    ClinicalAssessmentError,
    InvalidAssessmentStateError,
)

def actor_type(user: User, session=None) -> str:
    if session is not None and str(session.learner_id) == str(user.id):
        return "LEARNER"
    if user.role in {UserRole.RESIDENT, UserRole.STUDENT}:
        return "LEARNER"
    if user.role in {UserRole.TEACHER, UserRole.SYSTEM_ADMIN}:
        return "TEACHER"
    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Unsupported role")

def clinical_http_error(error: ClinicalAssessmentError) -> HTTPException:
    if isinstance(error, (AssessmentNotFoundError, AssessmentResultNotFoundError, MedicalRecordNotFoundError, AssessmentRubricNotFoundError)):
        code = status.HTTP_404_NOT_FOUND
    elif isinstance(error, AssessmentPermissionError):
        code = status.HTTP_403_FORBIDDEN
    elif isinstance(error, (AssessmentVersionConflictError, InvalidAssessmentStateError)):
        code = status.HTTP_409_CONFLICT
    elif isinstance(error, AssessmentValidationError):
        code = status.HTTP_422_UNPROCESSABLE_ENTITY
    else:
        code = status.HTTP_400_BAD_REQUEST
    return HTTPException(status_code=code, detail=str(error))

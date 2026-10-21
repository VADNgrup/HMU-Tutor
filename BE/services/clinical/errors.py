class ClinicalAssessmentError(Exception):
    """Base exception của clinical assessment."""

class AssessmentNotFoundError(ClinicalAssessmentError):
    pass

class MedicalRecordNotFoundError(ClinicalAssessmentError):
    pass

class AssessmentRubricNotFoundError(ClinicalAssessmentError):
    pass

class AssessmentResultNotFoundError(ClinicalAssessmentError):
    pass

class InvalidAssessmentStateError(ClinicalAssessmentError):
    pass

class AssessmentVersionConflictError(ClinicalAssessmentError):
    pass

class AssessmentPermissionError(ClinicalAssessmentError):
    pass

class AssessmentValidationError(ClinicalAssessmentError):
    pass
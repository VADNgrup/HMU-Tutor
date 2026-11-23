from models.clinical.assessment_session import ClinicalAssessmentSession
from models.clinical.assessment_interaction import ClinicalAssessmentInteraction
from models.clinical.case_cbd_config import CBDQuestion
from models.clinical.medical_record import ClinicalMedicalRecord
from models.clinical.enums import AssessmentPhase, SessionStatus
from schemas.clinical.cbd import CBDCaseResponse, CBDQuestionResponse, CBDCaseStateResponse
from services.clinical.case_cbd_config_service import load_pinned
from services.clinical.errors import AssessmentValidationError, AssessmentVersionConflictError, MedicalRecordNotFoundError

async def load_config(session):
    if session.case_cbd_config_ref is None:
        raise AssessmentValidationError("Legacy CBD session: create a new session with case_cbd_config_id")
    config = await load_pinned(session.case_cbd_config_ref)
    if (config.medical_record_id != session.medical_record_id
            or config.medical_record_version != session.medical_record_version):
        raise AssessmentVersionConflictError("Pinned CBD config does not match session sources")
    return config

def question_response(config, index):
    questions = config.questions
    question = questions[index]
    return CBDQuestionResponse(code=question.code, prompt=question.prompt, difficulty_level=question.difficulty_level, index=index, total=len(questions))


async def generated_question_response(session, code):
    interaction = await ClinicalAssessmentInteraction.find_one({
        "session_id": session.id, "metadata.question_code": code, "source_type": "AI_ASSESSOR",
    })
    if interaction is None:
        raise AssessmentValidationError("Current generated CBD question is unavailable")
    count = await ClinicalAssessmentInteraction.find({
        "session_id": session.id, "source_type": "AI_ASSESSOR",
        "metadata.generated_question": {"$exists": True},
        "sequence_number": {"$lte": interaction.sequence_number},
    }).count()
    return CBDQuestionResponse(code=code, prompt=interaction.content,
        difficulty_level=interaction.metadata["generated_question"]["difficulty_level"],
        index=count - 1, total=None)


async def current_question(session, config):
    if session.current_question_index >= len(config.questions):
        raise AssessmentValidationError("CBD discussion has no current question")
    if config.mode == "basic":
        return config.questions[session.current_question_index]
    interaction = await ClinicalAssessmentInteraction.find_one({
        "session_id": session.id, "metadata.question_code": session.current_question_code,
        "source_type": "AI_ASSESSOR",
    })
    if interaction is None:
        raise AssessmentValidationError("Current generated CBD question is unavailable")
    return CBDQuestion.model_validate(interaction.metadata["generated_question"])

async def build_case(session: ClinicalAssessmentSession) -> CBDCaseResponse:
    record = await ClinicalMedicalRecord.get(session.medical_record_id)
    if record is None:
        raise MedicalRecordNotFoundError("Medical record not found")
    if record.version != session.medical_record_version:
        raise AssessmentVersionConflictError("Pinned medical record version does not match")
    examination = record.clinical_examination.model_dump()

    for investigation in examination["objective_finding"]["investigations"]:
        investigation.pop("interpretation", None)
    return CBDCaseResponse(patient_info=record.patient_info, hpi=record.hpi, clinical_examination=examination)


async def get_case(*, session_id: str, learner_id: str):
    from services.clinical.cbd_workflow_service import CBDWorkflowService
    workflow = CBDWorkflowService()
    session = await workflow._get_session(session_id)
    await workflow._check_actor_access(session=session, actor_id=learner_id, actor_type="LEARNER")
    if session.status == SessionStatus.DRAFT:
        raise AssessmentValidationError("Start CBD before opening the case")
    config = await load_config(session)
    question = None
    if (session.phase == AssessmentPhase.CASE_DISCUSSION
            and session.current_question_index < len(config.questions)
            and (config.mode == "basic" or session.current_question_code)):
        question = (question_response(config, session.current_question_index) if config.mode == "basic"
                    else await generated_question_response(session, session.current_question_code))
    return CBDCaseStateResponse(session=session, case=await build_case(session), question=question)

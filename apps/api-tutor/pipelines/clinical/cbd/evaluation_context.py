from models.clinical.enums import AssessmentType, InteractionActor, InteractionType, AssessmentPhase
from pipelines.clinical.evaluation.contracts import EvaluationInput, EvaluationEvidence, CriterionInput
from schemas.theory_test.sa_grading import SAGradingResponse

POLICY_VERSION = "cbd-v1-sa"

def build_evaluation_input(*, session, config, rubric, interactions, discussion_timed_out=False):
    if session.assessment_type != AssessmentType.CBD or rubric.assessment_type != AssessmentType.CBD:
        raise ValueError("CBD evaluation requires CBD sources")
    if (session.case_cbd_config_ref is None or config.id != session.case_cbd_config_ref.config_id
            or config.version != session.case_cbd_config_ref.version
            or rubric.id != session.rubric_id or rubric.version != session.rubric_version
            or config.rubric_id != rubric.id or config.rubric_version != rubric.version
            or config.medical_record_id != session.medical_record_id
            or config.medical_record_version != session.medical_record_version):
        raise ValueError("Pinned CBD sources do not match")
    
    ref = session.case_cbd_config_ref.model_dump(mode="json")
    evidence, answers = [], {}
    sequences = set()

    questions = {question.code: question for question in config.questions}
    for item in sorted(interactions, key=lambda item: item.sequence_number):
        if item.session_id != session.id or item.sequence_number in sequences:
            raise ValueError("Invalid CBD interaction session or sequence")
        sequences.add(item.sequence_number)
        if item.source_type != InteractionActor.LEARNER or item.interaction_type != InteractionType.REASONING_ANSWER:
            continue
        code = item.metadata.get("question_code")
        if (code not in questions or code in answers or item.phase != AssessmentPhase.CASE_DISCUSSION
                or item.metadata.get("case_cbd_config_ref") != ref):
            raise ValueError("Invalid CBD answer identity")
        question = questions[code]
        grade = SAGradingResponse.model_validate(item.metadata.get("sa_grade"))
        if len(grade.answer_points) != len(question.answer_points):
            raise ValueError("CBD grade does not match answer points")
        evidence_id = f"e{item.sequence_number}"
        evidence.append(EvaluationEvidence(
            evidence_id=evidence_id, source_id=str(item.id), source_type=item.source_type.value,
            content=item.content, citable=True,
            metadata={"session_id": str(session.id), "sequence_number": item.sequence_number,
                      "phase": item.phase.value, "interaction_type": item.interaction_type.value,
                      "question_code": code},
        ))
        answers[code] = {"question": question.model_dump(mode="json"), "answer_evidence_id": evidence_id,
                         "sa_grade": grade.model_dump(mode="json"),
                         "grading_policy": item.metadata.get("grading_policy")}
    if set(answers) != set(questions) and not discussion_timed_out:
        raise ValueError("CBD evaluation requires a graded answer for every configured question")
    for code, question in questions.items():
        if code not in answers:
            answers[code] = {
                "question": question.model_dump(mode="json"), "answer_evidence_id": None,
                "status": "unanswered_at_timeout",
                "sa_grade": {"level": 1, "similarity": 0, "status": "empty",
                             "answer_points": [{"similarity": 0} for _ in question.answer_points]},
            }
    return EvaluationInput(
        session_id=str(session.id), 
        assessment_type=AssessmentType.CBD,
        rubric_id=str(rubric.id), 
        rubric_version=rubric.version,
        input_revision=f"{config.version}:{discussion_timed_out}:" + ":".join(item.source_id for item in evidence),
        policy_version=POLICY_VERSION, 
        criteria=rubric.criterias, 
        evidence=evidence,
        reference_data={"case_cbd_config_ref": ref, "answers": list(answers.values()), "discussion_timed_out": discussion_timed_out},
    )


async def prepare_criterion(snapshot, criterion):
    answers = [item for item in snapshot.reference_data["answers"]
               if criterion.is_global or item["question"]["criterion_code"] == criterion.criterion_code]
    ids = {item["answer_evidence_id"] for item in answers}
    return CriterionInput(
        criterion=criterion, 
        evidence=[item for item in snapshot.evidence if item.evidence_id in ids],
        reference_data={"answers": answers}, 
        assessable=criterion.assessable_in_text,
        limitation=None if criterion.assessable_in_text else "Criterion cannot be assessed through text",
    )

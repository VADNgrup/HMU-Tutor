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

    if config.mode == "advance":
        return build_advance_input(session, config, rubric, interactions, discussion_timed_out)

    ref = session.case_cbd_config_ref.model_dump(mode="json")
    evidence, answers = [], {}
    sequences = set()

    questions = {q.code: (c.criterion_code, q) for c in config.criterias for q in c.questions or []}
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
        criterion_code, question = questions[code]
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
        answers[code] = {"question": {**question.model_dump(mode="json"), "criterion_code": criterion_code}, "answer_evidence_id": evidence_id,
                         "sa_grade": grade.model_dump(mode="json"),
                         "grading_policy": item.metadata.get("grading_policy")}
    if set(answers) != set(questions) and not discussion_timed_out:
        raise ValueError("CBD evaluation requires a graded answer for every configured question")
    for code, (criterion_code, question) in questions.items():
        if code not in answers:
            answers[code] = {
                "question": {**question.model_dump(mode="json"), "criterion_code": criterion_code}, "answer_evidence_id": None,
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
        criteria=config.criterias,
        evidence=evidence,
        reference_data={"case_cbd_config_ref": ref, "answers": list(answers.values()), "discussion_timed_out": discussion_timed_out},
    )


async def prepare_criterion(snapshot, criterion):
    answers = [item for item in snapshot.reference_data["answers"]
               if criterion.is_global or criterion.criterion_code in item["question"].get("criterion_codes", [item["question"].get("criterion_code")])]
    ids = {item["answer_evidence_id"] for item in answers}
    return CriterionInput(
        criterion=criterion,
        evidence=[item for item in snapshot.evidence if item.evidence_id in ids],
        reference_data={"answers": answers, **{k: v for k, v in snapshot.reference_data.items() if k != "answers"}},
        assessable=criterion.assessable_in_text,
        limitation=None if criterion.assessable_in_text else "Criterion cannot be assessed through text",
    )


def build_advance_input(session, config, rubric, interactions, timed_out):
    from pipelines.clinical.cbd.advance import AdvanceAnalysis, next_target, blueprint
    ref = session.case_cbd_config_ref.model_dump(mode="json")
    questions, answers, evidence, sequences = {}, [], [], set()
    answered = set()
    for item in sorted(interactions, key=lambda x: x.sequence_number):
        if item.session_id != session.id or item.sequence_number in sequences:
            raise ValueError("Invalid CBD interaction identity")
        sequences.add(item.sequence_number)
        code = item.metadata.get("question_code")
        if item.source_type == InteractionActor.AI_ASSESSOR and code:
            if code in questions or item.metadata.get("case_cbd_config_ref") != ref:
                raise ValueError("Invalid CBD advance question")
            questions[code] = item
        if item.source_type != InteractionActor.LEARNER or item.interaction_type != InteractionType.REASONING_ANSWER:
            continue
        if code not in questions or code in answered or item.metadata.get("case_cbd_config_ref") != ref or item.phase != AssessmentPhase.CASE_DISCUSSION:
            raise ValueError("Invalid CBD advance answer")
        answered.add(code)
        question = questions[code]
        analysis = dict(item.metadata["advance_analysis"])
        analysis.pop("policy_version", None)
        AdvanceAnalysis.model_validate(analysis)
        criterion_codes = list(dict.fromkeys(question.metadata["target_criterion_codes"] +
                                             [c["criterion_code"] for c in analysis["criteria"]]))
        evidence_id = f"e{item.sequence_number}"
        evidence.append(EvaluationEvidence(evidence_id=evidence_id, source_id=str(item.id),
            source_type=item.source_type.value, content=item.content, citable=True,
            metadata={"session_id": str(session.id), "question_code": code,
                      "sequence_number": item.sequence_number}))
        answers.append({"question": {"code": code, "prompt": question.content,
            "criterion_codes": criterion_codes},
            "answer_evidence_id": evidence_id, "analysis": analysis})
    # Cumulative analysis may quote an earlier answer: include its original evidence too.
    for answer in answers:
        for criterion in answer["analysis"]["criteria"]:
            quotes = [quote for point in criterion["point_findings"] for quote in point["evidence_quotes"]]
            for related, original in zip(answers, evidence):
                codes = related["question"]["criterion_codes"]
                if criterion["criterion_code"] not in codes and any(quote in original.content for quote in quotes):
                    codes.append(criterion["criterion_code"])
    for answer in answers:
        answer["references"] = [q for q in blueprint(config)
                                if q["criterion_code"] in answer["question"]["criterion_codes"]]
    _, reason = next_target(config, interactions)
    if not timed_out and reason is None:
        raise ValueError("CBD advance stop policy has not been met")
    return EvaluationInput(
        session_id=str(session.id),
        assessment_type=AssessmentType.CBD,
        rubric_id=str(rubric.id),
        rubric_version=rubric.version,
        criteria=config.criterias,
        policy_version="cbd-advance-v1",
        input_revision=f"{config.version}:{timed_out}:" + ":".join(x.source_id for x in evidence),
        evidence=evidence,
        reference_data={"case_cbd_config_ref": ref, "answers": answers, "stop_reason": "TIMEOUT" if timed_out else reason, "discussion_timed_out": timed_out})

import json
from .prompts.vi.question_generation import QUESTION_GENERATION_PROMPT
from .prompts.vi.evidence_analysis import EVIDENCE_ANALYSIS_PROMPT
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field
from models.clinical.assessment_interaction import ClinicalAssessmentInteraction
from models.clinical.assessment_rubric import ClinicalAssessmentRubric
from models.clinical.enums import AssessmentPhase, InteractionActor, InteractionType
from schemas.clinical.cbd import CBDQuestionResponse
from services.clinical import assessment_interaction_service
from services.llm.types import LLMMessage, LLMRequest, MessageRole
from services.llm.errors import StructuredOutputError, LLMTimeoutError

class PointFinding(BaseModel):
    model_config = ConfigDict(extra="forbid")
    point_id: str
    status: Literal["SUPPORTED", "CONTRADICTED", "NOT_DEMONSTRATED", "UNCLEAR"]
    evidence_quotes: list[str] = Field(default_factory=list)
    reason: str = Field(min_length=1)

class CriterionAnalysis(BaseModel):
    model_config = ConfigDict(extra="forbid")
    criterion_code: str
    point_findings: list[PointFinding]
    evidence_sufficiency: Literal["SUFFICIENT", "INSUFFICIENT"]
    sufficiency_reason: str = Field(min_length=1)
    clarification_point_ids: list[str] = Field(default_factory=list)

class AdvanceAnalysis(BaseModel):
    model_config = ConfigDict(extra="forbid")
    criteria: list[CriterionAnalysis] = Field(min_length=1)

class GeneratedQuestion(BaseModel):
    model_config = ConfigDict(extra="forbid")
    prompt: str = Field(min_length=1, max_length=10000)
    source_question_codes: list[str] = Field(min_length=1)

def blueprint(config):
    return [{**q.model_dump(mode="json"), "criterion_code": c.criterion_code, "points": {
        f"{q.code}:AP{i + 1}": point.model_dump(mode="json")
        for i, point in enumerate(q.answer_points)}} for c in config.criterias for q in c.questions or []]

async def history(session):
    return await ClinicalAssessmentInteraction.find({"session_id": session.id}).sort("sequence_number").to_list()

async def question_at(session, index):
    question = await ClinicalAssessmentInteraction.find_one({
        "session_id": session.id, "source_type": InteractionActor.AI_ASSESSOR.value,
        "metadata.question_code": f"ADV_{index + 1}",
    })
    if question is None:
        raise ValueError("Persisted CBD advance question is unavailable")
    if question.metadata.get("case_cbd_config_ref") != session.case_cbd_config_ref.model_dump(mode="json"):
        raise ValueError("CBD advance question config mismatch")
    return question

def question_response(question, config):
    return CBDQuestionResponse(
        code=question.metadata["question_code"], 
        prompt=question.content,
        difficulty_level="Adaptive", 
        index=question.metadata["question_index"],
        total=config.advance_policy.max_total_questions
    )

def next_target(config, interactions):
    codes = [c.criterion_code for c in config.criterias if c.questions]
    counts = dict.fromkeys(codes, 0)
    sufficient = dict.fromkeys(codes, False)
    answers = [x for x in interactions if x.interaction_type == InteractionType.REASONING_ANSWER
               and x.source_type == InteractionActor.LEARNER]
    for answer in answers:
        for code in answer.criterion_codes:
            if code in counts:
                counts[code] += 1
        for finding in answer.metadata.get("advance_analysis", {}).get("criteria", []):
            code = finding["criterion_code"]
            if code in sufficient:
                sufficient[code] = finding["evidence_sufficiency"] == "SUFFICIENT"

    policy = config.advance_policy
    if len(answers) >= policy.max_total_questions:
        return None, "MAX_QUESTIONS"
    candidates = [c for c in codes if counts[c] < policy.max_questions_per_criterion
                  and (counts[c] < policy.min_questions_per_criterion or not sufficient[c])]
    
    if not candidates:
        return None, "COVERAGE_COMPLETE" if all(sufficient.values()) else "CRITERION_LIMIT"
    return min(candidates, key=lambda c: counts[c]), None

async def generate(llm, session, config, index):
    existing = await ClinicalAssessmentInteraction.find_one({
        "session_id": session.id, "source_type": InteractionActor.AI_ASSESSOR.value,
        "metadata.question_code": f"ADV_{index + 1}"})
    if existing:
        return question_response(existing, config).model_dump(mode="json")
    from services.clinical.cbd_service import build_case
    interactions = await history(session)
    target, reason = next_target(config, interactions)
    if target is None:
        raise ValueError(f"No next CBD question: {reason}")
    sources = [q for c in config.criterias if c.criterion_code == target for q in c.questions or []]
    allowed = {q.code for q in sources}
    previous = {x.content.strip().casefold() for x in interactions if x.source_type == InteractionActor.AI_ASSESSOR}

    def validate(value):
        if not set(value.source_question_codes) <= allowed or value.prompt.strip().casefold() in previous:
            raise ValueError("Question must use target sources and avoid repetition")
        return value

    payload = {"case": (await build_case(session)).model_dump(mode="json"),
               "target_criterion": target,
               "blueprint": [q for q in blueprint(config) if q["criterion_code"] == target],
               "history": [{"actor": x.source_type.value, "content": x.content,
               "analysis": x.metadata.get("advance_analysis")} for x in interactions]}
    try:
        result = await llm.generate_structured(request(session, QUESTION_GENERATION_PROMPT, payload),
            GeneratedQuestion, validator=validate, max_attempts=2)
        question = result.value
    except (ValueError, TimeoutError, StructuredOutputError, LLMTimeoutError):
        fallback = next((q for q in sources if q.prompt.strip().casefold() not in previous), None)
        if fallback is None:
            raise ValueError("No non-redundant CBD fallback question")
        question = GeneratedQuestion(prompt=fallback.prompt, source_question_codes=[fallback.code])
    saved = await assessment_interaction_service.append_interaction(
        session_id=session.id, 
        phase=AssessmentPhase.CASE_DISCUSSION,
        source_type=InteractionActor.AI_ASSESSOR, 
        interaction_type=InteractionType.MESSAGE,
        content=question.prompt.strip(), 
        metadata={"question_code": f"ADV_{index + 1}", "question_index": index,
                  "target_criterion_codes": [target], "source_question_codes": question.source_question_codes,
                  "case_cbd_config_ref": session.case_cbd_config_ref.model_dump(mode="json")})
    return question_response(saved, config).model_dump(mode="json")

def request(session, instruction, payload):
    return LLMRequest(messages=[LLMMessage(role=MessageRole.SYSTEM, content=instruction),
        LLMMessage(role=MessageRole.USER, content=json.dumps(payload, ensure_ascii=False))],
        temperature=0, max_input_tokens=24000, max_tokens=3000, timeout_seconds=120,
        metadata={"session_id": str(session.id), "pipeline": "cbd_advance"})

async def analyze(llm, session, config, answer):
    if "advance_analysis" in answer.metadata:
        return
    from services.clinical.cbd_service import build_case
    question = await question_at(session, answer.metadata["question_index"])
    rubric = await ClinicalAssessmentRubric.get(session.rubric_id)
    if rubric is None or rubric.version != session.rubric_version:
        raise ValueError("Pinned CBD rubric unavailable")
    targets = set(question.metadata["target_criterion_codes"])
    points_by_criterion = {}
    for q in blueprint(config):
        points_by_criterion.setdefault(q["criterion_code"], set()).update(q["points"])
    interactions = await history(session)
    learner_text = [x.content for x in interactions if x.source_type == InteractionActor.LEARNER]

    def validate(value):
        codes = [c.criterion_code for c in value.criteria]
        if not targets <= set(codes) or not set(codes) <= points_by_criterion.keys() or len(codes) != len(set(codes)):
            raise ValueError("Analysis criterion mismatch")
        for criterion in value.criteria:
            ids = [p.point_id for p in criterion.point_findings]
            if (len(ids) != len(set(ids)) or not set(ids) <= points_by_criterion[criterion.criterion_code]
                    or not set(criterion.clarification_point_ids) <= set(ids)):
                raise ValueError("Invalid analysis points")
            for point in criterion.point_findings:
                if point.status in {"SUPPORTED", "CONTRADICTED"} and not point.evidence_quotes:
                    raise ValueError("Finding requires learner evidence")
                if any(not quote.strip() or not any(quote in text for text in learner_text) for quote in point.evidence_quotes):
                    raise ValueError("Evidence must quote learner verbatim")
            if criterion.evidence_sufficiency == "SUFFICIENT" and not any(p.evidence_quotes for p in criterion.point_findings):
                raise ValueError("Sufficiency requires evidence")
        return value

    payload = {"case": (await build_case(session)).model_dump(mode="json"), "question": question.content,
        "targets": list(targets), "blueprint": blueprint(config),
        "rubric": [c.model_dump(mode="json") for c in config.criterias if c.criterion_code in points_by_criterion],
        "history": [{"actor": x.source_type.value, "content": x.content} for x in interactions],
        "current_answer": answer.content}
    result = await llm.generate_structured(request(session,
        EVIDENCE_ANALYSIS_PROMPT, payload),
        AdvanceAnalysis, validator=validate, max_attempts=2)
    answer.metadata["advance_analysis"] = {"policy_version": "cbd-advance-v1", **result.value.model_dump(mode="json")}
    await answer.save()

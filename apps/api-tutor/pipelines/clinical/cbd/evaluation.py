import json
from pathlib import Path
from pipelines.clinical.evaluation.form import CBDFormOutput, render_form
from models.clinical.assessment_result import CompetencyScore
from models.clinical.enums import CriterionLevelStatus, InteractionActor, InteractionType
from models.training.competency_framework import TrainingCompetencyFramework
from models.training.knowledge_topic import TrainingKnowledgeTopic
from pipelines.clinical.evaluation.contracts import CriterionDecision
from services.llm.types import LLMMessage, LLMRequest, MessageRole
from .prompts.vi.evaluation import COMPETENCY_PROMPT

FORM_PATH = Path(__file__).resolve().parent / "prompts/vi/CBD.json"


async def evaluate_basic(llm, session, config, interactions, case_context):
    answers = {item.metadata.get("question_code"): item for item in interactions
               if item.source_type == InteractionActor.LEARNER
               and item.interaction_type == InteractionType.REASONING_ANSWER}
    packets = []
    for question in config.questions:
        answer = answers.get(question.code)
        packets.append({"question": question.model_dump(mode="json", exclude={"irt"}),
                        "evidence_id": str(answer.id) if answer else None,
                        "answer": answer.content if answer else None,
                        "sa_grade": answer.metadata.get("sa_grade") if answer else None})
    codes = set(config.skills) | {p.competency_code for q in config.questions for p in q.topic_competency}
    frameworks = await TrainingCompetencyFramework.find({"domain_competencies.competencies.code": {"$in": list(codes)}}).to_list()
    competencies = {c.code: c for f in frameworks for d in f.domain_competencies for c in d.competencies}
    topics = await TrainingKnowledgeTopic.find({"code": {"$in": list({p.topic_code for q in config.questions for p in q.topic_competency})}}).to_list()
    topic_map = {t.code: t for t in topics}
    scores = []

    async def assess(code, competency_code, evidence, irt, question_code=None, topic_code=None):
        competency = competencies[competency_code]
        observed = [p for p in evidence if p["evidence_id"]]
        decision = CriterionDecision(status="NOT_OBSERVED", comment="Insufficient evidence")
        if observed:
            topic = topic_map.get(topic_code)
            generated = await llm.generate_structured(LLMRequest(
                messages=[LLMMessage(role=MessageRole.SYSTEM, content=COMPETENCY_PROMPT),
                          LLMMessage(role=MessageRole.USER, content=json.dumps({
                              "competency": competency.model_dump(mode="json", exclude={"irt"}),
                              "topic": {"code": topic.code, "name": topic.name, "description": topic.description} if topic else None,
                              "case_context": case_context, "answers": evidence,
                          }, ensure_ascii=False))],
                temperature=0, max_input_tokens=24000, max_tokens=1024, timeout_seconds=360,
                metadata={"session_id": str(session.id), "pipeline": "cbd_competency", "code": code},
            ), CriterionDecision, max_attempts=1)
            decision = generated.value
        cited = set(decision.evidence_ids)
        scores.append(CompetencyScore(
            code=code, competency_code=competency_code, competency_name=competency.name,
            question_code=question_code, topic_code=topic_code, irt=irt,
            status=decision.status, level=decision.level, comment=decision.comment,
            interaction_ids=[answers[p["question"]["code"]].id for p in observed if p["evidence_id"] in cited],
        ))

    for code, irt in config.skills.items():
        await assess(f"skill:{code}", code, packets, irt)
    for question, packet in zip(config.questions, packets):
        for pair in question.topic_competency:
            await assess(f"question:{question.code}:{pair.topic_code}:{pair.competency_code}",
                         pair.competency_code, [packet], question.irt, question.code, pair.topic_code)

    return scores, await render_form(llm, session, scores, FORM_PATH, "cbd")

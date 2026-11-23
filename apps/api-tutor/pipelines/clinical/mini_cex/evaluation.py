import json
from pathlib import Path
from models.clinical.assessment_result import CompetencyScore
from models.clinical.enums import CriterionLevelStatus, InteractionActor
from models.training.competency_framework import TrainingCompetencyFramework
from models.training.knowledge_topic import TrainingKnowledgeTopic
from pipelines import BasePipeline, PipelineResult
from pipelines.clinical.evaluation.contracts import CriterionDecision
from pipelines.clinical.evaluation.form import render_form
from services.llm.types import LLMMessage, LLMRequest, MessageRole
from .prompts.vi.evaluation import COMPETENCY_PROMPT
from .evaluation_context import build_evaluation_context

FORM_PATH = Path(__file__).resolve().parent / "prompts/vi/Mini-CEX.json"


class MiniCEXEvaluationPipeline(BasePipeline):
    name = "mini_cex_evaluation"

    def __init__(self, llm, session, record, config, interactions, *, presentation_timed_out=False):
        self._llm = llm
        self._session = session
        self._config = config
        self._context, self._interactions = build_evaluation_context(
            session, record, config, interactions, presentation_timed_out=presentation_timed_out)

    async def run(self, context, stream):
        config = self._config
        codes = set(config.skills) | {key.competency_code for o in config.observations for key in o.topic_competencies}
        frameworks = await TrainingCompetencyFramework.find({
            "domain_competencies.competencies.code": {"$in": list(codes)}}).to_list()
        competencies = {c.code: c for f in frameworks for d in f.domain_competencies for c in d.competencies}
        topic_codes = {key.topic_code for o in config.observations for key in o.topic_competencies}
        topics = await TrainingKnowledgeTopic.find({"code": {"$in": list(topic_codes)}}).to_list()
        topic_map = {topic.code: topic for topic in topics}
        learners = {str(item.id): item for item in self._interactions if item.source_type == InteractionActor.LEARNER}
        scores = []

        async def assess(code, competency_code, irt, observation=None, topic_code=None):
            competency = competencies[competency_code]
            decision = CriterionDecision(status="NOT_OBSERVED", comment="Insufficient evidence")
            if learners:
                topic = topic_map.get(topic_code)
                generated = await self._llm.generate_structured(LLMRequest(
                    messages=[LLMMessage(role=MessageRole.SYSTEM, content=COMPETENCY_PROMPT),
                              LLMMessage(role=MessageRole.USER, content=json.dumps({
                                  **self._context,
                                  "competency": competency.model_dump(mode="json", exclude={"irt"}),
                                  "topic": {"code": topic.code, "name": topic.name, "description": topic.description} if topic else None,
                                  "observations": [observation.model_dump(mode="json", exclude={"irt"})] if observation else
                                      [o.model_dump(mode="json", exclude={"irt"}) for o in config.observations],
                              }, ensure_ascii=False))],
                    temperature=0, max_input_tokens=24000, max_tokens=1024, timeout_seconds=360,
                    metadata={"session_id": str(self._session.id), "pipeline": "minicex_competency", "code": code},
                ), CriterionDecision, max_attempts=1)
                decision = generated.value
                if not set(decision.evidence_ids) <= learners.keys():
                    raise ValueError("Competency assessment requires learner evidence from this session")
                if decision.level is not None and str(decision.level) not in {str(m.level) for m in competency.milestones}:
                    raise ValueError("Competency assessment requires a defined milestone level")
            scores.append(CompetencyScore(
                code=code, competency_code=competency_code, competency_name=competency.name,
                observation_code=observation.code if observation else None, topic_code=topic_code, irt=irt,
                status=decision.status, level=decision.level, comment=decision.comment,
                interaction_ids=[learners[key].id for key in decision.evidence_ids],
            ))

        for code, irt in config.skills.items():
            await assess(f"skill:{code}", code, irt)
        for observation in config.observations:
            for key in observation.topic_competencies:
                await assess(f"observation:{observation.code}:{key.topic_code}:{key.competency_code}",
                             key.competency_code, observation.irt, observation, key.topic_code)
        form = await render_form(self._llm, self._session, scores, FORM_PATH, "minicex")
        return PipelineResult(pipeline_name=self.name, 
                              public_output={"status": "evaluation_completed"},
                              private_output={"competency_scores": [s.model_dump() for s in scores], "minicex_form": form})

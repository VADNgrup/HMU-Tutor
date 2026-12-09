import json
import logging
from time import perf_counter
from uuid import uuid4
from pathlib import Path
from models.clinical.assessment_result import CompetencyScore
from models.clinical.enums import InteractionActor
from models.training.competency_framework import TrainingCompetencyFramework
from models.training.knowledge_topic import TrainingKnowledgeTopic
from pipelines import BasePipeline, PipelineResult
from pipelines.clinical.evaluation.contracts import CompetencyDecision
from pipelines.clinical.evaluation.form import render_form
from services.llm.types import LLMMessage, LLMRequest, MessageRole
from services.llm.errors import StructuredOutputError
from .prompts.vi.evaluation import COMPETENCY_PROMPT
from .evaluation_context import build_evaluation_context

FORM_PATH = Path(__file__).resolve().parent / "prompts/vi/Mini-CEX.json"
logger = logging.getLogger("uvicorn.error.minicex_grading")
LOG_DIR = Path(__file__).resolve().parents[3] / "logs" / "minicex"


def save_llm_log(path, data):
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    except OSError:
        logger.exception("Could not write Mini-CEX diagnostic log %s", path)


def validate_minicex_decision(decision, learner_ids, milestone_levels):
    if not decision.comment or not decision.comment.strip():
        raise ValueError("Every assessment requires a non-empty Vietnamese comment; for NOT_OBSERVED explain missing evidence, observation limitations or milestone mismatch")
    if not set(decision.evidence_ids) <= set(learner_ids):
        raise ValueError("Competency assessment requires learner evidence from this session")
    if decision.level is not None and str(decision.level) not in {str(level) for level in milestone_levels}:
        raise ValueError("Competency assessment requires a defined milestone level")
    return decision


class MiniCEXEvaluationPipeline(BasePipeline):
    name = "mini_cex_evaluation"

    def __init__(self, llm, session, record, config, interactions, *, timed_out=False):
        self._llm = llm
        self._session = session
        self._config = config
        self._context, self._interactions = build_evaluation_context(
            session, record, config, interactions, timed_out=timed_out)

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
        logger.info("MINICEX_GRADING_CONTEXT session=%s interactions=%s learner_ids=%s presentation_submitted=%s",
                    self._session.id, len(self._interactions), list(learners),
                    self._context.get("presentation_submitted"))
        scores = []

        async def assess(code, competency_code, irt, observation=None, topic_code=None):
            competency = competencies[competency_code]
            decision = CompetencyDecision(status="NOT_OBSERVED", comment="Insufficient evidence")
            if learners:
                topic = topic_map.get(topic_code)
                request = LLMRequest(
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
                )
                log_path = LOG_DIR / str(self._session.id) / f"{uuid4().hex}.log"
                messages = []
                for message in request.messages:
                    content = message.content
                    if message.role == MessageRole.USER:
                        content = json.loads(content)
                    messages.append({"role": message.role.value, "content": content})
                diagnostic = {"session_id": str(self._session.id), "code": code, "messages": messages}
                save_llm_log(log_path, diagnostic)
                logger.info("MINICEX_LLM_INPUT session=%s code=%s log=%s", self._session.id, code, log_path)
                started = perf_counter()
                try:
                    generated = await self._llm.generate_structured(
                        request, CompetencyDecision,
                        validator=lambda value: validate_minicex_decision(
                            value, learners, [m.level for m in competency.milestones]),
                        max_attempts=2)
                except StructuredOutputError as error:
                    diagnostic.update(error=str(error), raw_response=error.raw_content,
                                      elapsed_s=perf_counter() - started, attempts=error.attempts)
                    save_llm_log(log_path, diagnostic)
                    logger.error("MINICEX_LLM_INVALID session=%s code=%s log=%s", self._session.id, code, log_path)
                    raise
                except Exception:
                    logger.exception("MINICEX_LLM_FAILED session=%s code=%s elapsed_s=%.3f",
                                     self._session.id, code, perf_counter() - started)
                    raise
                decision = generated.value
                diagnostic.update(elapsed_s=perf_counter() - started, attempts=generated.attempts,
                                  usage=generated.usage.model_dump(mode="json"), raw_response=generated.raw_content,
                                  decision=decision.model_dump(mode="json"))
                save_llm_log(log_path, diagnostic)
                logger.info("MINICEX_LLM_OUTPUT session=%s code=%s status=%s level=%s log=%s",
                            self._session.id, code, decision.status.value, decision.level, log_path)
                if decision.status == "NOT_OBSERVED":
                    logger.warning("MINICEX_NOT_OBSERVED session=%s code=%s learner_count=%s comment=%s evidence_ids=%s",
                                   self._session.id, code, len(learners), decision.comment, decision.evidence_ids)
                if not set(decision.evidence_ids) <= learners.keys():
                    raise ValueError("Competency assessment requires learner evidence from this session")
                if decision.level is not None and str(decision.level) not in {str(m.level) for m in competency.milestones}:
                    raise ValueError("Competency assessment requires a defined milestone level")
            else:
                logger.warning("MINICEX_GRADING_SKIPPED session=%s code=%s reason=no_learner_interactions",
                               self._session.id, code)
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

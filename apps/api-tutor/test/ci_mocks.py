"""Frozen provider responses; real parsers, pipelines, grading persistence and IRT run."""
import json
import sys
from pathlib import Path
from types import ModuleType

from services.llm.provider import LLMProvider
from services.llm.types import LLMResponse, LLMStreamEvent, LLMStreamEventType

DATA = Path(__file__).resolve().parent / "data"
DECISIONS = json.loads((DATA / "ci/llm-responses.json").read_text(encoding="utf-8"))


class ScenarioLLMProvider(LLMProvider):
    def __init__(self):
        self.calls = []
        self.unexpected = []

    async def generate(self, request):
        pipeline = request.metadata.get("pipeline")
        schema = request.response_format.name if request.response_format else None
        self.calls.append(pipeline or schema)
        user = next(m.content for m in request.messages if m.role == "user")
        if pipeline in DECISIONS:
            payload = json.loads(user)
            decision = dict(DECISIONS[pipeline][request.metadata["code"]])
            evidence = (payload.get("answers", []) if pipeline == "cbd_competency" else payload["transcript"])
            ids = [row["evidence_id"] for row in evidence if row.get("evidence_id")]
            decision.update(comment="Frozen CI model decision", evidence_ids=ids[:1] if decision["status"] == "ASSESSED" else [])
            output = decision
        elif pipeline in {"cbd_form", "minicex_form"}:
            payload = json.loads(user)
            output = {"sections": [{"code": s["code"], "status": "ASSESSED", "level": 3,
                "comment": "CI form"} for s in payload["form"]["sections"]]}
        elif pipeline == "mini_cex_feedback_action_plan":
            output = {"feedback": {"overall_comment": "CI feedback", "strengths": ["Clinical reasoning"],
                "areas_for_improvement": ["Follow-up"]}, "action_plan": "Review the case and repeat supervised practice."}
        elif schema == "ParsedActions":
            # Fixed recognition of the three examination requests in scenario 4.
            encounter = json.loads((DATA / "scenario4.json").read_text(encoding="utf-8"))["encounter"]
            mapping = {
                encounter[2]["data"]["examination"]: ["PULSE_MEASUREMENT", "BLOOD_PRESSURE_MEASUREMENT", "RESPIRATORY_RATE_MEASUREMENT", "SPO2_MEASUREMENT"],
                encounter[3]["data"]["examination"]: ["CONSCIOUSNESS_BREATHING_ASSESSMENT", "RESPIRATORY_INSPECTION", "CHEST_PERCUSSION_FREMITUS", "LUNG_AUSCULTATION"],
                encounter[4]["data"]["investigation_name"]: ["ARTERIAL_BLOOD_GAS", "CHEST_XRAY", "COMPLETE_BLOOD_COUNT"],
            }
            output = {"actions": [{"action_code": code, "intent": "REQUEST", "qualifiers": {},
                "source_text": user} for code in mapping[user]]}
        elif schema == "NextMilestoneAIAnalysis":
            output = {"rationale": "CI learning advice", "key_learning_points": ["Review"], "upcoming_activities": ["Practice"]}
        else:
            self.unexpected.append((pipeline, schema))
            raise AssertionError(f"Unconfigured mock LLM request: pipeline={pipeline}, schema={schema}")
        return LLMResponse(content=json.dumps(output), model="ci-mock", finish_reason="stop")

    async def stream(self, request):
        self.calls.append("patient_stream")
        response = LLMResponse(content="CI patient response: breathlessness increased over two days.", model="ci-mock", finish_reason="stop")
        yield LLMStreamEvent(type=LLMStreamEventType.TEXT_DELTA, text=response.content)
        yield LLMStreamEvent(type=LLMStreamEventType.COMPLETED, response=response)

    async def close(self):
        pass

    async def health_check(self):
        return True


def install_sa_mock(monkeypatch):
    """Replace embedding inference too, so CI does not download a model."""
    from schemas.theory_test.sa_grading import SAGradingResponse, SAAnswerPointResult
    module = ModuleType("services.theory_test.sa_grading_service")
    module.MODEL_NAME = "ci-frozen-embedding"

    async def grade_answer(request):
        similarity = 0.8 if request.student_answer.strip() else 0.0
        return SAGradingResponse(level=3 if similarity else 1, similarity=similarity,
            status="model_graded" if similarity else "empty",
            answer_points=[SAAnswerPointResult(similarity=similarity) for _ in request.answer_points])

    module.grade_answer = grade_answer
    monkeypatch.setitem(sys.modules, module.__name__, module)

import json
from pydantic import BaseModel
from models.clinical.enums import CompetencyAssessmentStatus
from services.llm.types import LLMMessage, LLMRequest, MessageRole
from .prompts.vi.form import FORM_PROMPT

class CBDFormSection(BaseModel):
    code: str
    status: CompetencyAssessmentStatus
    level: int | None = None
    comment: str | None = None

class CBDFormOutput(BaseModel):
    sections: list[CBDFormSection]

async def render_form(llm, session, scores, form_path, assessment_type):
    template = json.loads(form_path.read_text(encoding="utf-8"))
    generated = await llm.generate_structured(LLMRequest(
        messages=[LLMMessage(role=MessageRole.SYSTEM, content=FORM_PROMPT),
                  LLMMessage(role=MessageRole.USER, content=json.dumps({
                      "competency_scores": [s.model_dump(mode="json", exclude={"irt"}) for s in scores],
                      "form": template,
                  }, ensure_ascii=False))],
        temperature=0, 
        max_input_tokens=24000, 
        max_tokens=4096, 
        timeout_seconds=360,
        metadata={"session_id": str(session.id), "pipeline": f"{assessment_type}_form"},
    ), CBDFormOutput, max_attempts=1)
    sections = {s.code: s for s in generated.value.sections}
    return {
        **template, 
        "sections": [{
            **definition, 
            **sections[definition["code"]].model_dump()
        } for definition in template["sections"]]
    }

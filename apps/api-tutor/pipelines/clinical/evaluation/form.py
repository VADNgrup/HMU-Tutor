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
    expected_codes = {section["code"] for section in template["sections"]}
    rating_levels = {rating["level"] for rating in template["ratings"]}

    def validate_sections(output):
        codes = [section.code for section in output.sections]
        if len(codes) != len(set(codes)):
            raise ValueError("Form section codes must not be duplicated")
        missing = expected_codes - set(codes)
        unexpected = set(codes) - expected_codes
        if missing or unexpected:
            raise ValueError(f"Form section codes must match template; missing={sorted(missing)}, unexpected={sorted(unexpected)}")
        for section in output.sections:
            if section.status == CompetencyAssessmentStatus.ASSESSED:
                if section.level not in rating_levels or not section.comment or not section.comment.strip():
                    raise ValueError(f"Section {section.code}: ASSESSED requires a template rating level and non-empty comment")
            elif section.level is not None:
                raise ValueError(f"Section {section.code}: unassessed section must have level=null")
        return output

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
    ), CBDFormOutput, validator=validate_sections, max_attempts=3)
    sections = {s.code: s for s in generated.value.sections}
    return {
        **template, 
        "sections": [{
            **definition, 
            **sections[definition["code"]].model_dump()
        } for definition in template["sections"]]
    }

import json
from pydantic import BaseModel, ConfigDict, Field, create_model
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

class FormRating(BaseModel):
    model_config = ConfigDict(extra="forbid")
    status: CompetencyAssessmentStatus
    level: int | None
    comment: str | None

async def render_form(llm, session, scores, form_path, assessment_type):
    template = json.loads(form_path.read_text(encoding="utf-8"))
    expected_codes = {section["code"] for section in template["sections"]}
    rating_levels = {rating["level"] for rating in template["ratings"]}
    section_schema = create_model(
        "RequiredFormSections", __config__=ConfigDict(extra="forbid"),
        **{section["code"]: (FormRating, Field(..., description=section["label"]))
           for section in template["sections"]},
    )
    output_schema = create_model(
        "RequiredClinicalForm", __config__=ConfigDict(extra="forbid"),
        sections=(section_schema, ...),
    )

    def validate_sections(output):
        for code in expected_codes:
            section = getattr(output.sections, code)
            if section.status == CompetencyAssessmentStatus.ASSESSED:
                if section.level not in rating_levels or not section.comment or not section.comment.strip():
                    raise ValueError(f"Section {code}: ASSESSED requires a template rating level and non-empty comment")
            elif section.level is not None:
                raise ValueError(f"Section {code}: unassessed section must have level=null")
        return output

    generated = await llm.generate_structured(LLMRequest(
        messages=[LLMMessage(role=MessageRole.SYSTEM, content=FORM_PROMPT),
                  LLMMessage(role=MessageRole.USER, content=json.dumps({
                      "competency_scores": [s.model_dump(mode="json", exclude={"irt"}) for s in scores],
                      "form": template,
                      "output_instructions": (
                          "Return sections as an object keyed by every section code in the template, not an array. "
                          "Every key is required. Each value contains status, level and comment. "
                          "If evidence is insufficient, keep the key and use status=NOT_OBSERVED, "
                          "level=null with a comment explaining the lack of evidence. Do not invent ratings."
                      ),
                  }, ensure_ascii=False))],
        temperature=0, 
        max_input_tokens=24000, 
        max_tokens=4096, 
        timeout_seconds=360,
        metadata={"session_id": str(session.id), "pipeline": f"{assessment_type}_form"},
    ), output_schema, validator=validate_sections, max_attempts=3)
    return {
        **template, 
        "sections": [{
            **definition, 
            **getattr(generated.value.sections, definition["code"]).model_dump()
        } for definition in template["sections"]]
    }

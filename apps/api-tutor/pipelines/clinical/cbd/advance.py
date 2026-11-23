import json
from pydantic import BaseModel, Field
from models.clinical.case_cbd_config import CBDQuestion
from models.clinical.assessment_interaction import ClinicalAssessmentInteraction
from models.clinical.enums import InteractionActor, InteractionType
from models.theory_test.question import SAAnswerPoint
from services.llm.types import LLMMessage, LLMRequest, MessageRole
from .prompts.vi.advance import QUESTION_PROMPT, ANSWER_PROMPT

class GeneratedQuestion(BaseModel):
    prompt: str = Field(min_length=1, max_length=10000)
    reference_answer: str = Field(min_length=1, max_length=20000)
    answer_points: list[SAAnswerPoint] = Field(min_length=1)

class AnswerDecision(BaseModel):
    achieved: bool
    comment: str = Field(min_length=1)

async def question_history(session, root):
    interactions = await ClinicalAssessmentInteraction.find({
        "session_id": session.id, "metadata.base_question_code": root.code,
    }).sort("sequence_number").to_list()
    questions = {item.metadata["question_code"]: item for item in interactions
                 if item.source_type == InteractionActor.AI_ASSESSOR}
    return [{"question": questions[item.metadata["question_code"]].content,
             "answer": item.content, "sa_grade": item.metadata.get("sa_grade"),
             "evaluation": item.metadata.get("advance_grade")}
            for item in interactions if item.interaction_type == InteractionType.REASONING_ANSWER]


async def generate_question(llm, session, config, index, generation, case_context):
    root = config.questions[index]
    generated = await llm.generate_structured(LLMRequest(
        messages=[LLMMessage(role=MessageRole.SYSTEM, content=QUESTION_PROMPT),
                  LLMMessage(role=MessageRole.USER, content=json.dumps({
                      "original_question": root.model_dump(mode="json", exclude={"irt"}),
                      "case_context": case_context, "generation": generation,
                      "max_generate_question": config.max_generate_question,
                      "history": await question_history(session, root),
                  }, ensure_ascii=False))],
        temperature=0.2, max_input_tokens=24000, max_tokens=2048, timeout_seconds=360,
        metadata={"session_id": str(session.id), "pipeline": "cbd_generate_question"},
    ), GeneratedQuestion, max_attempts=1)
    question = CBDQuestion(**{**root.model_dump(), **generated.value.model_dump(),
                             "code": f"{root.code}::generated::{generation}"})
    if question.prompt.casefold() == root.prompt.casefold():
        raise ValueError("Generated CBD question must differ from the original")
    return question

async def grade_progress(llm, session, root, case_context):
    generated = await llm.generate_structured(LLMRequest(
        messages=[LLMMessage(role=MessageRole.SYSTEM, content=ANSWER_PROMPT),
                  LLMMessage(role=MessageRole.USER, content=json.dumps({
                      "original_question": root.model_dump(mode="json", exclude={"irt"}),
                      "case_context": case_context,
                      "history": await question_history(session, root),
                  }, ensure_ascii=False))],
        temperature=0, max_input_tokens=24000, max_tokens=1024, timeout_seconds=360,
        metadata={"session_id": str(session.id), "pipeline": "cbd_advance_answer"},
    ), AnswerDecision, max_attempts=1)
    return generated.value

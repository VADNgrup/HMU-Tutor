from beanie import PydanticObjectId
from models.theory_test.question import TheoryQuestion
from models.clinical.assessment_rubric import ClinicalAssessmentRubric

async def attach_parameters(evidence):
    documents = {}

    async def load(model, identifier):
        key = model, str(identifier)
        if key not in documents:
            documents[key] = await model.get(PydanticObjectId(identifier))
        return documents[key]

    for item in evidence:
        parts = item.evidence_code.split(":")
        if len(parts) < 2 or not PydanticObjectId.is_valid(parts[1]):
            continue
        if parts[0] == "question":
            question = await load(TheoryQuestion, parts[1])
            if question and question.version == item.result.get("question_version"):
                item.irt = question.irt
        elif parts[0] == "rubric" and len(parts) == 3:
            rubric = await load(ClinicalAssessmentRubric, parts[1])
            if rubric and rubric.version == item.result.get("rubric_version"):
                criterion = next((c for c in rubric.criterias if c.criterion_code == parts[2]), None)
                if criterion:
                    item.irt = criterion.irt

from beanie import PydanticObjectId
from models.theory_test.question import TheoryQuestion
from models.clinical.case_minicex_config import ClinicalCaseMiniCEXConfig
from models.clinical.case_cbd_config import ClinicalCaseCBDConfig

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
        elif parts[0] == "cbd":
            config = await load(ClinicalCaseCBDConfig, parts[1])
            if config and config.version == item.result.get("case_version"):
                question_code = item.result.get("question_code")
                question = next((q for q in config.questions if q.code == question_code), None)
                if question_code:
                    item.irt = question.irt if question else None
                else:
                    item.irt = config.skills.get(item.competency_codes[0]) if item.competency_codes else None
        elif parts[0] == "mini_cex":
            config = await load(ClinicalCaseMiniCEXConfig, parts[1])
            if config and config.version == item.result.get("case_version"):
                observation_code = item.result.get("observation_code")
                if observation_code:
                    observation = next((o for o in config.observations if o.code == observation_code), None)
                    item.irt = observation.irt if observation else None
                else:
                    item.irt = config.skills.get(item.competency_codes[0]) if item.competency_codes else None

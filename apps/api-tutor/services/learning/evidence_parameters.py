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
        elif parts[0] in ("mini_cex", "cbd") and len(parts) == 3:
            model = ClinicalCaseMiniCEXConfig if parts[0] == "mini_cex" else ClinicalCaseCBDConfig
            config = await load(model, parts[1])
            if config and config.version == item.result.get("case_version"):
                criterion = next((c for c in config.criterias if c.criterion_code == parts[2]), None)
                if criterion:
                    item.irt = criterion.irt

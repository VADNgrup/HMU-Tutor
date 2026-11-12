from models.clinical.assessment_rubric import ClinicalAssessmentRubric
from models.training.knowledge_topic import TrainingKnowledgeTopic
from services.clinical.errors import AssessmentValidationError


async def copy_criteria(request, criterion_model, assessment_type):
    rubric = await ClinicalAssessmentRubric.get(request.rubric_id)
    if (rubric is None or not rubric.is_active or rubric.version != request.rubric_version
            or rubric.assessment_type != assessment_type):
        raise AssessmentValidationError("Config requires the specified active rubric version/type")
    overrides = {item.criterion_code: item for item in request.criterias}
    if not overrides.keys() <= {item.criterion_code for item in rubric.criterias}:
        raise AssessmentValidationError("Unknown rubric criterion code")
    criteria = []
    for definition in rubric.criterias:
        values = definition.model_dump(exclude={"competency_refs"})
        if definition.criterion_code in overrides:
            values.update(overrides[definition.criterion_code].model_dump())
        children = "observations" if assessment_type == "MINI_CEX" else "questions"
        values[children] = values.get(children) or None
        criteria.append(criterion_model(**values))
    return criteria


async def validate_criteria(config, rubric):
    from services.clinical.assessment_rubric_service import validate_competency_refs

    definitions = {item.criterion_code: item for item in rubric.criterias}
    if (len(config.criterias) != len(definitions)
            or {item.criterion_code for item in config.criterias} != definitions.keys()):
        raise AssessmentValidationError("Config must copy all criteria from the pinned rubric")
    await validate_competency_refs(config.criterias)
    topics = await TrainingKnowledgeTopic.find({"code": {"$in": config.topic_codes}, "is_active": True}).to_list()
    if {item.code for item in topics} != set(config.topic_codes):
        raise AssessmentValidationError("Config topics must exist and be active")
    for criterion in config.criterias:
        definition = definitions[criterion.criterion_code]
        fields = set(type(definition).model_fields) - {"competency_refs"}
        if criterion.model_dump(include=fields) != definition.model_dump(include=fields):
            raise AssessmentValidationError("Criterion grading definition must match the pinned rubric")
        item = criterion.irt
        if item is None:
            continue
        if (item.model != "gpcm" or item.score_values != sorted(level.level for level in criterion.levels)
                or item.measurement_topic_code not in (criterion.topic_codes or [])):
            raise AssessmentValidationError("IRT must match the criterion topics and grading scale")
        topic = next(topic for topic in topics if topic.code == item.measurement_topic_code)
        key = lambda ref: (ref.framework_id, ref.framework_version, ref.competency_code)
        if not {key(ref) for ref in topic.competency_refs} & {key(ref) for ref in criterion.competency_refs or []}:
            raise AssessmentValidationError("Measurement topic and item must share a competency")

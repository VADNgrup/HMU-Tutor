from beanie import PydanticObjectId
from core.objectid import parse_object_id
from models.clinical.assessment_interaction import ClinicalAssessmentInteraction
from models.clinical.enums import AssessmentPhase, InteractionActor, InteractionType
from services.clinical.errors import AssessmentValidationError
from schemas.clinical.assessment_interaction import CAInteractionPublicResponse

def public_interaction(value) -> CAInteractionPublicResponse:
    response = CAInteractionPublicResponse.model_validate(value)
    metadata = value.get("metadata", {}) if isinstance(value, dict) else getattr(value, "metadata", {})
    images = list(response.image_urls)
    for action in (metadata or {}).get("lookup", {}).get("actions", []):
        if action.get("status") == "EXECUTED":
            images.extend(action.get("image_urls") or [action.get("image_url")])
    response.image_urls = list(dict.fromkeys(url for url in images if isinstance(url, str) and url))
    return response


def require_object_id(value: str) -> PydanticObjectId:
    object_id = parse_object_id(value)
    if object_id is None:
        raise AssessmentValidationError("Invalid ObjectId")
    return object_id

async def get_next_sequence_number(session_id: PydanticObjectId,) -> int:
    latest = await (
        ClinicalAssessmentInteraction
        .find(ClinicalAssessmentInteraction.session_id == session_id)
        .sort("-sequence_number")
        .first_or_none()
    )

    return 1 if latest is None else latest.sequence_number + 1

async def append_interaction(
    *,
    session_id: str | PydanticObjectId,
    phase: AssessmentPhase,
    source_type: InteractionActor,
    interaction_type: InteractionType,
    content: str,
    source_user_id: str | PydanticObjectId | None = None,
    is_evidence: bool = False,
    criterion_codes: list[str] | None = None,
    metadata: dict | None = None,
) -> ClinicalAssessmentInteraction:
    parsed_session_id = (
        session_id
        if isinstance(session_id, PydanticObjectId)
        else require_object_id(session_id)
    )

    parsed_source_user_id = None
    if source_user_id is not None:
        parsed_source_user_id = (
            source_user_id
            if isinstance(source_user_id, PydanticObjectId)
            else require_object_id(source_user_id)
        )

    sequence_number = await get_next_sequence_number(
        parsed_session_id
    )

    normalized_content = content.strip()
    if not normalized_content:
        raise AssessmentValidationError("Content must not be empty")

    interaction = ClinicalAssessmentInteraction(
        session_id=parsed_session_id,
        sequence_number=sequence_number,
        phase=phase,
        source_type=source_type,
        source_user_id=parsed_source_user_id,
        interaction_type=interaction_type,
        content=normalized_content,
        metadata=metadata or {},
        is_evidence=is_evidence,
        criterion_codes=sorted(set(criterion_codes or [])),
    )

    await interaction.insert()
    return interaction

async def list_interactions(
    *,
    session_id: str,
    offset: int = 0,
    limit: int = 100,
) -> list[ClinicalAssessmentInteraction]:
    if offset < 0 or limit < 1 or limit > 100:
        raise AssessmentValidationError("Offset must be non-negative and limit must be between 1 and 100")

    parsed_session_id = require_object_id(session_id)

    return await (
        ClinicalAssessmentInteraction
        .find(ClinicalAssessmentInteraction.session_id == parsed_session_id)
        .sort("sequence_number")
        .skip(offset)
        .limit(limit)
        .to_list()
    )

async def count_interactions(*, session_id: str) -> int:
    parsed_session_id = require_object_id(session_id)
    return await ClinicalAssessmentInteraction.find(
        ClinicalAssessmentInteraction.session_id == parsed_session_id
    ).count()

async def mark_as_evidence(
    *,
    interaction_id: PydanticObjectId,
    criterion_codes: list[str],
) -> ClinicalAssessmentInteraction:
    interaction = await ClinicalAssessmentInteraction.get(interaction_id)

    if interaction is None:
        raise AssessmentValidationError("Evidence interaction not found")

    interaction.is_evidence = True
    interaction.criterion_codes = sorted(set(criterion_codes))
    await interaction.save()

    return interaction

import asyncio
from datetime import datetime, timezone
import logging
from models.clinical.assessment_result import ClinicalAssessmentResult
from models.clinical.assessment_session import ClinicalAssessmentSession
from models.clinical.enums import ResultStatus, SessionStatus as ClinicalStatus
from models.theory_test.session import GradingStatus, SessionStatus, TheoryTestSession
from models.theory_test.adaptive_session import AdaptiveSession
from services.learning.evidence_extractor import EvidenceExtractor
from services.learning.learning_profile_updater import LearningProfileUpdater

logger = logging.getLogger(__name__)

async def assessment_completed(result: ClinicalAssessmentResult) -> None:
    if (result.status not in (ResultStatus.AWAITING_REVIEW, ResultStatus.FINALIZED)
            or result.learning_profile_updated_at is not None):
        return
    session = await ClinicalAssessmentSession.get(result.session_id)
    if session is None or session.status not in (ClinicalStatus.AWAITING_REVIEW, ClinicalStatus.COMPLETED):
        return
    event = EvidenceExtractor().clinical(result)
    await LearningProfileUpdater().apply(result.learner_id, event)
    await ClinicalAssessmentResult.get_motor_collection().update_one(
        {"_id": result.id, "version": result.version},
        {"$set": {"learning_profile_updated_at": datetime.now(timezone.utc)}},
    )

async def theory_complete(session: TheoryTestSession | AdaptiveSession) -> None:
    if (session.learning_profile_updated_at is not None or session.status != SessionStatus.SUBMITTED
            or (getattr(session, "test_id", None) is not None
                and session.grading_status != GradingStatus.GRADED)):
        return
    event = EvidenceExtractor().theory(session)
    await LearningProfileUpdater().apply(session.user_id, event)
    await session.set({"learning_profile_updated_at": datetime.now(timezone.utc)})

async def try_update(source_type: str, document) -> None:
    try:
        if source_type == "clinical_session":
            result = await ClinicalAssessmentResult.find_one({"session_id": document.id})
            if result is not None:
                await assessment_completed(result)
        elif source_type == "clinical_assessment":
            await assessment_completed(document)
        else:
            await theory_complete(document)
    except Exception:
        logger.exception("Learning profile projection pending for %s/%s", source_type, document.id)

async def reconcile_once(limit: int = 100) -> None:
    for model, source_type, status in (
        (ClinicalAssessmentResult, "clinical_assessment",
         {"$in": [ResultStatus.AWAITING_REVIEW.value, ResultStatus.FINALIZED.value]}),
        (TheoryTestSession, "theory_test", SessionStatus.SUBMITTED.value),
        (AdaptiveSession, "adaptive_mcq", SessionStatus.SUBMITTED.value),
    ):
        query = {"status": status, "learning_profile_updated_at": None}
        if source_type == "theory_test":
            query["grading_status"] = GradingStatus.GRADED
        documents = await model.find(query).sort(
            [("learning_profile_last_attempt_at", 1), ("_id", 1)]
        ).limit(limit).to_list()
        for document in documents:
            await try_update(source_type, document)
            if document.learning_profile_updated_at is None:
                await model.get_motor_collection().update_one(
                    {"_id": document.id},
                    {"$set": {"learning_profile_last_attempt_at": datetime.now(timezone.utc)}},
                )

async def run_evidence_sync_loop() -> None:
    while True:
        try:
            await reconcile_once()
        except Exception:
            logger.exception("Learning profile reconciliation failed")
        await asyncio.sleep(15)

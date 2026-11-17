import unittest
from unittest.mock import AsyncMock, Mock, patch
from beanie import PydanticObjectId
from models.theory_test.question import QuestionContent, MCQContent, MCQOption
from models.theory_test.adaptive_session import AdaptiveConfig, AdaptiveSession
from models.theory_test.test import TestItem
from schemas.theory_test.adaptive import AdaptiveAnswerRequest, AdaptiveStartRequest
from services.theory_test import adaptive_service as service
from services.theory_test.errors import TheoryError
from services.learning.evidence_extractor import EvidenceExtractor
from bson import BSON
from beanie.odm.utils.encoder import Encoder


def question(topics, difficulty):
    return TestItem(
        question_id=PydanticObjectId(), question_version=1, topic_codes=topics,
        difficulty=difficulty, max_score=1,
        question_snapshot=QuestionContent(
            type="MCQ", stem="Question", explanation="PRIVATE EXPLANATION",
            mcq_content=MCQContent(correct_key="A", options=[
                MCQOption(key="A", text="First"), MCQOption(key="B", text="Second"),
            ]),
        ),
    )


class AdaptiveTests(unittest.IsolatedAsyncioTestCase):
    async def test_adaptive_submitted_syncs_without_session_grading_status(self):
        from datetime import datetime, timezone
        from models.theory_test.session import SessionStatus
        from services.learning.evidence_sync_service import theory_complete, LearningProfileUpdater

        session = self.session([question(["A"], "MEDIUM")], ["A"], 1)
        session.status = SessionStatus.SUBMITTED
        session.submitted_at = datetime.now(timezone.utc)
        with patch.object(LearningProfileUpdater, "apply", new_callable=AsyncMock) as apply, \
                patch.object(AdaptiveSession, "set", new_callable=AsyncMock) as mark:
            await theory_complete(session)
        apply.assert_awaited_once()
        mark.assert_awaited_once()

    async def test_fixed_test_still_requires_completed_grading(self):
        from datetime import datetime, timezone
        from types import SimpleNamespace
        from services.learning.evidence_sync_service import theory_complete, LearningProfileUpdater

        session = SimpleNamespace(test_id=PydanticObjectId(), status="SUBMITTED",
            submitted_at=datetime.now(timezone.utc), grading_status="PENDING",
            learning_profile_updated_at=None)
        with self.assertRaises(ValueError):
            EvidenceExtractor().theory(session)
        with patch.object(LearningProfileUpdater, "apply", new_callable=AsyncMock) as apply:
            await theory_complete(session)
        apply.assert_not_awaited()

    async def test_persist_uses_separate_collection_and_syncs(self):
        from datetime import datetime, timezone
        from models.theory_test.session import TheoryTestSession, SessionStatus
        import models

        session = self.session([question(["A"], "MEDIUM")], ["A"], 1)
        session.status = SessionStatus.SUBMITTED
        collection = Mock()
        collection.find_one_and_update = AsyncMock(return_value={"saved": True})
        with patch.object(AdaptiveSession, "get_motor_collection", return_value=collection), \
                patch.object(AdaptiveSession, "model_validate", return_value=session), \
                patch.object(service, "try_update", new_callable=AsyncMock) as sync:
            saved = await service._persist(session, datetime.now(timezone.utc))
        self.assertIs(saved, session)
        query = collection.find_one_and_update.call_args.args[0]
        self.assertEqual(query["version"], session.version)
        self.assertEqual(query["status"], "IN_PROGRESS")
        sync.assert_awaited_once_with("adaptive_mcq", session)
        self.assertEqual(AdaptiveSession.Settings.name, "theory_test_adaptive_session")
        self.assertIn(AdaptiveSession, models.__all__)
        self.assertNotIn("adaptive", TheoryTestSession.model_fields)
        self.assertNotIn("test_id", AdaptiveSession.model_fields)

    def session(self, pool, topics, n):
        config = AdaptiveConfig(topic_codes=topics, max_questions=n, pool=pool)
        return AdaptiveSession.model_construct(
            id=PydanticObjectId(), user_id=PydanticObjectId(), adaptive=config,
            items=[service.select_next(config, [])], mcq_max_score=n,
        )

    async def test_finish_retry_and_private_snapshot(self):
        session = self.session([question(["A"], "MEDIUM"), question(["A"], "HARD")], ["A"], 2)

        async def persist(document, now):
            document.version += 1
            return document

        with patch.object(service, "get_session", AsyncMock(return_value=session)), \
                patch.object(service, "_persist", side_effect=persist):
            request = AdaptiveAnswerRequest(expected_version=1,
                item_id=session.items[0].item_id, mcq_selected="A")
            await service.answer("session", "user", request)
            self.assertEqual(len(session.items), 2)
            self.assertEqual(session.items[1].difficulty, "HARD")
            await service.answer("session", "user", request)
            self.assertEqual(len(session.items), 2)
            self.assertIsNone(session.items[1].answered_at)
            with self.assertRaises(TheoryError):
                await service.answer("session", "user", request.model_copy(update={"mcq_selected": "B"}))
            await service.answer("session", "user", AdaptiveAnswerRequest(
                expected_version=2, item_id=session.items[1].item_id, mcq_selected="B"))
        self.assertEqual(session.status, "SUBMITTED")
        self.assertEqual(session.mcq_score, 1)
        self.assertNotIn("grading_status", session.model_fields)
        batch = EvidenceExtractor().theory(session)
        self.assertEqual(len(batch.evidence), 2)
        self.assertEqual([item.result["correct"] for item in batch.evidence], [True, False])
        self.assertGreater(len(BSON.encode(Encoder().encode(session.model_dump()))), 0)
        response = service.public_session(session).model_dump_json()
        self.assertNotIn("correct_key", response)
        self.assertNotIn("PRIVATE EXPLANATION", response)
        self.assertNotIn('"pool"', response)

    async def test_balanced_coverage_and_no_repeats(self):
        pool = [question(["A", "B"], "MEDIUM")] + [question(["A"], d) for d in ("EASY", "HARD")]
        pool += [question(["B"], d) for d in ("EASY", "HARD")]
        config = AdaptiveConfig(topic_codes=["A", "B"], max_questions=5, pool=pool)
        items = []
        for _ in range(5):
            item = service.select_next(config, items)
            item.score = 0
            items.append(item)
        self.assertEqual(len({item.question_id for item in items}), 5)
        counts = [sum(item.selection_topic_code == code for item in items) for code in ("A", "B")]
        self.assertLessEqual(abs(counts[0] - counts[1]), 1)

    async def test_wrong_answer_decreases_difficulty(self):
        config = AdaptiveConfig(topic_codes=["A"], max_questions=2,
            pool=[question(["A"], d) for d in ("EASY", "MEDIUM", "HARD")])
        first = service.select_next(config, [])
        first.score = 0
        self.assertEqual(service.select_next(config, [first]).difficulty, "EASY")

    async def test_stale_version_and_invalid_option(self):
        session = self.session([question(["A"], "MEDIUM")], ["A"], 1)
        with patch.object(service, "get_session", AsyncMock(return_value=session)):
            for version, option in ((2, "A"), (1, "Z")):
                with self.assertRaises(TheoryError):
                    await service.answer("session", "user", AdaptiveAnswerRequest(
                        expected_version=version, item_id=session.items[0].item_id,
                        mcq_selected=option))
        self.assertIsNone(session.items[0].answered_at)

    async def test_request_validation(self):
        for topics in (["A", " A "], [" "]):
            with self.assertRaises(ValueError):
                AdaptiveStartRequest(topic_codes=topics, max_questions=1)


if __name__ == "__main__":
    unittest.main()

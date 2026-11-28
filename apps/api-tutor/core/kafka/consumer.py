import asyncio
import json
import logging
from typing import Optional
from aiokafka import AIOKafkaConsumer
from core.config import settings
from models.clinical.assessment_result import ClinicalAssessmentResult
from models.theory_test.session import TheoryTestSession
from models.theory_test.adaptive_session import AdaptiveSession
from services.learning.evidence_sync_service import assessment_completed, theory_complete

logger = logging.getLogger(__name__)

class KafkaConsumerService:
    def __init__(self):
        self._consumer: Optional[AIOKafkaConsumer] = None
        self._task: Optional[asyncio.Task] = None
        self._running = False

    async def start(self) -> None:
        topics = [
            "hmu.exam.theory.submitted",
            "hmu.exam.osce.evaluated",
        ]
        try:
            self._consumer = AIOKafkaConsumer(
                *topics,
                bootstrap_servers=settings.KAFKA_BOOTSTRAP_SERVERS,
                group_id="hmu-tutor-competency-group",
                auto_offset_reset="latest",
                enable_auto_commit=True,
                value_deserializer=lambda m: json.loads(m.decode("utf-8")),
            )
            await self._consumer.start()
            self._running = True
            self._task = asyncio.create_task(self._consume_loop())
            logger.info("Kafka consumer started listening on %s", topics)
        except Exception:
            logger.warning("Failed to start Kafka consumer at %s", settings.KAFKA_BOOTSTRAP_SERVERS)
            self._consumer = None

    async def stop(self) -> None:
        self._running = False
        if self._task:
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
        if self._consumer:
            await self._consumer.stop()
            self._consumer = None

    async def _consume_loop(self) -> None:
        if not self._consumer:
            return
        while self._running:
            try:
                msg = await self._consumer.getone()
                await self._handle_message(msg.topic, msg.value)
            except asyncio.CancelledError:
                break
            except Exception:
                logger.exception("Error consuming message from Kafka")
                await asyncio.sleep(1)

    async def _handle_message(self, topic: str, data: dict) -> None:
        try:
            if topic == "hmu.exam.theory.submitted":
                session_id = data.get("session_id")
                is_adaptive = data.get("is_adaptive", False)
                if not session_id:
                    return
                if is_adaptive:
                    session = await AdaptiveSession.get(session_id)
                else:
                    session = await TheoryTestSession.get(session_id)
                if session:
                    await theory_complete(session)
            elif topic == "hmu.exam.osce.evaluated":
                result_id = data.get("result_id")
                session_id = data.get("session_id")
                result = None
                if result_id:
                    result = await ClinicalAssessmentResult.get(result_id)
                elif session_id:
                    result = await ClinicalAssessmentResult.find_one({"session_id": session_id})
                if result:
                    await assessment_completed(result)
        except Exception:
            logger.exception("Failed to process event from topic %s", topic)

kafka_consumer = KafkaConsumerService()

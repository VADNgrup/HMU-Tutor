import json
import logging
from typing import Any, Dict, Optional
from aiokafka import AIOKafkaProducer
from core.config import settings

logger = logging.getLogger(__name__)

class KafkaProducerClient:
    def __init__(self):
        self._producer: Optional[AIOKafkaProducer] = None

    async def start(self) -> None:
        try:
            self._producer = AIOKafkaProducer(
                bootstrap_servers=settings.KAFKA_BOOTSTRAP_SERVERS,
                value_serializer=lambda v: json.dumps(v).encode("utf-8"),
            )
            await self._producer.start()
            logger.info("Kafka producer connected to %s", settings.KAFKA_BOOTSTRAP_SERVERS)
        except Exception:
            logger.warning("Failed to start Kafka producer at %s, fallback to mock mode", settings.KAFKA_BOOTSTRAP_SERVERS)
            self._producer = None

    async def stop(self) -> None:
        if self._producer:
            await self._producer.stop()
            self._producer = None

    async def send_event(self, topic: str, event: Dict[str, Any]) -> bool:
        if not self._producer:
            return False
        try:
            await self._producer.send_and_wait(topic, event)
            return True
        except Exception:
            logger.exception("Failed to publish event to topic %s", topic)
            return False

kafka_producer = KafkaProducerClient()

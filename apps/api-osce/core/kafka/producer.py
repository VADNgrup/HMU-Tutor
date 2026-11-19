import json
import logging
from typing import Any, Dict, Optional
from aiokafka import AIOKafkaProducer
from config.config import Settings

logger = logging.getLogger(__name__)

class KafkaProducerClient:
    def __init__(self):
        self._producer: Optional[AIOKafkaProducer] = None
        self._settings = Settings()

    async def start(self) -> None:
        try:
            self._producer = AIOKafkaProducer(
                bootstrap_servers=self._settings.KAFKA_BOOTSTRAP_SERVERS,
                value_serializer=lambda v: json.dumps(v).encode("utf-8"),
            )
            await self._producer.start()
            logger.info("OSCE Kafka producer connected to %s", self._settings.KAFKA_BOOTSTRAP_SERVERS)
        except Exception:
            logger.warning("Failed to start OSCE Kafka producer at %s", self._settings.KAFKA_BOOTSTRAP_SERVERS)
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

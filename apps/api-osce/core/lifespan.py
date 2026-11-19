import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI

from core.database import close_mongo, connect_to_mongo
from core.kafka import kafka_producer
from service.exam.worker import Worker


@asynccontextmanager
async def manage_lifespan(app: FastAPI):
    await connect_to_mongo()
    await kafka_producer.start()
    task = asyncio.create_task(Worker().run_forever())
    yield
    task.cancel()
    await kafka_producer.stop()
    await close_mongo()

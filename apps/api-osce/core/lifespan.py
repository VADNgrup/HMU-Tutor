import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI

from core.database import close_mongo, connect_to_mongo
from service.exam.worker import Worker


@asynccontextmanager
async def manage_lifespan(app: FastAPI):
    await connect_to_mongo()
    task = asyncio.create_task(Worker().run_forever())
    yield
    task.cancel()
    await close_mongo()

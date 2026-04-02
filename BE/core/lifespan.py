from contextlib import asynccontextmanager
from fastapi import FastAPI
from core.database import connect_to_mongo, close_mongo
from core.http_client import connect_to_http, close_http

@asynccontextmanager
async def manage_lifespan(app: FastAPI):
    
    await connect_to_mongo()
    await connect_to_http()
    yield
    
    await close_http()
    await close_mongo()

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
from core.config import settings
from core.database import close_db, init_db
from routes.auth.auth_api import router as auth_router
from routes.auth.user_api import router as user_router
from routes.class_.class_api import router as class_router
from routes.class_.class_member import router as class_member_router
from routes.learning.profile_api import router as profile_router
from routes.learning.path_api import router as path_router 

@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    try:
        yield
    finally:
        await close_db()

app = FastAPI(lifespan=lifespan)

origins = settings.ALLOWED_ORIGINS.split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,  
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(user_router)
app.include_router(class_router)
app.include_router(class_member_router)
app.include_router(profile_router)
app.include_router(path_router)

@app.get("/", tags=["Root"])
async def read_root():
    return {"message": "HMUEDU"}

from fastapi import FastAPI, Depends
from fastapi.middleware.cors import CORSMiddleware
from routes.auth import routers as auth_routers
from routes.station import router as StationRouter
from routes.patient_info import router as PatientInfoRouter
from routes.exam_session import router as ExamSessionRouter
from routes.message import router as MessageRouter
from routes.result import router as ResultRouter
from routes.ws_exam import router as ExamWebSocketRouter

from auth.jwt_bearer import JWTBearer
from config.config import initiate_database

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # Change this to your frontend URL in production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

token_listener = JWTBearer()


@app.on_event("startup")
async def start_database():
    await initiate_database()


@app.get("/", tags=["Root"])
async def read_root():
    return {"message": "HMU test"}


for router in auth_routers: app.include_router(router, tags=["Auth"], prefix="/auth")
#app.include_router(StationRouter, tags=["Station"], prefix="/station")
app.include_router(PatientInfoRouter, tags=["Patient Info"], prefix="/patient-info")
app.include_router(ExamSessionRouter, tags=["Exam Session"], prefix="/session")
#app.include_router(MessageRouter, tags=["Message"], prefix="/message")
app.include_router(ResultRouter, tags=["Result"], prefix="/result")
app.include_router(ExamWebSocketRouter, tags=["WebSocket Exam"], prefix="/ws/exam")
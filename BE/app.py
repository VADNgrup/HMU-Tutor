from fastapi import FastAPI, Depends
from fastapi.middleware.cors import CORSMiddleware
from routes.auth import routers as auth_routers
from routes.ocse import routers as ocse_routers
from routes.forum import routers as forum_routers
from routes.notebook import routers as notebook_routers
from routes.tutor import routers as tutor_routers
from routes.tutor.ws_tutor import router as tutor_routers
from routes.ocse.message import router as MessageRouter
from routes.ocse.api_result import router as ResultRouter
from routes.ocse.api_ws_exam import router as ExamWebSocketRouter
from auth.jwt_bearer import JWTBearer
from core.lifespan import manage_lifespan


app = FastAPI(lifespan=manage_lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # Change this to your frontend URL in production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

token_listener = JWTBearer()
@app.get("/", tags=["Root"])
async def read_root():
    return {"message": "HMU test"}


for router in auth_routers: app.include_router(router, tags=["Auth"], prefix="/auth")
for router in ocse_routers: app.include_router(router, tags=["OCSE"], prefix="/ocse")
for router in forum_routers: app.include_router(router, tags=["Forum"], prefix="/forum")
for router in notebook_routers: app.include_router(router, tags=["Notebook"], prefix="/notebook")
for router in tutor_routers: app.include_router(router, tags=["Tutor"], prefix="/tutor")

app.include_router(MessageRouter, tags=["Messages"], prefix="/messages")
#app.include_router(ResultRouter, tags=["Result"], prefix="/result")
app.include_router(ExamWebSocketRouter, tags=["WebSocket Exam"], prefix="/ws/exam")
app.include_router(tutor_routers, tags=["Tutor"], prefix="/ws/tutor")

app.include_router(MessageRouter, tags=["Messages"], prefix="/messages")
app.include_router(ResultRouter, tags=["Result"], prefix="/result")
app.include_router(ExamWebSocketRouter, tags=["WebSocket Exam"], prefix="/ws/exam")

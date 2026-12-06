from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from core.lifespan import manage_lifespan
from routes.auth.user import router as auth_router
from routes.interview_station import router as interview_station_router
from routes.media.api_media import router as media_router
from routes.patient_profile import router as patient_profile_router
from routes.rubric import router as rubric_router
from routes.session import router as session_router
from routes.station_bank import router as station_bank_router
from routes.theory_station import router as theory_station_router
from routes.video_checkpoint_station import router as video_checkpoint_station_router
from routes.clinical_3d_station import router as clinical_3d_station_router
from routes.station_library import router as station_library_router
from routes.osce_exam import router as osce_exam_router

app = FastAPI(lifespan=manage_lifespan)

origins = [
    "http://localhost:3000",
    "http://localhost:5173",
    "http://localhost:5174",
    "http://localhost:5175",
    "http://127.0.0.1:3000",
    "http://127.0.0.1:5173",
    "http://127.0.0.1:5174",
    "http://127.0.0.1:5175",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_origin_regex=r"^https?://.*",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/", tags=["Root"])
async def read_root():
    return {"message": "HMU test"}


@app.get("/health", tags=["Health"])
async def health_check():
    return {"status": "ok"}


app.include_router(auth_router, tags=["Auth"], prefix="/auth")
app.include_router(auth_router, tags=["Auth"], prefix="/api/v1/auth")
app.include_router(auth_router, tags=["Users"], prefix="/api/v1/users")
app.include_router(station_bank_router, tags=["Station Bank"], prefix="/station-banks")
app.include_router(theory_station_router, tags=["Theory Station"], prefix="/theory-stations")
app.include_router(video_checkpoint_station_router, tags=["Video Checkpoint Station"], prefix="/video-checkpoint-stations")
app.include_router(patient_profile_router, tags=["Patient Profile"], prefix="/patient-profiles")
app.include_router(interview_station_router, tags=["Interview Station"], prefix="/interview-stations")
app.include_router(rubric_router, tags=["Rubric"], prefix="/rubrics")
app.include_router(session_router, tags=["Session"], prefix="/sessions")
app.include_router(media_router, tags=["Media"], prefix="/media")
app.include_router(clinical_3d_station_router)
app.include_router(station_library_router, tags=["Station Library"], prefix="/station-library")
app.include_router(osce_exam_router, tags=["OSCE Exams"], prefix="/osce-exams")

import asyncio
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager, suppress
from core.config import settings
from routes.image_api import router as image_router
from routes.advisor_api import router as advisor_router
from core.database import close_db, init_db
from routes.auth.auth_api import router as auth_router
from routes.auth.user_api import router as user_router
from routes.auth.specialty_api import router as specialty_router
from routes.class_.class_api import router as class_router
from routes.class_.class_member import router as class_member_router
from routes.learning.profile_api import router as profile_router
from routes.learning.path_api import router as path_router 
from routes.clinical.assessment_session_api import router as assessment_session_router
from routes.clinical.mini_cex_api import router as mini_cex_router
from routes.clinical.cbd_api import router as cbd_router
from routes.clinical.execution_api import router as execution_router
from routes.clinical.medical_record_api import router as medical_record_router
from routes.clinical.case_cbd_config_api import router as case_cbd_config_router
from routes.clinical.case_minicex_config_api import router as case_minicex_config_router
from runtime.dependencies import shutdown_execution_runtime
from services.llm.dependencies import close_llm_client
from services.theory_test.sa_grading_service import get_model
from routes.theory_test.bank_api import router as theory_bank_router
from routes.theory_test.test_api import router as theory_test_router
from routes.theory_test.adaptive_api import router as adaptive_router
from routes.tutor.chat_api import router as tutor_chat_router
from services.theory_test.expiry_service import run_expiry_loop
from services.clinical.assessment_expiry_service import run_expiry_loop as run_assessment_expiry_loop
from routes.training.competency_framework_api import router as competency_framework_router
from routes.training.curriculum_api import router as curriculum_router
from routes.training.knowledge_topic_api import router as knowledge_topic_router
from services.learning.evidence_sync_service import run_evidence_sync_loop
from core.kafka import kafka_producer, kafka_consumer
from routes.learning.irt_config_api import router as irt_config_router
from routes.document_api import router as document_router
from routes.kg_api import router as kg_router
from routes.web_setting_api import admin_router as webcfg_admin_router, public_router as webcfg_public_router

async def _preload_sa_model():
    try:
        await asyncio.to_thread(get_model)
    except Exception as exc:
        print(f"[startup] Warning: could not preload SA grading model: {exc}")


@asynccontextmanager
async def lifespan(app: FastAPI):
    asyncio.create_task(_preload_sa_model())
    await init_db()
    await kafka_producer.start()
    await kafka_consumer.start()
    theory_expiry_task = asyncio.create_task(run_expiry_loop())
    assessment_expiry_task = asyncio.create_task(run_assessment_expiry_loop())
    evidence_sync_task = asyncio.create_task(run_evidence_sync_loop())
    try:
        yield
    finally:
        await kafka_consumer.stop()
        await kafka_producer.stop()
        theory_expiry_task.cancel()
        assessment_expiry_task.cancel()
        evidence_sync_task.cancel()
        with suppress(asyncio.CancelledError):
            await theory_expiry_task
        with suppress(asyncio.CancelledError):
            await assessment_expiry_task
        with suppress(asyncio.CancelledError):
            await evidence_sync_task
        await shutdown_execution_runtime()
        await close_llm_client()
        await close_db()

app = FastAPI(lifespan=lifespan)
app.include_router(image_router)
app.include_router(advisor_router)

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
app.include_router(specialty_router)
app.include_router(class_router)
app.include_router(class_member_router)
app.include_router(profile_router)
app.include_router(path_router)
app.include_router(assessment_session_router)
app.include_router(mini_cex_router)
app.include_router(cbd_router)
app.include_router(execution_router)
app.include_router(medical_record_router)
app.include_router(case_minicex_config_router)
app.include_router(case_cbd_config_router)
app.include_router(theory_bank_router)
app.include_router(theory_test_router)
app.include_router(adaptive_router)
app.include_router(tutor_chat_router)

app.include_router(competency_framework_router)
app.include_router(curriculum_router)
app.include_router(knowledge_topic_router)

app.include_router(irt_config_router)
app.include_router(document_router)
app.include_router(kg_router)
app.include_router(webcfg_admin_router)
app.include_router(webcfg_public_router)

@app.get("/", tags=["Root"])
async def read_root():
    return {"message": "HMUEDU"}

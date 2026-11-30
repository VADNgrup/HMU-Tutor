import secrets
import sys
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import patch

import httpx
import pytest
from beanie import init_beanie
from beanie.odm.utils.init import Initializer
from dotenv import dotenv_values, load_dotenv
from fastapi import FastAPI
from motor.motor_asyncio import AsyncIOMotorClient

APP = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(APP))
load_dotenv(APP / ".env", override=True)

from core import database
from models import (User, RefreshToken, LearningProfile, TheoryQuestion, TheoryTest,
                    TheoryTestSession, TrainingCompetencyFramework, TrainingKnowledgeTopic,
                    ClinicalCaseMiniCEXConfig, ClinicalCaseCBDConfig, KnowledgeDocument,
                    TrainingCurriculum, WebSetting)
from models.theory_test.adaptive_session import AdaptiveSession
from models.clinical.medical_record import ClinicalMedicalRecord
from models.clinical.assessment_session import ClinicalAssessmentSession
from models.clinical.assessment_result import ClinicalAssessmentResult
from models.clinical.assessment_interaction import ClinicalAssessmentInteraction
from routes.theory_test.test_api import router as theory_router
from routes.learning.profile_api import router as profile_router
from routes.learning.path_api import router as path_router
from routes.theory_test.adaptive_api import router as adaptive_router
from routes.clinical.assessment_session_api import router as clinical_router
from routes.clinical.cbd_api import router as cbd_router
from routes.clinical.mini_cex_api import router as minicex_router
from routes.clinical.execution_api import router as execution_router
from runtime import dependencies as clinical_runtime
from services.llm.dependencies import close_llm_client


def pytest_addoption(parser):
    for number in (1, 2, 3, 4, 5):
        parser.addoption(f"--run-resp-scenario{number}", action="store_true", default=False,
                         help=f"Run RESP scenario {number} against the real DB and keep its result.")


@pytest.fixture
def resp_api(request, monkeypatch):
    number = request.node.path.stem.rsplit("scenario", 1)[-1]
    if not request.config.getoption(f"--run-resp-scenario{number}"):
        pytest.skip(f"Use --run-resp-scenario{number} to write real assessments")
    monkeypatch.chdir(APP)
    return api_client


@asynccontextmanager
async def api_client():
    cfg = dotenv_values(APP / ".env")
    mongo = AsyncIOMotorClient(cfg["DATABASE_URL"], tz_aware=True, serverSelectionTimeoutMS=7000)
    db, token = mongo[cfg["DATABASE_NAME"]], None
    async def no_indexes(*args, **kwargs):
        pass
    try:
        with patch.object(Initializer, "init_indexes", new=no_indexes):
            await init_beanie(database=db, document_models=[User, RefreshToken, LearningProfile,
                TheoryQuestion, TheoryTest, TheoryTestSession, TrainingCompetencyFramework,
                TrainingKnowledgeTopic, ClinicalCaseMiniCEXConfig, ClinicalCaseCBDConfig, KnowledgeDocument,
                AdaptiveSession, TrainingCurriculum, WebSetting, ClinicalMedicalRecord,
                ClinicalAssessmentSession, ClinicalAssessmentResult, ClinicalAssessmentInteraction])
        user = await User.find_one({"email": "dangng235711@gmail.com"})
        assert user and user.is_active and user.specialty_code == "RESP"
        token = RefreshToken(token=secrets.token_urlsafe(32), user_id=user.id,
                             expires_at=datetime.now(timezone.utc) + timedelta(minutes=30))
        await token.insert()
        app = FastAPI()
        for router in (theory_router, profile_router, path_router, adaptive_router, clinical_router, cbd_router, minicex_router, execution_router):
            app.include_router(router)
        with patch.object(database, "database", db):
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app),
                base_url="https://resp.test", cookies={"session_id": token.token}) as api:
                yield api, db
    finally:
        try:
            await clinical_runtime.shutdown_execution_runtime()
            await close_llm_client()
            clinical_runtime._orchestrator = None
        finally:
            try:
                if token is not None and token.id is not None:
                    await RefreshToken.get_motor_collection().delete_one({"_id": token.id})
            finally:
                mongo.close()

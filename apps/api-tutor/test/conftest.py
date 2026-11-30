import secrets
import os
from uuid import uuid4
import sys
from contextlib import asynccontextmanager, nullcontext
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
from ci_environment import CI_MODE, TEST_EMAIL, configure

if CI_MODE:
    configure()
else:
    load_dotenv(APP / ".env", override=True)

if CI_MODE:
    from pydantic_settings import BaseSettings
    original_settings_init = BaseSettings.__init__

    def ci_settings_init(instance, *args, **kwargs):
        kwargs["_env_file"] = None
        original_settings_init(instance, *args, **kwargs)

    with patch.object(BaseSettings, "__init__", ci_settings_init):
        from core import database
else:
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


@pytest.hookimpl(hookwrapper=True)
def pytest_runtest_makereport(item, call):
    outcome = yield
    report = outcome.get_result()
    if report.when == "call":
        item._resp_call_passed = report.passed


@pytest.fixture
def resp_api(request, monkeypatch):
    number = request.node.path.stem.rsplit("scenario", 1)[-1]
    if not CI_MODE and not request.config.getoption(f"--run-resp-scenario{number}"):
        pytest.skip(f"Use --run-resp-scenario{number} to write real assessments")
    monkeypatch.chdir(APP)
    if not CI_MODE:
        yield api_client
        return

    from ci_mocks import ScenarioLLMProvider, install_sa_mock
    from services.llm import dependencies as llm_dependencies
    from services.llm.client import LLMClient
    from services.llm.config import get_llm_config
    from services.llm.structured_output import StructuredOutputParser
    from runtime.execution_manager import ExecutionManager
    provider = ScenarioLLMProvider()
    mock_clients = {
        name: LLMClient(provider, get_llm_config(), StructuredOutputParser())
        for name in ("default", "advisor_chat", "minicex_patient", "cbd_exam", "learning_path")
    }
    monkeypatch.setattr(llm_dependencies, "_llm_clients", mock_clients)
    monkeypatch.setattr(clinical_runtime, "_manager", ExecutionManager())
    monkeypatch.setattr(clinical_runtime, "_orchestrator", None)
    install_sa_mock(monkeypatch)

    blocked_requests = []
    async def reject_external_http(*args, **kwargs):
        blocked_requests.append(str(args[1].url))
        raise AssertionError("External HTTP is forbidden in CI scenarios")
    monkeypatch.setattr(httpx.AsyncHTTPTransport, "handle_async_request", reject_external_http)
    yield api_client
    assert not blocked_requests, f"Unexpected external HTTP: {blocked_requests}"
    assert not provider.unexpected, f"Unconfigured LLM mocks: {provider.unexpected}"
    if number in {"3", "4"} and getattr(request.node, "_resp_call_passed", False):
        required = {"cbd_competency", "cbd_form"} if number == "3" else {"minicex_competency", "minicex_form", "patient_stream", "ParsedActions"}
        assert required <= set(provider.calls), "Clinical scenario did not exercise the model boundary"


@asynccontextmanager
async def api_client():
    cfg = ({"DATABASE_URL": os.environ["TEST_DATABASE_URL"]} if CI_MODE else dotenv_values(APP / ".env"))
    database_name = "hmu_ci_" + uuid4().hex if CI_MODE else cfg["DATABASE_NAME"]
    mongo = AsyncIOMotorClient(cfg["DATABASE_URL"], tz_aware=True, serverSelectionTimeoutMS=7000)
    db, token = mongo[database_name], None
    async def no_indexes(*args, **kwargs):
        pass
    try:
        if CI_MODE:
            from bson import json_util
            seed = json_util.loads((APP / "test/data/ci/seed.json").read_text(encoding="utf-8"))
            assert database_name.startswith("hmu_ci_")
            for name, documents in seed["collections"].items():
                await db[name].insert_many(documents)
        with (nullcontext() if CI_MODE else patch.object(Initializer, "init_indexes", new=no_indexes)):
            await init_beanie(database=db, document_models=[User, RefreshToken, LearningProfile,
                TheoryQuestion, TheoryTest, TheoryTestSession, TrainingCompetencyFramework,
                TrainingKnowledgeTopic, ClinicalCaseMiniCEXConfig, ClinicalCaseCBDConfig, KnowledgeDocument,
                AdaptiveSession, TrainingCurriculum, WebSetting, ClinicalMedicalRecord,
                ClinicalAssessmentSession, ClinicalAssessmentResult, ClinicalAssessmentInteraction])
        user = await User.find_one({"email": TEST_EMAIL if CI_MODE else "dangng235711@gmail.com"})
        assert user and user.is_active and user.specialty_code == "RESP"
        token = RefreshToken(token=secrets.token_urlsafe(32), user_id=user.id,
                             expires_at=datetime.now(timezone.utc) + timedelta(minutes=30))
        await token.insert()
        app = FastAPI()
        for router in (theory_router, profile_router, path_router, adaptive_router, clinical_router, cbd_router, minicex_router, execution_router):
            app.include_router(router)
        with patch.object(database, "database", db), patch.object(database, "client", mongo):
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
                if CI_MODE:
                    assert database_name.startswith("hmu_ci_")
                    await mongo.drop_database(database_name)
                mongo.close()

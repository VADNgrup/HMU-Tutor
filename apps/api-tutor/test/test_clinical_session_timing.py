"""Creating clinical sessions accepts the merged global timing settings."""
import asyncio
from importlib import import_module
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import pytest
from beanie import PydanticObjectId

from models.clinical.assessment_session import ClinicalAssessmentSession
from models.clinical.medical_record import ClinicalMedicalRecord
from models.clinical.case_minicex_config import ClinicalCaseMiniCEXConfig, MiniCEXTimingPolicy
from models.clinical.case_cbd_config import ClinicalCaseCBDConfig, CBDTimingPolicy
from schemas.clinical.assessment_session import CASessionCreateRequest
from services import web_setting_service
from services.clinical.assessment_session_service import create_session


@pytest.mark.parametrize("kind,model,timing,setting,field,seconds", [
    ("MINI_CEX", ClinicalCaseMiniCEXConfig, MiniCEXTimingPolicy,
     "time_limit_seconds", "clinical_encounter_seconds", 1500),
    ("CBD", ClinicalCaseCBDConfig, CBDTimingPolicy,
     "total_time_limit_seconds", "case_discussion_seconds", 1800),
])
def test_create_session_with_global_timing(monkeypatch, kind, model, timing, setting, field, seconds):
    identifier = PydanticObjectId()
    collection = SimpleNamespace(update_one=AsyncMock(return_value=SimpleNamespace(matched_count=1)))
    config = model.model_construct(id=identifier, code="TIMING-TEST", version=1, status="PUBLISHED",
        medical_record_id=identifier, medical_record_version=1, timing=timing(), bank_revision=0)
    record = SimpleNamespace(id=identifier, version=1, is_active=True, bank_revision=0,
                             get_motor_collection=lambda: collection)
    module_name = "minicex" if kind == "MINI_CEX" else "cbd"
    config_service = import_module(f"services.clinical.case_{module_name}_config_service")
    monkeypatch.setattr(config_service, "get_by_id", AsyncMock(return_value=config))
    monkeypatch.setattr(config_service, "validate_config", AsyncMock())
    monkeypatch.setattr(model, "find_one", AsyncMock(return_value=None))
    monkeypatch.setattr(model, "get_motor_collection", Mock(return_value=collection))
    monkeypatch.setattr(ClinicalMedicalRecord, "get", AsyncMock(return_value=record))
    monkeypatch.setattr(ClinicalAssessmentSession, "get_motor_collection", Mock(return_value=collection))
    monkeypatch.setattr(ClinicalAssessmentSession, "insert", AsyncMock())
    monkeypatch.setattr(web_setting_service, "get_setting", AsyncMock(
        return_value={setting: seconds, "warning_seconds": 120}))
    request = CASessionCreateRequest(assessment_type=kind, learner_id=str(identifier),
                                    **{f"case_{module_name}_config_id": str(identifier)})

    session = asyncio.run(create_session(request=request, created_by=str(identifier)))

    assert session.assessment_type.value == kind
    assert getattr(session.timing_policy, field) == seconds
    assert session.timing_policy.self_assessment_seconds == timing().self_assessment_seconds
    assert config.timing == timing()  # The source case configuration is preserved.
    ClinicalAssessmentSession.insert.assert_awaited_once()

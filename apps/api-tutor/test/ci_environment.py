"""Configuration for isolated CI scenarios; never load application .env files."""
import os
from urllib.parse import urlparse

CI_MODE = os.environ.get("HMU_TEST_MODE") == "ci"
TEST_EMAIL = "resp-ci@example.invalid"


def configure():
    uri = os.environ.get("TEST_DATABASE_URL", "mongodb://127.0.0.1:27017")
    parsed = urlparse(uri)
    if parsed.scheme != "mongodb" or parsed.hostname not in {"127.0.0.1", "localhost", "::1"}:
        raise RuntimeError("CI MongoDB must be a local, disposable instance")
    os.environ.update({
        "TEST_DATABASE_URL": uri, 
        "DATABASE_URL": uri, 
        "DATABASE_NAME": "hmu_ci_bootstrap",
        "SECRET_KEY": "ci-only-not-a-production-secret", 
        "BCRYPT_ROUNDS": "4",
        "SESSION_COOKIE_NAME": "session_id", 
        "SESSION_EXPIRE_HOURS": "1",
        "GOOGLE_CLIENT_ID": "ci", 
        "GOOGLE_CLIENT_SECRET": "ci",
        "GOOGLE_REDIRECT_URI": "https://resp.test/callback",
        "LLM_MODEL": "ci-mock", 
        "LLM_BASE_URL": "http://127.0.0.1:1/v1", 
        "LLM_API_KEY": "ci-unused",
        "LLM_TIMEOUT_SECONDS": "5", 
        "LLM_MAX_RETRIES": "0", 
        "LLM_MAX_CONCURRENCY": "1",
        "LLM_CONTEXT_WINDOW": "65536", 
        "LLM_DEFAULT_MAX_TOKENS": "4096", 
        "LLM_DEFAULT_TEMPERATURE": "0",
        "LLM_SUPPORTS_STREAMING": "true", 
        "LLM_SUPPORTS_TOOLS": "false",
        "LLM_SUPPORTS_JSON_OBJECT": "true", 
        "LLM_SUPPORTS_JSON_SCHEMA": "true",
        "MINIO_ENDPOINT": "", 
        "MINIO_ROOT_USER": "", 
        "MINIO_ROOT_PASSWORD": "", 
        "MINIO_BUCKET": "",
        "NEO4J_URI": "", 
        "NEO4J_USER": "", 
        "NEO4J_PASSWORD": "",
        "KAFKA_BOOTSTRAP_SERVERS": "127.0.0.1:1", 
        "ADVISOR_API_URL": "http://127.0.0.1:1",
        "ALLOWED_ORIGINS": "https://resp.test", 
        "DEBUG": "false",
    })
    return uri

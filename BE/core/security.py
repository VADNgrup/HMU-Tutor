import uuid
from datetime import datetime, timedelta, timezone
from core.config import settings

def generate_session_token() -> str:
    return str(uuid.uuid4())

def get_session_expiry() -> datetime:
    return datetime.now(timezone.utc) + timedelta(hours=settings.SESSION_EXPIRE_HOURS)

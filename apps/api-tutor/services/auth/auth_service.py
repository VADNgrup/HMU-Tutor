import httpx

from core.config import settings
from core.security import generate_session_token, get_session_expiry
from models import RefreshToken, User, UserRole
from services.learning.profile_service import auto_create_profile

async def process_sso_callback(db, code: str) -> tuple[User, str]:
    async with httpx.AsyncClient() as client:
        token_resp = await client.post("https://oauth2.googleapis.com/token", data={
            "code": code,
            "client_id": settings.GOOGLE_CLIENT_ID,
            "client_secret": settings.GOOGLE_CLIENT_SECRET,
            "redirect_uri": settings.GOOGLE_REDIRECT_URI,
            "grant_type": "authorization_code",
        })
        token_data = token_resp.json()
        if "access_token" not in token_data:
            raise ValueError("Failed to exchange code")

        user_resp = await client.get("https://www.googleapis.com/oauth2/v2/userinfo", headers={
            "Authorization": f"Bearer {token_data['access_token']}"
        })
        google_info = user_resp.json()

    user = await User.find_one(User.google_sub == google_info["id"])

    if not user:
        user = User(
            email=google_info["email"],
            full_name=google_info["name"],
            google_sub=google_info["id"],
            avatar_url=google_info.get("picture"),
            role=UserRole.RESIDENT,
        )
        await user.insert()
        await auto_create_profile(user.id, db)

    session_token = generate_session_token()
    new_token = RefreshToken(
        token=session_token,
        user_id=user.id,
        expires_at=get_session_expiry(),
    )
    await new_token.insert()

    return user, session_token


def hash_password(password: str) -> str:
    import hashlib, os
    salt = os.urandom(16).hex()
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 100_000).hex()
    return f"pbkdf2_sha256${salt}${dk}"


def verify_password(password: str, stored_hash: str) -> bool:
    import hashlib, hmac
    parts = stored_hash.split("$")
    if len(parts) != 3 or parts[0] != "pbkdf2_sha256":
        return False
    _, salt, expected = parts
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 100_000).hex()
    return hmac.compare_digest(dk, expected)


async def authenticate_with_password(db, identifier: str, password: str) -> tuple[User, str]:
    ident = identifier.strip()
    user = await User.find_one({"$or": [{"username": ident}, {"email": ident}]})
    if not user or not user.password_hash:
        raise ValueError("Tài khoản hoặc mật khẩu không chính xác")
    if not user.is_active:
        raise ValueError("Tài khoản đã bị vô hiệu hóa")

    if not verify_password(password, user.password_hash):
        raise ValueError("Tài khoản hoặc mật khẩu không chính xác")

    session_token = generate_session_token()
    new_token = RefreshToken(
        token=session_token,
        user_id=user.id,
        expires_at=get_session_expiry(),
    )
    await new_token.insert()
    return user, session_token


async def revoke_session(db, token_str: str):
    token_record = await RefreshToken.find_one(RefreshToken.token == token_str)
    if token_record:
        token_record.is_revoked = True
        await token_record.save()

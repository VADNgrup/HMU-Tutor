from datetime import datetime
from typing import Callable, List, Optional
from fastapi import HTTPException, Depends, Request
from auth.jwt_bearer import JWTBearer
from auth.jwt_handler import decode_jwt
from .storage import MemoryStorage
from helpers import UserHelper
import inspect

storage = MemoryStorage()
user_helper = UserHelper()


def get_current_user_id(token: str = Depends(JWTBearer())) -> str:
    payload = decode_jwt(token)
    return payload.get("user_id")


async def rule_bypass_admin(user_id: str, request: Request) -> Optional[bool]:
    user = await user_helper.get_by_username(user_id)
    role = getattr(user, "role", None)
    if role == "admin":
        return False
    return None


async def rule_cooldown(
    user_id: str, request: Request, action: str, cooldown_seconds: int = 3
) -> Optional[bool]:
    now = datetime.utcnow().timestamp()
    cache_key = f"cooldown:{action}:{user_id}"

    last_action_time = await storage.get(cache_key)

    if last_action_time:
        time_passed = now - last_action_time
        if time_passed < cooldown_seconds:
            return True

    await storage.set(cache_key, now, ttl=cooldown_seconds + 1)
    return None


async def rate_limit_rule(
    user_id: str,
    request: Request,
    action: str = "default",
    limit: int = 10,
    window: int = 60,
) -> Optional[bool]:
    now = datetime.utcnow().timestamp()
    cache_key = f"limit:{action}:{user_id}"

    timestamps = await storage.get(cache_key) or []

    valid_timestamps = [ts for ts in timestamps if now - ts < window]

    if len(valid_timestamps) >= limit:
        return True

    valid_timestamps.append(now)
    await storage.set(cache_key, valid_timestamps, ttl=window + 1)

    return None


class ActionThrottler:
    def __init__(self, rules: List[Callable]):
        self.rules = rules

    async def __call__(
        self, request: Request, user_id: str = Depends(get_current_user_id)
    ) -> str:
        for rule in self.rules:
            sig = inspect.signature(rule)
            if "request" in sig.parameters:
                result = await rule(user_id, request)
            else:
                result = await rule(user_id)

            if result is False:
                return user_id

            if result is True:
                raise HTTPException(
                    status_code=429,
                    detail="Bạn đang thao tác quá nhanh.",
                    headers={"Retry-After": "..."},
                )

        return user_id


def create_throttler(
    cooldown_seconds: int = 0,
    limit_count: int = 0,
    limit_window: int = 0,
    action_name: str = "default",
    bypass_admin: bool = True,
):
    rules = []

    if bypass_admin:
        rules.append(rule_bypass_admin)

    if cooldown_seconds > 0:
        async def cooldown_rule(uid, request: Request):
            return await rule_cooldown(
                uid, request, action=action_name, cooldown_seconds=cooldown_seconds
            )
        rules.append(cooldown_rule)

    if limit_count > 0 and limit_window > 0:
        async def limit_rule(uid, request: Request):
            return await rate_limit_rule(
                uid, request, action=action_name, limit=limit_count, window=limit_window
            )
        rules.append(limit_rule)

    return ActionThrottler(rules=rules)


vote_throttler = create_throttler(
    cooldown_seconds=3,
    limit_count=20,
    limit_window=60,
    action_name="vote",
)

post_create_throttler = create_throttler(
    limit_count=5,
    limit_window=60,
    action_name="create_post",
)

comment_throttler = create_throttler(
    cooldown_seconds=3,
    limit_count=10,
    limit_window=60,
    action_name="comment",
)

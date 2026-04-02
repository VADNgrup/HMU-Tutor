# app/core/rate_limiter/storage.py
import time
from abc import ABC, abstractmethod
from typing import Optional, Dict, Any, Tuple


class BaseStorage(ABC):
    @abstractmethod
    async def get(self, key: str) -> Optional[Any]:
        """Lấy dữ liệu đã lưu, trả None nếu hết hạn/không có"""
        pass

    @abstractmethod
    async def set(self, key: str, value: Any, ttl: int):
        """Lưu dữ liệu kèm TTL giây"""
        pass


class MemoryStorage(BaseStorage):
    """In-Memory"""

    def __init__(self):
        # key -> (value, expires_at)
        self._cache: Dict[str, Tuple[Any, float]] = {}

    async def get(self, key: str) -> Optional[Any]:
        item = self._cache.get(key)
        if not item:
            return None
        value, expires_at = item
        if expires_at < time.time():
            self._cache.pop(key, None)
            return None
        return value

    async def set(self, key: str, value: Any, ttl: int):
        expires_at = time.time() + ttl
        self._cache[key] = (value, expires_at)


class RedisStorage(BaseStorage):
    """Redis"""

    def __init__(self, redis_client):
        self.redis = redis_client

    async def get(self, key: str) -> Optional[Any]:
        return None

    async def set(self, key: str, value: Any, ttl: int):
        pass

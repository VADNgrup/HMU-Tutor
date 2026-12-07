from abc import ABC, abstractmethod
from typing import Any, Dict, List, Optional

from beanie import PydanticObjectId

from models.enums import StationType
from models.result import BaseResult
from models.station_attempt import StationAttempt


class StationTypeHandler(ABC):
    station_type: StationType

    async def resolve_station(self, attempt: StationAttempt):
        from service.exam.station_snapshot import resolve_station
        return await resolve_station(attempt, self)

    @abstractmethod
    async def sample_stations(self, station_bank_ids: List[PydanticObjectId], count: int) -> List[Any]:
        ...

    @abstractmethod
    def attempt_snapshot(self, station: Any) -> Dict[str, Any]:
        ...

    @abstractmethod
    def max_score(self, station: Any) -> float:
        ...

    @abstractmethod
    async def get_station(self, station_id: PydanticObjectId) -> Any:
        ...

    @abstractmethod
    async def to_exam_view(self, station: Any) -> Any:
        ...

    async def on_activate(self, attempt: StationAttempt, station: Any) -> None:
        return None

    async def save_draft(self, attempt: StationAttempt, station: Any, payload: Dict[str, Any]) -> None:
        return None

    @abstractmethod
    async def grade_submission(self, attempt: StationAttempt, station: Any, payload: Dict[str, Any]) -> BaseResult:
        ...

    @abstractmethod
    def result_score(self, result: BaseResult) -> Optional[float]:
        ...

    @abstractmethod
    async def build_grading_payload(self, attempt: StationAttempt, station: Any, result: BaseResult) -> Any:
        ...

    @abstractmethod
    async def grade_batch(self, payloads: List[Any]) -> List[Any]:
        ...

    @abstractmethod
    async def apply_grade(self, attempt_grade: Any) -> float:
        ...

    @abstractmethod
    async def to_result_view(
        self, attempt: StationAttempt, station: Any, result: Optional[BaseResult]
    ) -> Any:
        ...

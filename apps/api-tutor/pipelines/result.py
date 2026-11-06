from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Generic, TypeVar

T = TypeVar("T")

@dataclass
class StepResult(Generic[T]):
    name: str
    value: T
    duration_ms: int
    metadata: dict[str, Any] = field(default_factory=dict)

@ dataclass
class PipelineResult:
    pipeline_name: str
    public_output: dict[str, Any] = field(default_factory=dict)
    private_output: dict[str, Any] = field(default_factory=dict)
    steps: list[StepResult[Any]] = field(default_factory=list)
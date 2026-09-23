from __future__ import annotations
import re
import unicodedata
from collections.abc import Callable, Sequence
from typing import TypeVar
from core.context import UnifiedContext
from core.stream_bus import StreamBus
from models.clinical.enums import InteractionActor, InteractionType
from pipelines import run_step, BasePipeline, PipelineState, PipelineResult
from .contracts import ClinicalLookupOutput, ClinicalLookupStatus, ClinicalLookupType, InvestigationView, PhysicalExaminationView

T = TypeVar("T")

def normalize_term(value: str) -> str:
    value = unicodedata.normalize("NFKD", value.casefold().strip())
    value = "".join(char for char in value if not unicodedata.combining(char))
    value = value.replace("đ", "d")
    value = re.sub(r"[^\w\s]", " ", value)
    return re.sub(r"\s+", " ", value).strip()

def find_matches(requested: str, items: Sequence[T], get_name: Callable[[T], str]) -> list[T]:
    normalized_request = normalize_term(requested)
    if not normalized_request:
        return []

    named_items = [
        (item, normalize_term(get_name(item)))
        for item in items
        if normalize_term(get_name(item))
    ]

    exact = [
        item
        for item, normalized_name in named_items
        if normalized_name == normalized_request
    ]

    if exact:
        return exact

    return [
        item
        for item, normalized_name in named_items
        if normalized_request in normalized_name
        or normalized_name in normalized_request
    ]


class PhysicalExamPipeline(BasePipeline):
    name = "mini_cex_physical_exam_lookup"

    def __init__(self,examinations: Sequence[PhysicalExaminationView]) -> None:
        self._examinations = tuple(examinations)

    async def run(self, context: UnifiedContext, stream: StreamBus) -> PipelineResult:
        state = PipelineState()

        async def lookup() -> ClinicalLookupOutput:
            requested = context.user_message or ""
            matches = find_matches(requested, self._examinations, lambda item: item.examination)

            if not matches:
                return ClinicalLookupOutput(
                    status=ClinicalLookupStatus.NOT_FOUND,
                    content="Không có dữ liệu khám phù hợp với yêu cầu này.",
                    requested_term=requested,
                    result_type=ClinicalLookupType.PHYSICAL_EXAM,
                )

            if len(matches) > 1:
                return ClinicalLookupOutput(
                    status=ClinicalLookupStatus.AMBIGUOUS,
                    content=(
                        "Yêu cầu khám chưa đủ cụ thể. "
                        "Vui lòng nêu rõ nội dung cần khám."
                    ),
                    requested_term=requested,
                    result_type=ClinicalLookupType.PHYSICAL_EXAM,
                )

            matched = matches[0]
            return ClinicalLookupOutput(
                status=ClinicalLookupStatus.MATCHED,
                content=matched.finding,
                requested_term=requested,
                matched_term=matched.examination,
                result_type=ClinicalLookupType.PHYSICAL_EXAM,
            )

        output = await run_step(
            name="physical_exam_lookup",
            operation=lookup,
            stream=stream,
            state=state,
            source=self.name,
        )

        matched_critical = next(
            (
                item.critical
                for item in self._examinations
                if output.matched_term == item.examination
            ),
            False,
        )

        return PipelineResult(
            pipeline_name=self.name,
            public_output={
                "actor": InteractionActor.SYSTEM.value,
                "interaction_type": InteractionType.PHYSICAL_EXAM.value,
                **output.model_dump(mode="json"),
            },
            private_output={"critical_finding": matched_critical},
            steps=state.steps,
        )

class InvestigationPipeline(BasePipeline):
    name = "mini_cex_investigation_lookup"

    def __init__(self, investigations: Sequence[InvestigationView]) -> None:
        self._investigations = tuple(investigations)

    async def run(self, context: UnifiedContext, stream: StreamBus) -> PipelineResult:
        state = PipelineState()

        async def lookup() -> ClinicalLookupOutput:
            requested = context.user_message or ""
            available = [
                item
                for item in self._investigations
                if item.available_on_request
            ]
            matches = find_matches(requested, available, lambda item: item.name)

            if not matches:
                return ClinicalLookupOutput(
                    status=ClinicalLookupStatus.NOT_FOUND,
                    content=(
                        "Không có kết quả cận lâm sàng phù hợp "
                        "được cung cấp trong ca này."
                    ),
                    requested_term=requested,
                    result_type=ClinicalLookupType.INVESTIGATION,
                )

            if len(matches) > 1:
                return ClinicalLookupOutput(
                    status=ClinicalLookupStatus.AMBIGUOUS,
                    content=(
                        "Yêu cầu chưa đủ cụ thể. "
                        "Vui lòng nêu rõ cận lâm sàng cần xem."
                    ),
                    requested_term=requested,
                    result_type=ClinicalLookupType.INVESTIGATION,
                )

            matched = matches[0]
            return ClinicalLookupOutput(
                status=ClinicalLookupStatus.MATCHED,
                content=matched.result,
                requested_term=requested,
                matched_term=matched.name,
                result_type=ClinicalLookupType.INVESTIGATION,
            )

        output = await run_step(
            name="investigation_lookup",
            operation=lookup,
            stream=stream,
            state=state,
            source=self.name,
        )

        return PipelineResult(
            pipeline_name=self.name,
            public_output={
                "actor": InteractionActor.SYSTEM.value,
                "interaction_type": InteractionType.CLINICAL_ACTION.value,
                **output.model_dump(mode="json"),
            },
            steps=state.steps,
        )

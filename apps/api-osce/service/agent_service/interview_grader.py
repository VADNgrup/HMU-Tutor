import math
from collections import Counter
from typing import List, Optional, Tuple

from fastapi import HTTPException
from pydantic import ValidationError

from schemas.agent_grading import InterviewGradingResult
from schemas.interview_grading import InterviewGradingPayload
from service.agent_service import prompts
from service.agent_service.llm_client import LLMClient


class InterviewGrader:
    def __init__(self):
        self.client = LLMClient()

    async def grade(self, payloads: List[InterviewGradingPayload]) -> InterviewGradingResult:
        if not payloads:
            return InterviewGradingResult(attempts=[])

        errors, result = await self._attempt(payloads)
        if errors:
            errors, result = await self._attempt(payloads, previous_errors=errors)
        if errors:
            raise HTTPException(status_code=502, detail=f"Model grading invalid after retry: {errors}")

        return result

    async def _attempt(
        self, payloads: List[InterviewGradingPayload], previous_errors: Optional[List[str]] = None
    ) -> Tuple[List[str], Optional[InterviewGradingResult]]:
        context = prompts.format_interview_grading_context(payloads)
        if previous_errors:
            context += "\n\nLẦN TRẢ LỜI TRƯỚC BỊ LỖI, PHẢI SỬA ĐÚNG: " + "; ".join(previous_errors)

        raw_response = await self.client.generate_json_completion(
            messages=[
                {"role": "system", "content": prompts.INTERVIEW_GRADING_SYSTEM_PROMPT},
                {"role": "user", "content": context},
            ],
        )

        try:
            result = InterviewGradingResult.model_validate(raw_response)
        except ValidationError as e:
            return [f"invalid JSON shape: {e}"], None

        errors = self._find_errors(result, payloads)
        if errors:
            return errors, None
        return [], self._sort_result(result, payloads)

    def _find_errors(self, result: InterviewGradingResult, payloads: List[InterviewGradingPayload]) -> List[str]:
        errors: List[str] = []

        expected_by_attempt = {p.attempt_id: {r.ref_id for r in p.rubrics} for p in payloads}
        actual_by_attempt = {a.attempt_id: {item.ref_id for item in a.items} for a in result.attempts}
        attempt_counts = Counter(a.attempt_id for a in result.attempts)

        duplicate_attempts = [attempt_id for attempt_id, count in attempt_counts.items() if count > 1]
        if duplicate_attempts:
            errors.append(f"duplicate attempt_id: {sorted(map(str, duplicate_attempts))}")

        missing_attempts = set(expected_by_attempt) - set(actual_by_attempt)
        extra_attempts = set(actual_by_attempt) - set(expected_by_attempt)
        if missing_attempts:
            errors.append(f"missing attempt_id: {sorted(map(str, missing_attempts))}")
        if extra_attempts:
            errors.append(f"unexpected attempt_id: {sorted(map(str, extra_attempts))}")

        payload_by_attempt = {payload.attempt_id: payload for payload in payloads}
        for attempt_grade in result.attempts:
            payload = payload_by_attempt.get(attempt_grade.attempt_id)
            if not payload:
                continue
            attempt_id = attempt_grade.attempt_id
            expected_refs = expected_by_attempt[attempt_id]
            actual_refs = {item.ref_id for item in attempt_grade.items}
            ref_counts = Counter(item.ref_id for item in attempt_grade.items)
            duplicate_refs = [ref_id for ref_id, count in ref_counts.items() if count > 1]
            if duplicate_refs:
                errors.append(
                    f"attempt {attempt_id} duplicate ref_id: {sorted(map(str, duplicate_refs))}"
                )
            missing_refs = expected_refs - actual_refs
            extra_refs = actual_refs - expected_refs
            if missing_refs:
                errors.append(f"attempt {attempt_id} missing ref_id: {sorted(map(str, missing_refs))}")
            if extra_refs:
                errors.append(f"attempt {attempt_id} unexpected ref_id: {sorted(map(str, extra_refs))}")

            rubrics_by_ref = {rubric.ref_id: rubric for rubric in payload.rubrics}
            for item in attempt_grade.items:
                rubric = rubrics_by_ref.get(item.ref_id)
                if not rubric:
                    continue
                if not math.isfinite(item.awarded_score):
                    errors.append(f"attempt {attempt_id} ref_id {item.ref_id} score must be finite")
                    continue
                valid_score = any(
                    level.min_score <= item.awarded_score <= level.max_score
                    for level in rubric.levels
                )
                if not valid_score:
                    errors.append(
                        f"attempt {attempt_id} ref_id {item.ref_id} score "
                        f"{item.awarded_score} is outside rubric levels"
                    )

        return errors

    @staticmethod
    def _sort_result(
        result: InterviewGradingResult, payloads: List[InterviewGradingPayload]
    ) -> InterviewGradingResult:
        attempts_by_id = {attempt.attempt_id: attempt for attempt in result.attempts}
        sorted_attempts = []
        for payload in payloads:
            attempt = attempts_by_id[payload.attempt_id]
            items_by_ref = {item.ref_id: item for item in attempt.items}
            attempt.items = [items_by_ref[rubric.ref_id] for rubric in payload.rubrics]
            sorted_attempts.append(attempt)
        result.attempts = sorted_attempts
        return result

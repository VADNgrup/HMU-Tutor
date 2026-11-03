from typing import List, Optional, Tuple

from fastapi import HTTPException
from pydantic import ValidationError

from schemas.agent_grading import TheoryGradingResult
from schemas.theory_station import TheoryGradingPayload
from service.agent_service import prompts
from service.agent_service.llm_client import LLMClient


class TheoryGrader:
    def __init__(self):
        self.client = LLMClient()

    async def grade(self, payloads: List[TheoryGradingPayload]) -> TheoryGradingResult:
        if not payloads:
            return TheoryGradingResult(attempts=[])

        errors, result = await self._attempt(payloads)
        if errors:
            errors, result = await self._attempt(payloads, previous_errors=errors)
        if errors:
            raise HTTPException(status_code=502, detail=f"Model grading invalid after retry: {errors}")

        return result

    async def _attempt(
        self, payloads: List[TheoryGradingPayload], previous_errors: Optional[List[str]] = None
    ) -> Tuple[List[str], Optional[TheoryGradingResult]]:
        context = prompts.format_theory_context(payloads)
        if previous_errors:
            context += "\n\nLẦN TRẢ LỜI TRƯỚC BỊ LỖI, PHẢI SỬA ĐÚNG: " + "; ".join(previous_errors)

        raw_response = await self.client.generate_json_completion(
            messages=[
                {"role": "system", "content": prompts.THEORY_GRADING_SYSTEM_PROMPT},
                {"role": "user", "content": context},
            ],
        )

        try:
            result = TheoryGradingResult.model_validate(raw_response)
        except ValidationError as e:
            return [f"invalid JSON shape: {e}"], None

        errors = self._find_errors(result, payloads)
        return errors, (result if not errors else None)

    def _find_errors(self, result: TheoryGradingResult, payloads: List[TheoryGradingPayload]) -> List[str]:
        errors: List[str] = []

        expected_by_attempt = {p.attempt_id: {item.ref_id for item in p.items} for p in payloads}
        actual_by_attempt = {a.attempt_id: {item.ref_id for item in a.items} for a in result.attempts}

        missing_attempts = set(expected_by_attempt) - set(actual_by_attempt)
        extra_attempts = set(actual_by_attempt) - set(expected_by_attempt)
        if missing_attempts:
            errors.append(f"missing attempt_id: {sorted(map(str, missing_attempts))}")
        if extra_attempts:
            errors.append(f"unexpected attempt_id: {sorted(map(str, extra_attempts))}")

        for attempt_id, expected_refs in expected_by_attempt.items():
            actual_refs = actual_by_attempt.get(attempt_id)
            if actual_refs is None:
                continue
            missing_refs = expected_refs - actual_refs
            extra_refs = actual_refs - expected_refs
            if missing_refs:
                errors.append(f"attempt {attempt_id} missing ref_id: {sorted(map(str, missing_refs))}")
            if extra_refs:
                errors.append(f"attempt {attempt_id} unexpected ref_id: {sorted(map(str, extra_refs))}")

        return errors

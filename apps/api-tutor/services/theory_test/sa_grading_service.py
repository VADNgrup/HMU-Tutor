import asyncio
from functools import lru_cache
from math import isclose
from sentence_transformers import SentenceTransformer, util
from schemas.theory_test.sa_grading import (
    SAAnswerPointResult, SAGradingRequest, SAGradingResponse,
)

MODEL_NAME = "sentence-transformers/paraphrase-multilingual-mpnet-base-v2"
LEVEL_THRESHOLDS = (0.5, 0.7, 0.85)


@lru_cache(maxsize=1)
def get_model() -> SentenceTransformer:
    return SentenceTransformer(MODEL_NAME)

def _grade_answer(request: SAGradingRequest) -> SAGradingResponse:
    empty = not request.student_answer.strip()
    similarities = []
    if not empty:
        references = [text for point in request.answer_points for text in point.accepted_answer]
        vectors = get_model().encode(
            [request.student_answer, *references], convert_to_tensor=True,
        )
        similarities = util.cos_sim(vectors[0], vectors[1:])[0].tolist()

    results = []
    offset = 0
    weighted_similarity = 0.0
    for point in request.answer_points:
        end = offset + len(point.accepted_answer)
        similarity = max(0.0, min(1.0, max(similarities[offset:end]))) if not empty else 0.0
        weighted_similarity += similarity * point.weight
        results.append(SAAnswerPointResult(similarity=round(similarity, 4)))
        offset = end

    similarity = weighted_similarity / sum(point.weight for point in request.answer_points)
    return SAGradingResponse(
        level=1 + sum(
            similarity >= threshold or isclose(similarity, threshold, rel_tol=0, abs_tol=1e-12)
            for threshold in LEVEL_THRESHOLDS
        ),
        similarity=round(similarity, 4),
        status="empty" if empty else "model_graded",
        answer_points=results,
    )

async def grade_answer(request: SAGradingRequest) -> SAGradingResponse:
    return await asyncio.to_thread(_grade_answer, request)

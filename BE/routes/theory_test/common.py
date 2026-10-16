from fastapi import HTTPException

from services.theory_test.errors import TheoryError
def theory_http_error(error: TheoryError) -> HTTPException:
    return HTTPException(status_code=error.status_code, detail=str(error))

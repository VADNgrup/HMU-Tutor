from fastapi import APIRouter, Body, Depends, HTTPException
from typing import List
from beanie import PydanticObjectId

from auth.jwt_bearer import JWTBearer
from helpers.osce.helper_station_result import StationResultHelper
from helpers.osce.helper_exam_result import ExamResultHelper
from service.OSCE.ResultService import ResultService
from schemas.osce.exam_result import ExamResultResponse

examResultHelper = ExamResultHelper()
stationResultHelper = StationResultHelper()
resultService = ResultService()
router = APIRouter()

@router.get("/exam_result", response_model=List[ExamResultResponse], dependencies=[Depends(JWTBearer())])
async def get_all_exam_results(token: str = Depends(JWTBearer())):
    user, is_admin = await resultService.authorize_result_access(token)
    exam_result_list = []
    if is_admin == False:
        exam_result_list = await examResultHelper.get_all_by_userid(user.id)
    else:
        exam_result_list = await examResultHelper.get_all()

    if not exam_result_list:
        raise HTTPException(status_code=403, detail="Exam result not found")
    return exam_result_list

@router.get("/exam_result/{session_id}", dependencies=[Depends(JWTBearer())])
async def get_exam_result(session_id: PydanticObjectId, token: str = Depends(JWTBearer())):
    await resultService.authorize_result_access(token, session_id)

    exam_results = await resultService.retrieve_exam_result(session_id)
    if not exam_results:
        raise HTTPException(status_code=404, detail="Session result not found")
    return exam_results

@router.get("/exam_result/{session_id}/station/{station_id}", dependencies=[Depends(JWTBearer())])
async def get_station_result(session_id: PydanticObjectId, station_id: PydanticObjectId, token: str = Depends(JWTBearer())):
    await resultService.authorize_result_access(token, session_id)

    exam_results = await stationResultHelper.retrieve_station_result(session_id, station_id)
    if not exam_results:
        raise HTTPException(status_code=404, detail="Station result not found")
    return exam_results

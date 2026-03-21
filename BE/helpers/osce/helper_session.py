from models.osce.exam_session import ExamSession
from helpers.osce._beanie_base import BeanieBaseHelper

class SessionHelper(BeanieBaseHelper[ExamSession]):
    def __init__(self):
        super().__init__(ExamSession)

    

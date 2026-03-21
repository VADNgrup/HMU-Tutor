from helpers._mongo_base import BeanieBaseHelper
from models.osce.exam_station import ExamStation

class ExamStationHelper(BeanieBaseHelper[ExamStation]):
    def __init__(self):
        super().__init__(ExamStation)
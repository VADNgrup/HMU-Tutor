from ._mongo_base import BeanieBaseHelper
from models.patient_profile import PatientProfile


class PatientProfileHelper(BeanieBaseHelper[PatientProfile]):
    def __init__(self):
        super().__init__(PatientProfile)

from . import api_session, api_patient_info

routers = [api_session.router, api_patient_info.router]
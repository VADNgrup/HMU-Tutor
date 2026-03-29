from . import api_session, api_patient_info, api_result

routers = [api_session.router, api_patient_info.router, api_result.router]
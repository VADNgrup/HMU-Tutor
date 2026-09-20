from enum import Enum

class AssessmentType(str, Enum):
    MINI_CEX = "MINI_CEX"
    CBD = "CBD"
    DOPS = "DOPS"

class AssessmentMode(str, Enum):
    AI_SIMULATION = "AI_SIMULATION"  # AI đóng vai bệnh nhân và assessor
    HUMAN = "HUMAN"                  # Giảng viên trực tiếp lượng giá
    HYBRID = "HYBRID"                # AI hỗ trợ, giảng viên giám sát

class SessionStatus(str, Enum):
    DRAFT = "DRAFT"                  # Phiên mới tạo, chưa sẵn sàng
    IN_PROGRESS = "IN_PROGRESS"      # Đang thực hiện lượng giá
    PAUSED = "PAUSED"                # Tạm dừng
    AWAITING_REVIEW = "AWAITING_REVIEW"  # Chờ giảng viên nhận xét
    COMPLETED = "COMPLETED"          # Đã chốt kết quả
    CANCELLED = "CANCELLED"          # Đã hủy

class AssessmentPhase(str, Enum):
    PREPARATION = "PREPARATION"
    CLINICAL_ENCOUNTER = "CLINICAL_ENCOUNTER"
    CASE_PRESENTATION = "CASE_PRESENTATION"
    SELF_ASSESSMENT = "SELF_ASSESSMENT"
    FEEDBACK = "FEEDBACK"
    ACTION_PLAN = "ACTION_PLAN"
    DOCUMENTATION = "DOCUMENTATION"
    TEACHER_REVIEW = "TEACHER_REVIEW"
    COMPLETED = "COMPLETED"

class InteractionActor(str, Enum):
    LEARNER = "LEARNER"
    AI_PATIENT = "AI_PATIENT"
    AI_ASSESSOR = "AI_ASSESSOR"
    TEACHER = "TEACHER"
    SYSTEM = "SYSTEM"

class InteractionType(str, Enum):
    MESSAGE = "MESSAGE"                    # Hội thoại thông thường
    CLINICAL_ACTION = "CLINICAL_ACTION"    # Hành động khám
    PHYSICAL_EXAM = "PHYSICAL_EXAM"        # Yêu cầu khám thực thể
    CASE_PRESENTATION = "CASE_PRESENTATION"
    REASONING_ANSWER = "REASONING_ANSWER"
    SELF_ASSESSMENT = "SELF_ASSESSMENT"
    FEEDBACK = "FEEDBACK"
    ACTION_PLAN = "ACTION_PLAN"
    REFLECTION = "REFLECTION"

class ResultStatus(str, Enum):
    DRAFT = "DRAFT"
    AWAITING_REVIEW = "AWAITING_REVIEW"
    FINALIZED = "FINALIZED"

class CriterionScoreStatus(str, Enum):
    ASSESSED = "ASSESSED"
    NOT_OBSERVED = "NOT_OBSERVED"
    NOT_ASSESSABLE = "NOT_ASSESSABLE"

class MiniCEXSetting(str, Enum):
    OUTPATIENT = "OUTPATIENT"      # Ngoại trú
    INPATIENT = "INPATIENT"        # Nội trú
    EMERGENCY = "EMERGENCY"        # Cấp cứu
    SIMULATION = "SIMULATION"      # Bối cảnh mô phỏng

class MiniCEXFocusArea(str, Enum):
    HISTORY_TAKING = "HISTORY_TAKING"
    PHYSICAL_EXAMINATION = "PHYSICAL_EXAMINATION"
    DIAGNOSIS = "DIAGNOSIS"
    PATIENT_MANAGEMENT = "PATIENT_MANAGEMENT"
    COUNSELING = "COUNSELING"
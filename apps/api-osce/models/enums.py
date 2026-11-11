from enum import Enum


class RecordStatus(str, Enum):
    ACTIVE = "ACTIVE"
    INACTIVE = "INACTIVE"
    DELETED = "DELETED"


class StationType(str, Enum):
    THEORY = "THEORY"
    PATIENT_INTERVIEW = "PATIENT_INTERVIEW"
    VIDEO_CHECKPOINT = "VIDEO_CHECKPOINT"


class QuestionType(str, Enum):
    SINGLE_CHOICE = "SINGLE_CHOICE"
    MULTIPLE_CHOICE = "MULTIPLE_CHOICE"
    SHORT_ANSWER = "SHORT_ANSWER"


class UserRole(str, Enum):
    SYSTEM_ADMIN = "SYSTEM_ADMIN"
    TEACHER = "TEACHER"
    RESIDENT = "RESIDENT"
    STUDENT = "STUDENT"


class Gender(str, Enum):
    MALE = "MALE"
    FEMALE = "FEMALE"
    OTHER = "OTHER"


class SessionStatus(str, Enum):
    CREATED = "CREATED"
    IN_PROGRESS = "IN_PROGRESS"
    FINALIZING = "FINALIZING"
    COMPLETED = "COMPLETED"
    CANCELLED = "CANCELLED"


class AttemptStatus(str, Enum):
    NOT_STARTED = "NOT_STARTED"
    ACTIVE = "ACTIVE"
    PENDING_GRADING = "PENDING_GRADING"
    COMPLETED = "COMPLETED"
    SKIPPED = "SKIPPED"


class MessageSender(str, Enum):
    STUDENT = "STUDENT"
    PATIENT_AGENT = "PATIENT_AGENT"


class MessageContentType(str, Enum):
    TEXT = "TEXT"
    AUDIO = "AUDIO"


class ResultStatus(str, Enum):
    PENDING = "PENDING"
    GRADED = "GRADED"


class MediaType(str, Enum):
    IMAGE = "IMAGE"
    AUDIO = "AUDIO"
    VIDEO = "VIDEO"
    DOCUMENT = "DOCUMENT"


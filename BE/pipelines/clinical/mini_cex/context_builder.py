from collections.abc import Iterable
from services.llm.types import LLMMessage, MessageRole
from models.clinical.assessment_interaction import ClinicalAssessmentInteraction
from models.clinical.enums import AssessmentPhase, InteractionActor, InteractionType
from models.clinical.medical_record import ClinicalMedicalRecord
from .contracts import (
    CaseSummaryView, 
    ClinicalCourseView, 
    InvestigationView, 
    PatientCaseView, 
    PhysicalExaminationView, 
    VitalSignsView,
    InteractionTranscriptItem,
    AssessorCaseView,
)

class MiniCEXContextBuilder:

    _ASSESSOR_LEARNER_TYPES = {
        InteractionType.CASE_PRESENTATION,
        InteractionType.REASONING_ANSWER,
    }

    @staticmethod
    def build_patient_case(record: ClinicalMedicalRecord) -> PatientCaseView:
        patient = record.patient_info
        hpi = record.hpi
        examination = record.clinical_examination

        return PatientCaseView(
            display_name=patient.display_name,
            age=patient.age,
            sex=patient.sex,
            occupation=patient.occupation,
            general_description=patient.general_description,
            time_admission=patient.time_admission,
            chief_complaint=hpi.chief_complaint,
            present_illness=hpi.present_illness,
            past_medical_history=hpi.past_medical_history,
            medication_history=hpi.medication_history,
            allergy_history=hpi.allergy_history,
            family_history=hpi.family_history,
            social_history=hpi.social_history,
            subjective_symptoms=examination.subjective_symptoms,
            constitutional_symptoms=examination.constitutional_symptoms,
            concerns=hpi.concerns,
            expectations=hpi.expectations,
        )

    @classmethod
    def build_patient_history(
        cls,
        interactions: Iterable[ClinicalAssessmentInteraction],
        *,
        max_messages: int = 20,
    ) -> list[LLMMessage]:
        selected: list[LLMMessage] = []
        for interaction in cls._ordered(interactions):
            if (
                interaction.phase != AssessmentPhase.CLINICAL_ENCOUNTER
                or interaction.interaction_type != InteractionType.MESSAGE
            ):
                continue

            if interaction.source_type == InteractionActor.LEARNER:
                role = MessageRole.USER
            elif interaction.source_type == InteractionActor.AI_PATIENT:
                role = MessageRole.ASSISTANT
            else:
                continue

            selected.append(LLMMessage(role=role, content=interaction.content))

        return cls._tail(selected, max_messages)

    @classmethod
    def build_encounter_transcript(
        cls,
        interactions: Iterable[ClinicalAssessmentInteraction],
    ) -> list[InteractionTranscriptItem]:
        return [
            InteractionTranscriptItem(
                sequence_number=item.sequence_number,
                phase=item.phase,
                source_type=item.source_type,
                interaction_type=item.interaction_type,
                content=item.content,
                criterion_codes=item.criterion_codes,
            )
            for item in cls._ordered(interactions)
            if item.phase == AssessmentPhase.CLINICAL_ENCOUNTER
        ]

    @classmethod
    def build_assessor_case(cls, record: ClinicalMedicalRecord) -> AssessorCaseView:
        objective = record.clinical_examination.objective_finding

        return AssessorCaseView(
            code=record.code,
            title=record.title,
            specialty=record.specialty,
            difficulty_level=record.difficulty_level,
            version=record.version,
            patient=cls.build_patient_case(record),
            vital_signs=(
                VitalSignsView.model_validate(objective.vital_signs.model_dump())
                if objective.vital_signs
                else None
            ),
            physical_examinations=[
                PhysicalExaminationView.model_validate(item.model_dump())
                for item in objective.physical_examination
            ],
            investigations=[
                InvestigationView.model_validate(item.model_dump())
                for item in objective.investigations
            ],
            diagnoses=list(record.diagnosis),
            prognosis=record.prognosis,
            clinical_course=[
                ClinicalCourseView.model_validate(item.model_dump())
                for item in record.clinical_course
            ],
            case_summary=(
                CaseSummaryView.model_validate(record.case_summary.model_dump())
                if record.case_summary
                else None
            ),
        )

    @classmethod
    def build_assessor_history(
        cls,
        interactions: Iterable[ClinicalAssessmentInteraction],
        *,
        max_messages: int = 20,
    ) -> list[LLMMessage]:
        selected: list[LLMMessage] = []
        for interaction in cls._ordered(interactions):
            if interaction.phase != AssessmentPhase.CASE_PRESENTATION:
                continue

            if (interaction.source_type == InteractionActor.LEARNER and interaction.interaction_type in cls._ASSESSOR_LEARNER_TYPES):
                role = MessageRole.USER
            elif interaction.source_type == InteractionActor.AI_ASSESSOR:
                role = MessageRole.ASSISTANT
            else:
                continue

            selected.append(LLMMessage(role=role, content=interaction.content))

        return cls._tail(selected, max_messages)

    @classmethod
    def build_assessment_transcript(
        cls,
        interactions: Iterable[ClinicalAssessmentInteraction],
    ) -> list[InteractionTranscriptItem]:
        phases = {
            AssessmentPhase.CLINICAL_ENCOUNTER,
            AssessmentPhase.CASE_PRESENTATION,
        }
        return [
            InteractionTranscriptItem(
                sequence_number=item.sequence_number,
                phase=item.phase,
                source_type=item.source_type,
                interaction_type=item.interaction_type,
                content=item.content,
                criterion_codes=item.criterion_codes,
            )
            for item in cls._ordered(interactions)
            if item.phase in phases
        ]

    @classmethod
    def build_criterion_evaluation_transcript(
        cls,
        transcript: Iterable[InteractionTranscriptItem],
        *,
        is_global: bool,
    ) -> list[InteractionTranscriptItem]:
        ordered = sorted(transcript, key=lambda item: item.sequence_number)
        if not is_global:
            return [
                item for item in ordered
                if item.source_type == InteractionActor.LEARNER
            ]

        selected_sequences: set[int] = set()
        for index, item in enumerate(ordered):
            if item.source_type != InteractionActor.LEARNER:
                continue
            selected_sequences.add(item.sequence_number)
            if index > 0:
                previous = ordered[index - 1]
                if previous.source_type in {
                    InteractionActor.AI_PATIENT,
                    InteractionActor.AI_ASSESSOR,
                }:
                    selected_sequences.add(previous.sequence_number)

        return [
            item for item in ordered
            if item.sequence_number in selected_sequences
        ]
    
    def _ordered(interactions: Iterable[ClinicalAssessmentInteraction]) -> list[ClinicalAssessmentInteraction]:
        return sorted(interactions, key=lambda item: item.sequence_number)

    def _tail(messages: list[LLMMessage], limit: int) -> list[LLMMessage]:
        if limit < 1:
            raise ValueError("max_messages must be greater than zero")
        return messages[-limit:]
